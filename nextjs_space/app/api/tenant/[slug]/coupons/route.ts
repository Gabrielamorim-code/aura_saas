export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getDbForSlug } from '@/lib/db'

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug } = await params
  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json([])
  const user = session.user as { id: string; role?: string; tenantSlug?: string; tenantId?: string; professionalId?: string }
  if (
    (user.role === 'CLIENT' && user.tenantId !== tenant.id) ||
    (user.role === 'ADMIN' && user.tenantSlug !== slug) ||
    !['CLIENT', 'PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN'].includes(user.role ?? '')
  ) {
    return NextResponse.json({ error: 'Não autorizado para este estabelecimento' }, { status: 403 })
  }
  const searchParams = new URL(request.url).searchParams
  const requestedProId = searchParams.get('professionalId')
  if (user.role === 'PROFESSIONAL' && requestedProId && requestedProId !== user.professionalId) {
    return NextResponse.json({ error: 'Não autorizado para este profissional' }, { status: 403 })
  }
  const proId = user.role === 'PROFESSIONAL' ? user.professionalId : requestedProId
  const requestedClientId = searchParams.get('clientId')
  const clientId = user.role === 'CLIENT' ? user.id : requestedClientId
  if (clientId && user.role !== 'CLIENT') {
    const client = await prisma.user.findFirst({
      where: { id: clientId, tenantId: tenant.id, role: 'CLIENT' },
      select: { id: true },
    })
    if (!client) return NextResponse.json({ error: 'Cliente não encontrado neste estabelecimento' }, { status: 404 })
  }
  const code = searchParams.get('code')?.trim().toUpperCase()
  if (code) {
    const coupon = await prisma.coupon.findFirst({
      where: {
        tenantId: tenant.id,
        code,
        active: true,
        ...(proId ? { professionalId: proId } : {}),
        OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }],
      },
    })
    if (!coupon || (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses)) {
      return NextResponse.json({ error: 'Cupom inválido, expirado ou sem usos disponíveis' }, { status: 404 })
    }
    if (coupon.singleUsePerClient && clientId) {
      const previousUse = await prisma.appointment.findFirst({
        where: {
          clientId,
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
    return NextResponse.json(coupon)
  }
  const where: any = { tenantId: tenant.id }
  if (proId) where.professionalId = proId
  const coupons = await prisma.coupon.findMany({ where, orderBy: { createdAt: 'desc' } })
  return NextResponse.json(coupons)
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug } = await params
  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
  try {
    const user = session.user as { role?: string; tenantSlug?: string; professionalId?: string }
    if (
      !['PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN'].includes(user.role ?? '') ||
      (user.role === 'ADMIN' && user.tenantSlug !== slug)
    ) {
      return NextResponse.json({ error: 'Não autorizado para este estabelecimento' }, { status: 403 })
    }
    const { code, type, value, validUntil, maxUses, professionalId, singleUsePerClient } = await request.json()
    const useOnce = singleUsePerClient !== undefined ? Boolean(singleUsePerClient) : true
    const parsedValue = Number(value)
    const parsedMaxUses = maxUses == null ? null : Number(maxUses)
    const parsedValidUntil = validUntil ? new Date(validUntil) : null
    if (
      typeof code !== 'string' ||
      !code.trim() ||
      !['PERCENT', 'FIXED'].includes(type) ||
      !Number.isFinite(parsedValue) ||
      parsedValue <= 0 ||
      (type === 'PERCENT' && parsedValue > 100) ||
      !professionalId ||
      (parsedMaxUses !== null && (!Number.isInteger(parsedMaxUses) || parsedMaxUses < 1)) ||
      (parsedValidUntil !== null && !Number.isFinite(parsedValidUntil.getTime()))
    ) {
      return NextResponse.json({ error: 'Preencha os dados válidos do cupom' }, { status: 400 })
    }
    const professional = await prisma.professional.findFirst({ where: { id: professionalId, tenantId: tenant.id } })
    if (!professional) return NextResponse.json({ error: 'Profissional não encontrado neste estabelecimento' }, { status: 404 })
    if (user.role === 'PROFESSIONAL' && user.professionalId !== professionalId) {
      return NextResponse.json({ error: 'Não autorizado para este profissional' }, { status: 403 })
    }
    const coupon = await prisma.coupon.create({
      data: {
        code: code.trim().toUpperCase(),
        type,
        value: parsedValue,
        singleUsePerClient: useOnce,
        validUntil: parsedValidUntil,
        maxUses: parsedMaxUses,
        professionalId,
        tenantId: tenant.id,
      },
    })
    return NextResponse.json(coupon)
  } catch (e: any) { console.error(e); return NextResponse.json({ error: 'Erro' }, { status: 500 }) }
}
