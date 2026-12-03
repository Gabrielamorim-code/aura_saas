export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { getDbForSlug } from '@/lib/db'
import { getSaoPauloDateTime } from '@/lib/sao-paulo-time'

function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

function minutesToTime(mins: number): string {
  const h = Math.floor(mins / 60).toString().padStart(2, '0')
  const m = (mins % 60).toString().padStart(2, '0')
  return `${h}:${m}`
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Salão não encontrado' }, { status: 404 })

  const url = new URL(request.url)
  const professionalId = url.searchParams.get('professionalId')
  const dateStr = url.searchParams.get('date') // Formato YYYY-MM-DD
  const duration = Number(url.searchParams.get('duration') || 60)

  if (!professionalId || !dateStr) {
    return NextResponse.json({ error: 'professionalId e date são obrigatórios' }, { status: 400 })
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return NextResponse.json({ error: 'Data inválida' }, { status: 400 })
  }

  // Parse rigoroso da data YYYY-MM-DD sem shift de timezone
  const [y, m, d] = dateStr.split('-').map(Number)
  const parsedDate = new Date(Date.UTC(y, m - 1, d))
  if (parsedDate.toISOString().slice(0, 10) !== dateStr) {
    return NextResponse.json({ error: 'Data inválida' }, { status: 400 })
  }
  const saoPauloNow = getSaoPauloDateTime()
  if (dateStr < saoPauloNow.date) return NextResponse.json([])
  const isTodayInSaoPaulo = dateStr === saoPauloNow.date
  const dayOfWeek = parsedDate.getUTCDay()

  // 1. Horário de funcionamento do profissional no dia
  const schedule = await prisma.schedule.findFirst({
    where: {
      tenantId: tenant.id,
      professionalId,
      dayOfWeek,
    },
  })

  const openTime = schedule?.startTime || '08:00'
  const closeTime = schedule?.endTime || '19:00'
  const openMinutes = timeToMinutes(openTime)
  const closeMinutes = timeToMinutes(closeTime)

  // 2. Buscar agendamentos do profissional em toda a janela de 48h ao redor
  const searchMin = new Date(Date.UTC(y, m - 1, d - 1, 0, 0, 0))
  const searchMax = new Date(Date.UTC(y, m - 1, d + 1, 23, 59, 59))

  const rawAppointments = await prisma.appointment.findMany({
    where: {
      tenantId: tenant.id,
      professionalId,
      date: { gte: searchMin, lte: searchMax },
      status: { notIn: ['CANCELLED'] },
    },
    include: {
      service: { select: { name: true, duration: true } },
      client: { select: { name: true } },
    },
  })

  // Filtrar os agendamentos que correspondem exatamente à string dateStr (YYYY-MM-DD)
  const appointmentsForDate = rawAppointments.filter((a) => {
    const isoDateStr = a.date.toISOString().split('T')[0]
    return isoDateStr === dateStr
  })

  // 3. Buscar bloqueios de horário (ScheduleBlock) para o profissional
  const startOfDayUtc = new Date(Date.UTC(y, m - 1, d, 0, 0, 0))
  const endOfDayUtc = new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999))

  const blocksForDate = await prisma.scheduleBlock.findMany({
    where: {
      tenantId: tenant.id,
      professionalId,
      startDate: { lte: endOfDayUtc },
      endDate: { gte: startOfDayUtc },
    },
  })

  // 4. Montar a grade completa estilo Google Agenda (com ocupados e disponíveis)
  const step = 30 // Intervalos de 30 minutos
  const timeline: {
    time: string
    available: boolean
    occupiedType?: 'appointment' | 'block'
    title?: string
    clientName?: string
    durationMinutes?: number
  }[] = []

  const availableOnlySlots: { time: string }[] = []

  for (let min = openMinutes; min + duration <= closeMinutes; min += step) {
    const slotTimeStr = minutesToTime(min)
    if (isTodayInSaoPaulo && slotTimeStr <= saoPauloNow.time) continue
    const slotEndM = min + duration

    // Checar conflito com agendamentos existentes
    const collidingAppt = appointmentsForDate.find((a) => {
      const aStart = timeToMinutes(a.startTime)
      const aEnd = timeToMinutes(a.endTime)
      return min < aEnd && slotEndM > aStart
    })

    // Checar conflito com bloqueios
    const slotStartDate = new Date(`${dateStr}T${slotTimeStr}:00`)
    const slotEndDate = new Date(`${dateStr}T${minutesToTime(slotEndM)}:00`)

    const collidingBlock = blocksForDate.find((b) => {
      return slotStartDate < new Date(b.endDate) && slotEndDate > new Date(b.startDate)
    })

    if (collidingAppt) {
      timeline.push({
        time: slotTimeStr,
        available: false,
        occupiedType: 'appointment',
        title: collidingAppt.service?.name || 'Agendamento',
        clientName: collidingAppt.client?.name || 'Cliente',
        durationMinutes: collidingAppt.service?.duration || 30,
      })
    } else if (collidingBlock) {
      timeline.push({
        time: slotTimeStr,
        available: false,
        occupiedType: 'block',
        title: collidingBlock.reason || 'Horário Bloqueado',
      })
    } else {
      timeline.push({
        time: slotTimeStr,
        available: true,
      })
      // O slot disponível NUNCA contém horários agendados ou bloqueados
      availableOnlySlots.push({ time: slotTimeStr })
    }
  }

  return NextResponse.json({
    openTime,
    closeTime,
    duration,
    timeline,
    availableSlots: availableOnlySlots,
  })
}
