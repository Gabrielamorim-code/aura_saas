export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getDbForSlug } from '@/lib/db'

async function getOwnedCoupon(slug: string, id: string, session: NonNullable<Awaited<ReturnType<typeof auth>>>) {
  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return null
  const user = session.user as { role?: string; professionalId?: string; tenantSlug?: string }
  const role = user.role
  const professionalId = user.professionalId
  if (!['PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN'].includes(role ?? '') || (role === 'ADMIN' && user.tenantSlug !== slug)) return null
  return prisma.coupon.findFirst({
    where: {
      id,
      tenantId: tenant.id,
      ...(role === 'PROFESSIONAL' ? { professionalId } : {}),
    },
  })
}

export async function PATCH(request: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug, id } = await params
  const prisma = getDbForSlug(slug)
  const coupon = await getOwnedCoupon(slug, id, session)
  if (!coupon) return NextResponse.json({ error: 'Cupom não encontrado' }, { status: 404 })

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
  }
  if (!payload || typeof payload !== 'object') {
    return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
  }
  const body = payload as { active?: unknown; singleUsePerClient?: unknown }
  if (
    (body.active !== undefined && typeof body.active !== 'boolean') ||
    (body.singleUsePerClient !== undefined && typeof body.singleUsePerClient !== 'boolean') ||
    (body.active === undefined && body.singleUsePerClient === undefined)
  ) {
    return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
  }
  const updated = await prisma.coupon.update({
    where: { id },
    data: {
      ...(body.active !== undefined ? { active: body.active } : {}),
      ...(body.singleUsePerClient !== undefined ? { singleUsePerClient: Boolean(body.singleUsePerClient) } : {}),
    },
  })
  return NextResponse.json(updated)
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug, id } = await params
  const prisma = getDbForSlug(slug)
  const coupon = await getOwnedCoupon(slug, id, session)
  if (!coupon) return NextResponse.json({ error: 'Cupom não encontrado' }, { status: 404 })

  const linkedAppointments = await prisma.appointment.count({ where: { couponId: id } })
  if (linkedAppointments) {
    return NextResponse.json({ error: 'Este cupom já foi usado em agendamentos; desative-o para impedir novos usos' }, { status: 409 })
  }
  await prisma.coupon.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
