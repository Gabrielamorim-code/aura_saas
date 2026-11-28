export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/db'

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug } = await params
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })

  const url = new URL(request.url)
  const proId = url.searchParams.get('professionalId')
  const clientId = url.searchParams.get('clientId')
  const status = url.searchParams.get('status')
  const where: any = { tenantId: tenant.id }
  if (proId) where.professionalId = proId
  if (clientId) where.clientId = clientId
  if (status) where.status = status

  const appointments = await prisma.appointment.findMany({
    where,
    orderBy: { date: 'asc' },
    include: {
      service: true,
      professional: { include: { user: { select: { name: true } } } },
      client: { select: { name: true, phone: true } },
    },
  })
  return NextResponse.json(appointments)
}

function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug } = await params
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Salão não encontrado' }, { status: 404 })

  try {
    const { professionalId, serviceId, date, startTime, clientId } = await request.json()

    if (!professionalId || !serviceId || !date || !startTime) {
      return NextResponse.json({ error: 'Profissional, serviço, data e horário são obrigatórios' }, { status: 400 })
    }

    const service = await prisma.service.findUnique({ where: { id: serviceId } })
    if (!service) return NextResponse.json({ error: 'Serviço não encontrado' }, { status: 404 })

    const targetClientId = clientId || session.user.id
    const startMinutes = timeToMinutes(startTime)
    const duration = service.duration || 60
    const endMinutes = startMinutes + duration

    const endH = Math.floor(endMinutes / 60).toString().padStart(2, '0')
    const endM = (endMinutes % 60).toString().padStart(2, '0')
    const endTime = `${endH}:${endM}`

    // Parse rigoroso da data YYYY-MM-DD sem shift de timezone
    const [dy, dm, dd] = date.split('-').map(Number)
    // Salvar no banco usando Date UTC para consistência (mesmo padrão do available-slots)
    const targetDate = new Date(Date.UTC(dy, dm - 1, dd, 0, 0, 0))

    // Janela de busca UTC ±1 dia para garantir que fuso não exclua registros do dia
    const searchMin = new Date(Date.UTC(dy, dm - 1, dd - 1, 0, 0, 0))
    const searchMax = new Date(Date.UTC(dy, dm - 1, dd + 1, 23, 59, 59))

    // Checar bloqueios de horário (ScheduleBlock) para o profissional
    const apptStartDateTime = new Date(`${date}T${startTime}:00`)
    const apptEndDateTime = new Date(`${date}T${endTime}:00`)

    const activeBlocks = await prisma.scheduleBlock.findMany({
      where: {
        professionalId,
        startDate: { lt: apptEndDateTime },
        endDate: { gt: apptStartDateTime },
      },
    })

    if (activeBlocks.length > 0) {
      return NextResponse.json(
        {
          error: `Horário bloqueado: o profissional possui um bloqueio de agenda neste período (${activeBlocks[0].reason || 'Bloqueio administrativo'}).`,
        },
        { status: 409 }
      )
    }

    // Checar conflitos de agenda: busca ±1 dia e filtra pela string ISO da data
    const rawAppointments = await prisma.appointment.findMany({
      where: {
        professionalId,
        date: { gte: searchMin, lte: searchMax },
        status: { notIn: ['CANCELLED'] },
      },
    })
    // Filtrar exatamente pelo dia correto (evita shift de timezone)
    const existingAppointments = rawAppointments.filter(
      (a) => a.date.toISOString().split('T')[0] === date
    )

    const hasConflict = existingAppointments.some((appt) => {
      const apptStart = timeToMinutes(appt.startTime)
      const apptEnd = timeToMinutes(appt.endTime)
      // Conflito ocorre quando os intervalos se sobrepõem: start < existingEnd AND end > existingStart
      return startMinutes < apptEnd && endMinutes > apptStart
    })

    if (hasConflict) {
      return NextResponse.json(
        {
          error: `Conflito de agenda: o procedimento (${duration} min, até às ${endTime}) colide com outro agendamento já existente do profissional neste horário.`,
        },
        { status: 409 }
      )
    }

    const appt = await prisma.appointment.create({
      data: {
        clientId: targetClientId,
        professionalId,
        serviceId,
        tenantId: tenant.id,
        date: targetDate,
        startTime,
        endTime,
        status: 'CONFIRMED',
      },
    })

    return NextResponse.json(appt)
  } catch (e: any) {
    console.error('Create appointment error:', e)
    return NextResponse.json({ error: 'Erro ao criar agendamento' }, { status: 500 })
  }
}
