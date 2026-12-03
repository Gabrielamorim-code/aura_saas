export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getDbForSlug } from '@/lib/db'
import { getSaoPauloDateTime } from '@/lib/sao-paulo-time'

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug } = await params
  const prisma = getDbForSlug(slug)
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
      tenant: { select: { name: true } },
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
  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Salão não encontrado' }, { status: 404 })

  let targetClientIdForRetry: string | null = null
  let couponForRetry: Awaited<ReturnType<typeof prisma.coupon.findFirst>> = null

  try {
    const { professionalId, serviceId, date, startTime, clientId, notes, couponId } = await request.json()

    if (!professionalId || !serviceId || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || typeof startTime !== 'string' || !/^\d{2}:\d{2}$/.test(startTime)) {
      return NextResponse.json({ error: 'Profissional, serviço, data e horário são obrigatórios' }, { status: 400 })
    }
    const nowInSaoPaulo = getSaoPauloDateTime()
    if (`${date}T${startTime}` <= `${nowInSaoPaulo.date}T${nowInSaoPaulo.time}`) {
      return NextResponse.json(
        { error: 'Não é possível agendar em uma data ou horário que já passou.' },
        { status: 400 },
      )
    }

    const service = await prisma.service.findFirst({ where: { id: serviceId, tenantId: tenant.id, professionalId, active: true } })
    if (!service) return NextResponse.json({ error: 'Serviço ativo não encontrado para este profissional' }, { status: 404 })
    const professional = await prisma.professional.findFirst({ where: { id: professionalId, tenantId: tenant.id, active: true } })
    if (!professional) return NextResponse.json({ error: 'Profissional não encontrado neste estabelecimento' }, { status: 404 })

    const role = (session.user as { role?: string }).role
    const user = session.user as { id: string; tenantSlug?: string; professionalId?: string }
    if (
      !['CLIENT', 'PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN'].includes(role ?? '') ||
      (role === 'ADMIN' && user.tenantSlug !== slug) ||
      (role === 'PROFESSIONAL' && user.professionalId !== professionalId)
    ) {
      return NextResponse.json({ error: 'Não autorizado para este estabelecimento ou profissional' }, { status: 403 })
    }
    if (role === 'CLIENT' && clientId && clientId !== session.user.id) {
      return NextResponse.json({ error: 'Não é permitido agendar para outro cliente' }, { status: 403 })
    }
    const targetClientId = role === 'CLIENT' ? session.user.id : (clientId || session.user.id)
    targetClientIdForRetry = targetClientId
    const targetClient = await prisma.user.findFirst({ where: { id: targetClientId, tenantId: tenant.id, role: 'CLIENT' } })
    if (!targetClient) return NextResponse.json({ error: 'Cliente não encontrado neste estabelecimento' }, { status: 404 })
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
    if (!Number.isFinite(targetDate.getTime()) || targetDate.toISOString().slice(0, 10) !== date) {
      return NextResponse.json({ error: 'Data inválida' }, { status: 400 })
    }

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

    let coupon: Awaited<ReturnType<typeof prisma.coupon.findFirst>> = null
    if (couponId) {
      coupon = await prisma.coupon.findFirst({
        where: {
          id: couponId,
          tenantId: tenant.id,
          professionalId,
          active: true,
          OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }],
        },
      })
      couponForRetry = coupon
      if (!coupon || (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses)) {
        return NextResponse.json({ error: 'O cupom não é mais válido ou não possui usos disponíveis' }, { status: 400 })
      }
      if (coupon.singleUsePerClient) {
        const previousUse = await prisma.appointment.findFirst({
          where: {
            clientId: targetClientId,
            tenantId: tenant.id,
            couponId: coupon.id,
            status: { not: 'CANCELLED' },
          },
          select: { id: true },
        })
        if (previousUse) {
          return NextResponse.json(
            { error: 'Este cupom é de uso único por cliente e já foi utilizado por você.' },
            { status: 400 },
          )
        }
      }
    }

    const appt = await prisma.$transaction(async (transaction) => {
      const currentSaoPauloTime = getSaoPauloDateTime()
      if (`${date}T${startTime}` <= `${currentSaoPauloTime.date}T${currentSaoPauloTime.time}`) {
        throw new Error('APPOINTMENT_TIME_PASSED')
      }
      if (coupon) {
        if (coupon.singleUsePerClient) {
          const previousUse = await transaction.appointment.findFirst({
            where: {
              clientId: targetClientId,
              tenantId: tenant.id,
              couponId: coupon.id,
              status: { not: 'CANCELLED' },
            },
            select: { id: true },
          })
          if (previousUse) throw new Error('COUPON_ALREADY_USED')
        }
        const couponUpdate = await transaction.coupon.updateMany({
          where: {
            id: coupon.id,
            tenantId: tenant.id,
            active: true,
            OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }],
            ...(coupon.maxUses !== null ? { usedCount: { lt: coupon.maxUses } } : {}),
          },
          data: { usedCount: { increment: 1 } },
        })
        if (couponUpdate.count !== 1) throw new Error('COUPON_UNAVAILABLE')
      }
      return transaction.appointment.create({
        data: {
          clientId: targetClientId,
          professionalId,
          serviceId,
          tenantId: tenant.id,
          date: targetDate,
          startTime,
          endTime,
          status: 'PENDING',
          notes: typeof notes === 'string' ? notes.trim() || null : null,
          couponId: coupon?.id ?? null,
        },
        include: {
          service: { select: { id: true, name: true, duration: true, price: true } },
          client: { select: { name: true, phone: true } },
          professional: {
            select: {
              id: true,
              user: { select: { name: true } },
            },
          },
          tenant: { select: { name: true } },
        },
      })
    }, { isolationLevel: 'Serializable' })

    return NextResponse.json({
      ...appt,
      professional: {
        id: appt.professional.id,
        name: appt.professional.user?.name ?? '',
      },
    })
  } catch (e: any) {
    if (e?.message === 'APPOINTMENT_TIME_PASSED') {
      return NextResponse.json(
        { error: 'Não é possível agendar em uma data ou horário que já passou.' },
        { status: 400 },
      )
    }
    if (e?.message === 'COUPON_ALREADY_USED') {
      return NextResponse.json(
        { error: 'Este cupom é de uso único por cliente e já foi utilizado por você.' },
        { status: 400 },
      )
    }
    if (e?.message === 'COUPON_UNAVAILABLE') {
      return NextResponse.json({ error: 'O cupom não possui usos disponíveis' }, { status: 409 })
    }
    if (e?.code === 'P2034' && couponForRetry?.singleUsePerClient && targetClientIdForRetry) {
      const previousUse = await prisma.appointment.findFirst({
        where: {
          clientId: targetClientIdForRetry,
          tenantId: tenant.id,
          couponId: couponForRetry.id,
          status: { not: 'CANCELLED' },
        },
        select: { id: true },
      })
      if (previousUse) {
        return NextResponse.json(
          { error: 'Este cupom é de uso único por cliente e já foi utilizado por você.' },
          { status: 400 },
        )
      }
    }
    console.error('Create appointment error:', e)
    return NextResponse.json({ error: 'Erro ao criar agendamento' }, { status: 500 })
  }
}
