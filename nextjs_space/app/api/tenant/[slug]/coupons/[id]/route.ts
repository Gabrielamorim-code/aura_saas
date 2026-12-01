export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/db'

async function getOwnedCoupon(slug: string, id: string, session: NonNullable<Awaited<ReturnType<typeof auth>>>) {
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
  const coupon = await getOwnedCoupon(slug, id, session)
  if (!coupon) return NextResponse.json({ error: 'Cupom não encontrado' }, { status: 404 })

  const { active } = await request.json()
  if (typeof active !== 'boolean') return NextResponse.json({ error: 'Status inválido' }, { status: 400 })
  const updated = await prisma.coupon.update({ where: { id }, data: { active } })
  return NextResponse.json(updated)
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug, id } = await params
  const coupon = await getOwnedCoupon(slug, id, session)
  if (!coupon) return NextResponse.json({ error: 'Cupom não encontrado' }, { status: 404 })

  const linkedAppointments = await prisma.appointment.count({ where: { couponId: id } })
  if (linkedAppointments) {
    return NextResponse.json({ error: 'Este cupom já foi usado em agendamentos; desative-o para impedir novos usos' }, { status: 409 })
  }
  await prisma.coupon.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
