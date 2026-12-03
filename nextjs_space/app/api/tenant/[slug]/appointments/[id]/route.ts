export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getDbForSlug } from '@/lib/db'

export async function PATCH(request: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug, id } = await params
  const prisma = getDbForSlug(slug)
  try {
    const data = await request.json()
    const appointment = await prisma.appointment.findFirst({
      where: { id, tenant: { slug } },
      include: { professional: { select: { userId: true } } },
    })
    if (!appointment) return NextResponse.json({ error: 'Agendamento não encontrado' }, { status: 404 })

    const role = (session.user as { role?: string }).role
    const userId = session.user.id
    const tenantSlug = (session.user as { tenantSlug?: string }).tenantSlug
    if (
      (role === 'PROFESSIONAL' && appointment.professional.userId !== userId) ||
      (role === 'CLIENT' && appointment.clientId !== userId) ||
      (role === 'ADMIN' && tenantSlug !== slug) ||
      !['PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN', 'CLIENT'].includes(role ?? '')
    ) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 403 })
    }

    const allowedStatuses = ['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']
    if (data.status !== undefined && !allowedStatuses.includes(data.status)) {
      return NextResponse.json({ error: 'Status inválido' }, { status: 400 })
    }
    if (role === 'CLIENT' && !['CONFIRMED', 'CANCELLED'].includes(data.status)) {
      return NextResponse.json({ error: 'Clientes podem confirmar ou cancelar seus agendamentos' }, { status: 403 })
    }
    if (role === 'CLIENT' && data.status === 'CONFIRMED' && appointment.status !== 'PENDING') {
      return NextResponse.json({ error: 'Apenas agendamentos pendentes podem ser confirmados' }, { status: 400 })
    }
    if (role === 'CLIENT' && data.status === 'CANCELLED' && !['PENDING', 'CONFIRMED'].includes(appointment.status)) {
      return NextResponse.json({ error: 'Este agendamento não pode mais ser cancelado' }, { status: 400 })
    }
    const updateData = {
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.notes !== undefined ? { notes: typeof data.notes === 'string' ? data.notes : null } : {}),
    }
    if (!Object.keys(updateData).length) return NextResponse.json({ error: 'Nenhuma alteração informada' }, { status: 400 })
    const appt = await prisma.appointment.update({ where: { id }, data: updateData })
    return NextResponse.json(appt)
  } catch (e) { console.error(e); return NextResponse.json({ error: 'Erro' }, { status: 500 }) }
}
