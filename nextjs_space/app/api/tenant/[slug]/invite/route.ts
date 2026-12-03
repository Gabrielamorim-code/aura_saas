export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getDbForSlug } from '@/lib/db'
import crypto from 'crypto'

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug } = await params
  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Salão não encontrado' }, { status: 404 })
  let couponId: string | null = null
  try {
    const body = await request.json()
    couponId = typeof body?.couponId === 'string' ? body.couponId : null
  } catch {
    return NextResponse.json({ error: 'Dados do convite inválidos' }, { status: 400 })
  }
  const user = session.user as { role?: string; professionalId?: string; tenantSlug?: string }
  const role = user.role
  const professionalId = user.professionalId
  if (!['ADMIN', 'PROFESSIONAL', 'SUPER_ADMIN'].includes(role ?? '') || (role === 'ADMIN' && user.tenantSlug !== slug)) {
    return NextResponse.json({ error: 'Não autorizado para este estabelecimento' }, { status: 403 })
  }
  if (role === 'PROFESSIONAL' && !(await prisma.professional.findFirst({ where: { id: professionalId, tenantId: tenant.id } }))) {
    return NextResponse.json({ error: 'Não autorizado para este estabelecimento' }, { status: 403 })
  }
  let coupon = null
  if (couponId) {
    coupon = await prisma.coupon.findFirst({
      where: {
        id: couponId,
        tenantId: tenant.id,
        active: true,
        OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }],
        ...(role === 'PROFESSIONAL' ? { professionalId } : {}),
      },
    })
    if (!coupon || (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses)) {
      return NextResponse.json({ error: 'Cupom inválido ou sem usos disponíveis' }, { status: 400 })
    }
  }
  const token = crypto.randomBytes(16).toString('hex')
  const invite = await prisma.inviteLink.create({
    data: { tenantId: tenant.id, token, expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) },
  })
  return NextResponse.json({
    token: invite.token,
    coupon: coupon ? { id: coupon.id, code: coupon.code, type: coupon.type, value: coupon.value } : null,
  })
}
