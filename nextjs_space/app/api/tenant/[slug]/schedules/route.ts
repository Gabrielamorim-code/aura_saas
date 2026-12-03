export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getDbForSlug } from '@/lib/db'

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json([])
  const proId = new URL(request.url).searchParams.get('professionalId')
  const where: any = { tenantId: tenant.id }
  if (proId) where.professionalId = proId
  const schedules = await prisma.schedule.findMany({ where, orderBy: { dayOfWeek: 'asc' } })
  return NextResponse.json(schedules)
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug } = await params
  const prisma = getDbForSlug(slug)
  const user = session.user as { role?: string; tenantSlug?: string; professionalId?: string }
  if (
    !['PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN'].includes(user.role ?? '') ||
    (user.role === 'ADMIN' && user.tenantSlug !== slug)
  ) {
    return NextResponse.json({ error: 'Não autorizado para este estabelecimento' }, { status: 403 })
  }
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
  try {
    const { professionalId, schedules, dayOfWeek, startTime, endTime } = await request.json()
    if (!professionalId) {
      return NextResponse.json({ error: 'Selecione um profissional' }, { status: 400 })
    }

    const professional = await prisma.professional.findFirst({
      where: { id: professionalId, tenantId: tenant.id },
    })
    if (!professional) return NextResponse.json({ error: 'Profissional não encontrado neste estabelecimento' }, { status: 404 })
    if (user.role === 'PROFESSIONAL' && user.professionalId !== professionalId) {
      return NextResponse.json({ error: 'Não autorizado para este profissional' }, { status: 403 })
    }

    if (Array.isArray(schedules)) {
      const valid = schedules.every((schedule) =>
        Number.isInteger(schedule.dayOfWeek) &&
        schedule.dayOfWeek >= 0 &&
        schedule.dayOfWeek <= 6 &&
        typeof schedule.startTime === 'string' &&
        /^\d{2}:\d{2}$/.test(schedule.startTime) &&
        typeof schedule.endTime === 'string' &&
        /^\d{2}:\d{2}$/.test(schedule.endTime) &&
        schedule.endTime > schedule.startTime
      )
      const uniqueDays = new Set(schedules.map((schedule) => schedule.dayOfWeek))
      if (!valid || uniqueDays.size !== schedules.length) {
        return NextResponse.json({ error: 'A grade contém dias ou horários inválidos' }, { status: 400 })
      }

      const saved = await prisma.$transaction(async (transaction) => {
        await transaction.schedule.deleteMany({ where: { tenantId: tenant.id, professionalId } })
        if (schedules.length) {
          await transaction.schedule.createMany({
            data: schedules.map((schedule) => ({
              dayOfWeek: schedule.dayOfWeek,
              startTime: schedule.startTime,
              endTime: schedule.endTime,
              tenantId: tenant.id,
              professionalId,
            })),
          })
        }
        return transaction.schedule.findMany({
          where: { tenantId: tenant.id, professionalId },
          orderBy: { dayOfWeek: 'asc' },
        })
      })
      return NextResponse.json(saved)
    }

    const parsedDay = Number(dayOfWeek)
    if (
      dayOfWeek === undefined ||
      !Number.isInteger(parsedDay) ||
      parsedDay < 0 ||
      parsedDay > 6 ||
      typeof startTime !== 'string' ||
      !/^\d{2}:\d{2}$/.test(startTime) ||
      typeof endTime !== 'string' ||
      !/^\d{2}:\d{2}$/.test(endTime) ||
      endTime <= startTime
    ) {
      return NextResponse.json({ error: 'Preencha um dia e horários válidos' }, { status: 400 })
    }
    const schedule = await prisma.schedule.upsert({
      where: { id: (await prisma.schedule.findFirst({ where: { tenantId: tenant.id, professionalId, dayOfWeek: parsedDay } }))?.id ?? '__missing_schedule__' },
      update: { startTime, endTime },
      create: { professionalId, tenantId: tenant.id, dayOfWeek: parsedDay, startTime, endTime },
    })
    return NextResponse.json(schedule)
  } catch (e) {
    console.error(e)
    return NextResponse.json({ error: 'Erro ao salvar horário' }, { status: 500 })
  }
}
