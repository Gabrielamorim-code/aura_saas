export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getDbForSlug, isDemoSlug } from '@/lib/db'
import { getSaoPauloDateTime } from '@/lib/sao-paulo-time'
import { handleApiError } from '@/lib/security/error-handler'
import { checkRateLimit, RATE_LIMIT_RULES, rateLimitExceededResponse } from '@/lib/security/rate-limit'
import { isValidDateOnly, isValidId, isValidSlug } from '@/lib/security/validators'

function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

function minutesToTime(mins: number): string {
  const h = Math.floor(mins / 60).toString().padStart(2, '0')
  const m = (mins % 60).toString().padStart(2, '0')
  return `${h}:${m}`
}

function limitSlotsByPeriod(
  slots: { time: string }[],
  maxPerPeriod: number,
): { time: string }[] {
  const morning = slots.filter((slot) => slot.time < '12:00').slice(0, maxPerPeriod)
  const afternoon = slots
    .filter((slot) => slot.time >= '12:00' && slot.time < '18:00')
    .slice(0, maxPerPeriod)
  const evening = slots.filter((slot) => slot.time >= '18:00').slice(0, maxPerPeriod)
  return [...morning, ...afternoon, ...evening]
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const rate = checkRateLimit(request, RATE_LIMIT_RULES.AVAILABLE_SLOTS)
  if (!rate.allowed) {
    return rateLimitExceededResponse(rate)
  }

  const { slug } = await params
  if (!isValidSlug(slug)) {
    return NextResponse.json({ error: 'Estabelecimento inválido' }, { status: 400 })
  }

  try {
    const prisma = getDbForSlug(slug)
    const tenant = await prisma.tenant.findUnique({
      where: { slug },
      select: {
        id: true,
        active: true,
        expiresAt: true,
        limitSlotsPerPeriod: true,
        maxSlotsPerPeriod: true,
      },
    })
    if (!tenant || !tenant.active) {
      return NextResponse.json({ error: 'Salão não encontrado' }, { status: 404 })
    }
    if (isDemoSlug(slug) && (!tenant.expiresAt || tenant.expiresAt <= new Date())) {
      return NextResponse.json({ error: 'Esta demonstração expirou' }, { status: 410 })
    }

    const url = new URL(request.url)
    const professionalId = url.searchParams.get('professionalId')
    const dateStr = url.searchParams.get('date')
    const durationParam = Number(url.searchParams.get('duration') || 60)
    const duration = Number.isInteger(durationParam) && durationParam >= 5 && durationParam <= 480
      ? durationParam
      : 60

    if (!isValidId(professionalId) || !isValidDateOnly(dateStr)) {
      return NextResponse.json({ error: 'professionalId e date válidos são obrigatórios' }, { status: 400 })
    }

    const professional = await prisma.professional.findFirst({
      where: { id: professionalId, tenantId: tenant.id, active: true },
      select: { id: true },
    })
    if (!professional) {
      return NextResponse.json({ error: 'Profissional não encontrado neste estabelecimento' }, { status: 404 })
    }

    const [y, m, d] = dateStr.split('-').map(Number)
    const parsedDate = new Date(Date.UTC(y, m - 1, d))
    const saoPauloNow = getSaoPauloDateTime()
    if (dateStr < saoPauloNow.date) {
      return NextResponse.json({ openTime: '08:00', closeTime: '19:00', duration, availableSlots: [] })
    }

    const isTodayInSaoPaulo = dateStr === saoPauloNow.date
    const dayOfWeek = parsedDate.getUTCDay()

    const schedule = await prisma.schedule.findFirst({
      where: {
        tenantId: tenant.id,
        professionalId,
        dayOfWeek,
      },
      select: { startTime: true, endTime: true },
    })

    const openTime = schedule?.startTime || '08:00'
    const closeTime = schedule?.endTime || '19:00'
    const openMinutes = timeToMinutes(openTime)
    const closeMinutes = timeToMinutes(closeTime)

    const searchMin = new Date(Date.UTC(y, m - 1, d - 1, 0, 0, 0))
    const searchMax = new Date(Date.UTC(y, m - 1, d + 1, 23, 59, 59))

    const rawAppointments = await prisma.appointment.findMany({
      where: {
        tenantId: tenant.id,
        professionalId,
        date: { gte: searchMin, lte: searchMax },
        status: { notIn: ['CANCELLED'] },
      },
      select: {
        date: true,
        startTime: true,
        endTime: true,
      },
    })

    const appointmentsForDate = rawAppointments.filter(
      (a) => a.date.toISOString().split('T')[0] === dateStr,
    )

    const startOfDayUtc = new Date(Date.UTC(y, m - 1, d, 0, 0, 0))
    const endOfDayUtc = new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999))

    const blocksForDate = await prisma.scheduleBlock.findMany({
      where: {
        tenantId: tenant.id,
        professionalId,
        startDate: { lte: endOfDayUtc },
        endDate: { gte: startOfDayUtc },
      },
      select: {
        startDate: true,
        endDate: true,
      },
    })

    const step = 30
    const availableOnlySlots: { time: string }[] = []

    for (let min = openMinutes; min + duration <= closeMinutes; min += step) {
      const slotTimeStr = minutesToTime(min)
      if (isTodayInSaoPaulo && slotTimeStr <= saoPauloNow.time) continue
      const slotEndM = min + duration

      const hasAppointmentConflict = appointmentsForDate.some((a) => {
        const aStart = timeToMinutes(a.startTime)
        const aEnd = timeToMinutes(a.endTime)
        return min < aEnd && slotEndM > aStart
      })
      if (hasAppointmentConflict) continue

      const slotStartDate = new Date(`${dateStr}T${slotTimeStr}:00`)
      const slotEndDate = new Date(`${dateStr}T${minutesToTime(slotEndM)}:00`)

      const hasBlockConflict = blocksForDate.some(
        (b) => slotStartDate < new Date(b.endDate) && slotEndDate > new Date(b.startDate),
      )
      if (!hasBlockConflict) {
        availableOnlySlots.push({ time: slotTimeStr })
      }
    }

    const finalSlots = tenant.limitSlotsPerPeriod
      ? limitSlotsByPeriod(availableOnlySlots, Math.max(1, tenant.maxSlotsPerPeriod))
      : availableOnlySlots

    return NextResponse.json({
      openTime,
      closeTime,
      duration,
      availableSlots: finalSlots,
    })
  } catch (error) {
    return handleApiError('tenant/available-slots', error, 'Erro ao consultar horários disponíveis')
  }
}
