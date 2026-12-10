export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getSaoPauloDateTime } from '@/lib/sao-paulo-time'
import { requireTenantAccess } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import { checkRateLimit, RATE_LIMIT_RULES, rateLimitExceededResponse } from '@/lib/security/rate-limit'
import {
  isValidDateOnly,
  isValidId,
  isValidTimeHHMM,
  parseStrictJsonBody,
  validateStringField,
} from '@/lib/security/validators'

const VALID_STATUSES = ['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const

function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const access = await requireTenantAccess(slug)
  if (!access.ok) return access.response

  try {
    const url = new URL(request.url)
    const requestedProId = url.searchParams.get('professionalId')
    const requestedClientId = url.searchParams.get('clientId')
    const status = url.searchParams.get('status')

    if (requestedProId && !isValidId(requestedProId)) {
      return NextResponse.json({ error: 'Identificador de profissional inválido.' }, { status: 400 })
    }
    if (requestedClientId && !isValidId(requestedClientId)) {
      return NextResponse.json({ error: 'Identificador de cliente inválido.' }, { status: 400 })
    }
    if (status && !VALID_STATUSES.includes(status as (typeof VALID_STATUSES)[number])) {
      return NextResponse.json({ error: 'Status inválido.' }, { status: 400 })
    }

    if (access.user.role === 'CLIENT') {
      if (requestedClientId && requestedClientId !== access.user.id) {
        return NextResponse.json({ error: 'Não autorizado para consultar agendamentos de terceiros.' }, { status: 403 })
      }
      if (requestedProId) {
        return NextResponse.json({ error: 'Não autorizado para filtrar por profissional.' }, { status: 403 })
      }
    }

    if (access.user.role === 'PROFESSIONAL') {
      if (requestedProId && requestedProId !== access.user.professionalId) {
        return NextResponse.json({ error: 'Não autorizado para este profissional.' }, { status: 403 })
      }
    }

    const where: {
      tenantId: string
      professionalId?: string
      clientId?: string
      status?: (typeof VALID_STATUSES)[number]
    } = {
      tenantId: access.tenant.id,
    }

    if (access.user.role === 'CLIENT') {
      where.clientId = access.user.id
    } else if (access.user.role === 'PROFESSIONAL') {
      where.professionalId = access.user.professionalId ?? ''
      if (requestedClientId) where.clientId = requestedClientId
    } else {
      if (requestedProId) where.professionalId = requestedProId
      if (requestedClientId) where.clientId = requestedClientId
    }

    if (status) {
      where.status = status as (typeof VALID_STATUSES)[number]
    }

    const appointments = await access.prisma.appointment.findMany({
      where,
      orderBy: { date: 'asc' },
      take: 300,
      select: {
        id: true,
        clientId: true,
        professionalId: true,
        serviceId: true,
        tenantId: true,
        date: true,
        startTime: true,
        endTime: true,
        status: true,
        notes: true,
        couponId: true,
        createdAt: true,
        updatedAt: true,
        service: { select: { id: true, name: true, duration: true, price: true } },
        professional: { select: { id: true, user: { select: { name: true } } } },
        client: { select: { name: true, phone: true } },
        tenant: { select: { name: true } },
      },
    })

    return NextResponse.json(appointments)
  } catch (error) {
    return handleApiError('tenant/appointments/get', error, 'Erro ao buscar agendamentos')
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const rate = checkRateLimit(request, RATE_LIMIT_RULES.BOOKING_CREATE)
  if (!rate.allowed) {
    return rateLimitExceededResponse(rate, 'Muitas tentativas de agendamento. Aguarde alguns minutos.')
  }

  const { slug } = await params
  const access = await requireTenantAccess(slug)
  if (!access.ok) return access.response

  const { prisma, tenant, user } = access
  let targetClientIdForRetry: string | null = null
  let couponForRetry: Awaited<ReturnType<typeof prisma.coupon.findFirst>> = null

  try {
    const parsed = await parseStrictJsonBody(request, [
      'professionalId',
      'serviceId',
      'date',
      'startTime',
      'clientId',
      'notes',
      'couponId',
    ])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { professionalId, serviceId, date, startTime, clientId, notes, couponId } = parsed.data

    if (
      !isValidId(professionalId) ||
      !isValidId(serviceId) ||
      !isValidDateOnly(date) ||
      !isValidTimeHHMM(startTime)
    ) {
      return NextResponse.json(
        { error: 'Profissional, serviço, data e horário válidos são obrigatórios' },
        { status: 400 },
      )
    }

    if (clientId !== undefined && clientId !== null && !isValidId(clientId)) {
      return NextResponse.json({ error: 'Cliente inválido.' }, { status: 400 })
    }
    if (couponId !== undefined && couponId !== null && !isValidId(couponId)) {
      return NextResponse.json({ error: 'Cupom inválido.' }, { status: 400 })
    }

    const notesResult = validateStringField(notes, { required: false, maxLength: 1000 })
    if (!notesResult.ok) {
      return NextResponse.json({ error: 'As observações devem ter no máximo 1000 caracteres.' }, { status: 400 })
    }

    if (user.role === 'PROFESSIONAL' && user.professionalId !== professionalId) {
      return NextResponse.json({ error: 'Não autorizado para este profissional' }, { status: 403 })
    }
    if (user.role === 'CLIENT' && clientId && clientId !== user.id) {
      return NextResponse.json({ error: 'Não é permitido agendar para outro cliente' }, { status: 403 })
    }

    const nowInSaoPaulo = getSaoPauloDateTime()
    if (`${date}T${startTime}` <= `${nowInSaoPaulo.date}T${nowInSaoPaulo.time}`) {
      return NextResponse.json(
        { error: 'Não é possível agendar em uma data ou horário que já passou.' },
        { status: 400 },
      )
    }

    const [service, professional] = await Promise.all([
      prisma.service.findFirst({
        where: { id: serviceId, tenantId: tenant.id, professionalId, active: true },
        select: { id: true, duration: true },
      }),
      prisma.professional.findFirst({
        where: { id: professionalId, tenantId: tenant.id, active: true },
        select: { id: true },
      }),
    ])
    if (!service) {
      return NextResponse.json({ error: 'Serviço ativo não encontrado para este profissional' }, { status: 404 })
    }
    if (!professional) {
      return NextResponse.json({ error: 'Profissional não encontrado neste estabelecimento' }, { status: 404 })
    }

    const targetClientId = user.role === 'CLIENT' ? user.id : (typeof clientId === 'string' ? clientId : user.id)
    targetClientIdForRetry = targetClientId
    const targetClient = await prisma.user.findFirst({
      where: { id: targetClientId, tenantId: tenant.id, role: 'CLIENT' },
      select: { id: true },
    })
    if (!targetClient) {
      return NextResponse.json({ error: 'Cliente não encontrado neste estabelecimento' }, { status: 404 })
    }

    const startMinutes = timeToMinutes(startTime)
    const duration = service.duration || 60
    const endMinutes = startMinutes + duration
    if (endMinutes > 24 * 60) {
      return NextResponse.json({ error: 'Horário de término excede o limite do dia.' }, { status: 400 })
    }

    const endH = Math.floor(endMinutes / 60).toString().padStart(2, '0')
    const endM = (endMinutes % 60).toString().padStart(2, '0')
    const endTime = `${endH}:${endM}`

    const [dy, dm, dd] = date.split('-').map(Number)
    const targetDate = new Date(Date.UTC(dy, dm - 1, dd, 0, 0, 0))
    const searchMin = new Date(Date.UTC(dy, dm - 1, dd - 1, 0, 0, 0))
    const searchMax = new Date(Date.UTC(dy, dm - 1, dd + 1, 23, 59, 59))

    const apptStartDateTime = new Date(`${date}T${startTime}:00`)
    const apptEndDateTime = new Date(`${date}T${endTime}:00`)

    const activeBlocks = await prisma.scheduleBlock.findMany({
      where: {
        tenantId: tenant.id,
        professionalId,
        startDate: { lt: apptEndDateTime },
        endDate: { gt: apptStartDateTime },
      },
      select: { id: true, reason: true },
    })

    if (activeBlocks.length > 0) {
      return NextResponse.json(
        {
          error: `Horário bloqueado: o profissional possui um bloqueio de agenda neste período (${activeBlocks[0].reason || 'Bloqueio administrativo'}).`,
        },
        { status: 409 },
      )
    }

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

    const existingAppointments = rawAppointments.filter(
      (a) => a.date.toISOString().split('T')[0] === date,
    )

    const hasConflict = existingAppointments.some((appt) => {
      const apptStart = timeToMinutes(appt.startTime)
      const apptEnd = timeToMinutes(appt.endTime)
      return startMinutes < apptEnd && endMinutes > apptStart
    })

    if (hasConflict) {
      return NextResponse.json(
        {
          error: `Conflito de agenda: o procedimento (${duration} min, até às ${endTime}) colide com outro agendamento já existente do profissional neste horário.`,
        },
        { status: 409 },
      )
    }

    let coupon: Awaited<ReturnType<typeof prisma.coupon.findFirst>> = null
    if (typeof couponId === 'string') {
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
        return NextResponse.json(
          { error: 'O cupom não é mais válido ou não possui usos disponíveis' },
          { status: 400 },
        )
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

    const appt = await prisma.$transaction(
      async (transaction) => {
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
            notes: notesResult.value,
            couponId: coupon?.id ?? null,
          },
          select: {
            id: true,
            date: true,
            startTime: true,
            endTime: true,
            status: true,
            notes: true,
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
      },
      { isolationLevel: 'Serializable' },
    )

    return NextResponse.json({
      ...appt,
      professional: {
        id: appt.professional.id,
        name: appt.professional.user?.name ?? '',
      },
    })
  } catch (e: unknown) {
    const err = e as { message?: string; code?: string }
    if (err?.message === 'APPOINTMENT_TIME_PASSED') {
      return NextResponse.json(
        { error: 'Não é possível agendar em uma data ou horário que já passou.' },
        { status: 400 },
      )
    }
    if (err?.message === 'COUPON_ALREADY_USED') {
      return NextResponse.json(
        { error: 'Este cupom é de uso único por cliente e já foi utilizado por você.' },
        { status: 400 },
      )
    }
    if (err?.message === 'COUPON_UNAVAILABLE') {
      return NextResponse.json({ error: 'O cupom não possui usos disponíveis' }, { status: 409 })
    }
    if (err?.code === 'P2034' && couponForRetry?.singleUsePerClient && targetClientIdForRetry) {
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
    return handleApiError('tenant/appointments/create', e, 'Erro ao criar agendamento')
  }
}
