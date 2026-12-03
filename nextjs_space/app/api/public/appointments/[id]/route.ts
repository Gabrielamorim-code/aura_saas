import { NextResponse } from 'next/server'
import { getDbForAppointmentId } from '@/lib/db'

export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ id: string }> }

export async function GET(_request: Request, { params }: RouteContext) {
  const { id } = await params
  const prisma = await getDbForAppointmentId(id)
  const appointment = await prisma.appointment.findUnique({
    where: { id },
    include: {
      client: { select: { name: true } },
      professional: { select: { user: { select: { name: true } } } },
      service: { select: { name: true, duration: true, price: true } },
      tenant: { select: { name: true, slug: true, phone: true } },
      coupon: { select: { type: true, value: true } },
    },
  })

  if (!appointment) {
    return NextResponse.json({ error: 'Agendamento não encontrado' }, { status: 404 })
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
    notes: appointment.notes,
    finalPrice: Math.max(0, appointment.service.price - discount),
    client: appointment.client,
    professional: { name: appointment.professional.user.name },
    service: appointment.service,
    tenant: appointment.tenant,
  })
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const { id } = await params
  const prisma = await getDbForAppointmentId(id)
  let payload: unknown

  try {
    payload = await request.json()
  } catch {
    return NextResponse.json({ error: 'Corpo da requisição inválido' }, { status: 400 })
  }

  if (!payload || typeof payload !== 'object' || !('action' in payload)) {
    return NextResponse.json({ error: 'Ação inválida' }, { status: 400 })
  }

  const { action } = payload
  if (action !== 'CONFIRM' && action !== 'CANCEL') {
    return NextResponse.json({ error: 'Ação inválida' }, { status: 400 })
  }

  const result = await prisma.appointment.updateMany({
    where: { id, status: { notIn: ['COMPLETED', 'IN_PROGRESS'] } },
    data: { status: action === 'CONFIRM' ? 'CONFIRMED' : 'CANCELLED' },
  })

  if (result.count > 0) {
    return NextResponse.json({ status: action === 'CONFIRM' ? 'CONFIRMED' : 'CANCELLED' })
  }

  const appointment = await prisma.appointment.findUnique({
    where: { id },
    select: { status: true },
  })
  if (!appointment) {
    return NextResponse.json({ error: 'Agendamento não encontrado' }, { status: 404 })
  }
  if (appointment.status === 'COMPLETED' || appointment.status === 'IN_PROGRESS') {
    return NextResponse.json(
      { error: 'Não é possível alterar um agendamento concluído ou em atendimento' },
      { status: 400 },
    )
  }

  return NextResponse.json({ error: 'O agendamento foi atualizado. Recarregue a página.' }, { status: 409 })
}
