export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/db'

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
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
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
  try {
    const { professionalId, dayOfWeek, startTime, endTime } = await request.json()
    if (!professionalId || dayOfWeek === undefined || !startTime || !endTime) {
      return NextResponse.json({ error: 'Preencha todos os campos do horário' }, { status: 400 })
    }

    // Se já existir horário para este profissional e dia da semana, atualiza, senão cria
    const existing = await prisma.schedule.findFirst({
      where: { tenantId: tenant.id, professionalId, dayOfWeek: Number(dayOfWeek) },
    })

    let schedule
    if (existing) {
      schedule = await prisma.schedule.update({
        where: { id: existing.id },
        data: { startTime, endTime },
      })
    } else {
      schedule = await prisma.schedule.create({
        data: {
          professionalId,
          tenantId: tenant.id,
          dayOfWeek: Number(dayOfWeek),
          startTime,
          endTime,
        },
      })
    }
    return NextResponse.json(schedule)
  } catch (e: any) {
    console.error(e)
    return NextResponse.json({ error: 'Erro ao salvar horário' }, { status: 500 })
  }
}
