export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getDbForAppointmentId, isDemoSlug } from '@/lib/db'
import { handleApiError } from '@/lib/security/error-handler'
import { checkRateLimit, RATE_LIMIT_RULES, rateLimitExceededResponse } from '@/lib/security/rate-limit'
import { isValidId, parseStrictJsonBody } from '@/lib/security/validators'

type RouteContext = { params: Promise<{ id: string }> }

function maskPublicClientName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length <= 1) return parts[0] ?? 'Cliente'
  return `${parts[0]} ${parts[1][0]}.`
}

export async function GET(request: Request, { params }: RouteContext) {
  const rate = checkRateLimit(request, RATE_LIMIT_RULES.PUBLIC_APPOINTMENT)
  if (!rate.allowed) {
    return rateLimitExceededResponse(rate)
  }

  const { id } = await params
  if (!isValidId(id)) {
    return NextResponse.json({ error: 'Identificador inválido' }, { status: 400 })
  }

  try {
    const prisma = await getDbForAppointmentId(id)
    const appointment = await prisma.appointment.findUnique({
      where: { id },
      select: {
        id: true,
        date: true,
        startTime: true,
        endTime: true,
        status: true,
        client: { select: { name: true } },
        professional: { select: { user: { select: { name: true } } } },
        service: { select: { name: true, duration: true, price: true } },
        tenant: { select: { name: true, phone: true, slug: true, active: true, expiresAt: true } },
        coupon: { select: { type: true, value: true } },
      },
    })

    if (!appointment || !appointment.tenant.active) {
      return NextResponse.json({ error: 'Agendamento não encontrado' }, { status: 404 })
    }
    if (
      isDemoSlug(appointment.tenant.slug) &&
      (!appointment.tenant.expiresAt || appointment.tenant.expiresAt <= new Date())
    ) {
      return NextResponse.json({ error: 'Esta demonstração expirou' }, { status: 410 })
    }

    const discount = appointment.coupon
      ? Math.min(
          appointment.service.price,
          appointment.coupon.type === 'PERCENT'
            ? (appointment.service.price * appointment.coupon.value) / 100
            : appointment.coupon.value,
        )
      : 0

    return NextResponse.json({
      id: appointment.id,
      date: appointment.date,
      startTime: appointment.startTime,
      endTime: appointment.endTime,
      status: appointment.status,
      notes: null,
      finalPrice: Math.max(0, appointment.service.price - discount),
      client: { name: maskPublicClientName(appointment.client.name) },
      professional: { name: appointment.professional.user.name },
      service: appointment.service,
      tenant: {
        name: appointment.tenant.name,
        slug: '',
        phone: appointment.tenant.phone,
      },
    })
  } catch (error) {
    return handleApiError('public/appointments/get', error, 'Erro ao buscar agendamento')
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const rate = checkRateLimit(request, RATE_LIMIT_RULES.PUBLIC_APPOINTMENT)
  if (!rate.allowed) {
    return rateLimitExceededResponse(rate)
  }

  const { id } = await params
  if (!isValidId(id)) {
    return NextResponse.json({ error: 'Identificador inválido' }, { status: 400 })
  }

  try {
    const parsed = await parseStrictJsonBody(request, ['action'])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { action } = parsed.data
    if (action !== 'CONFIRM' && action !== 'CANCEL') {
      return NextResponse.json({ error: 'Ação inválida' }, { status: 400 })
    }

    const prisma = await getDbForAppointmentId(id)
    const appointment = await prisma.appointment.findUnique({
      where: { id },
      select: {
        status: true,
        tenant: { select: { slug: true, active: true, expiresAt: true } },
      },
    })

    if (!appointment || !appointment.tenant.active) {
      return NextResponse.json({ error: 'Agendamento não encontrado' }, { status: 404 })
    }
    if (
      isDemoSlug(appointment.tenant.slug) &&
      (!appointment.tenant.expiresAt || appointment.tenant.expiresAt <= new Date())
    ) {
      return NextResponse.json({ error: 'Esta demonstração expirou' }, { status: 410 })
    }

    if (appointment.status === 'COMPLETED' || appointment.status === 'IN_PROGRESS') {
      return NextResponse.json(
        { error: 'Não é possível alterar um agendamento concluído ou em atendimento' },
        { status: 400 },
      )
    }

    const nextStatus = action === 'CONFIRM' ? 'CONFIRMED' : 'CANCELLED'
    const allowedFromStatuses: Array<'PENDING' | 'CONFIRMED'> =
      action === 'CONFIRM' ? ['PENDING'] : ['PENDING', 'CONFIRMED']

    const result = await prisma.appointment.updateMany({
      where: { id, status: { in: allowedFromStatuses } },
      data: { status: nextStatus },
    })

    if (result.count > 0) {
      return NextResponse.json({ status: nextStatus })
    }

    return NextResponse.json(
      { error: 'O agendamento foi atualizado. Recarregue a página.' },
      { status: 409 },
    )
  } catch (error) {
    return handleApiError('public/appointments/patch', error, 'Não foi possível atualizar o agendamento')
  }
}
