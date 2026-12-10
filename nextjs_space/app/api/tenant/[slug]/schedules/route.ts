export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getDbForSlug, isDemoSlug } from '@/lib/db'
import { requireProfessionalOrAdmin } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import {
  isValidId,
  isValidSlug,
  isValidTimeHHMM,
  parseStrictJsonBody,
} from '@/lib/security/validators'

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (!isValidSlug(slug)) {
    return NextResponse.json({ error: 'Estabelecimento inválido' }, { status: 400 })
  }

  try {
    const prisma = getDbForSlug(slug)
    const tenant = await prisma.tenant.findUnique({
      where: { slug },
      select: { id: true, active: true, expiresAt: true },
    })
    if (!tenant || !tenant.active) return NextResponse.json([])
    if (isDemoSlug(slug) && (!tenant.expiresAt || tenant.expiresAt <= new Date())) {
      return NextResponse.json({ error: 'Esta demonstração expirou' }, { status: 410 })
    }

    const proId = new URL(request.url).searchParams.get('professionalId')
    if (proId && !isValidId(proId)) {
      return NextResponse.json({ error: 'Profissional inválido' }, { status: 400 })
    }

    const schedules = await prisma.schedule.findMany({
      where: {
        tenantId: tenant.id,
        ...(proId ? { professionalId: proId } : {}),
      },
      orderBy: { dayOfWeek: 'asc' },
      select: {
        id: true,
        professionalId: true,
        dayOfWeek: true,
        startTime: true,
        endTime: true,
      },
    })
    return NextResponse.json(schedules)
  } catch (error) {
    return handleApiError('tenant/schedules/get', error, 'Erro ao consultar horários')
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, [
      'professionalId',
      'schedules',
      'dayOfWeek',
      'startTime',
      'endTime',
    ])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { professionalId, schedules, dayOfWeek, startTime, endTime } = parsed.data
    if (!isValidId(professionalId)) {
      return NextResponse.json({ error: 'Selecione um profissional válido' }, { status: 400 })
    }

    if (access.user.role === 'PROFESSIONAL' && access.user.professionalId !== professionalId) {
      return NextResponse.json({ error: 'Não autorizado para este profissional' }, { status: 403 })
    }

    const professional = await access.prisma.professional.findFirst({
      where: { id: professionalId, tenantId: access.tenant.id },
      select: { id: true },
    })
    if (!professional) {
      return NextResponse.json(
        { error: 'Profissional não encontrado neste estabelecimento' },
        { status: 404 },
      )
    }

    if (Array.isArray(schedules)) {
      const normalized = schedules.map((item) => {
        if (!item || typeof item !== 'object') return null
        const row = item as { dayOfWeek?: unknown; startTime?: unknown; endTime?: unknown }
        if (
          !Number.isInteger(row.dayOfWeek) ||
          (row.dayOfWeek as number) < 0 ||
          (row.dayOfWeek as number) > 6 ||
          !isValidTimeHHMM(row.startTime) ||
          !isValidTimeHHMM(row.endTime) ||
          row.endTime <= row.startTime
        ) {
          return null
        }
        return {
          dayOfWeek: row.dayOfWeek as number,
          startTime: row.startTime,
          endTime: row.endTime,
        }
      })

      const validItems = normalized.filter((item): item is NonNullable<typeof item> => item !== null)
      const uniqueDays = new Set(validItems.map((s) => s.dayOfWeek))
      if (validItems.length !== schedules.length || uniqueDays.size !== validItems.length) {
        return NextResponse.json({ error: 'A grade contém dias ou horários inválidos' }, { status: 400 })
      }

      const saved = await access.prisma.$transaction(async (transaction) => {
        await transaction.schedule.deleteMany({
          where: { tenantId: access.tenant.id, professionalId },
        })
        if (validItems.length) {
          await transaction.schedule.createMany({
            data: validItems.map((schedule) => ({
              dayOfWeek: schedule.dayOfWeek,
              startTime: schedule.startTime,
              endTime: schedule.endTime,
              tenantId: access.tenant.id,
              professionalId,
            })),
          })
        }
        return transaction.schedule.findMany({
          where: { tenantId: access.tenant.id, professionalId },
          orderBy: { dayOfWeek: 'asc' },
          select: {
            id: true,
            professionalId: true,
            dayOfWeek: true,
            startTime: true,
            endTime: true,
          },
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
      !isValidTimeHHMM(startTime) ||
      !isValidTimeHHMM(endTime) ||
      endTime <= startTime
    ) {
      return NextResponse.json({ error: 'Preencha um dia e horários válidos' }, { status: 400 })
    }

    const existing = await access.prisma.schedule.findFirst({
      where: { tenantId: access.tenant.id, professionalId, dayOfWeek: parsedDay },
      select: { id: true },
    })

    if (existing) {
      await access.prisma.schedule.updateMany({
        where: { id: existing.id, tenantId: access.tenant.id, professionalId },
        data: { startTime, endTime },
      })
      const updated = await access.prisma.schedule.findFirst({
        where: { id: existing.id, tenantId: access.tenant.id },
        select: { id: true, professionalId: true, dayOfWeek: true, startTime: true, endTime: true },
      })
      return NextResponse.json(updated)
    }

    const created = await access.prisma.schedule.create({
      data: {
        professionalId,
        tenantId: access.tenant.id,
        dayOfWeek: parsedDay,
        startTime,
        endTime,
      },
      select: { id: true, professionalId: true, dayOfWeek: true, startTime: true, endTime: true },
    })
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    return handleApiError('tenant/schedules/save', error, 'Erro ao salvar horário')
  }
}
