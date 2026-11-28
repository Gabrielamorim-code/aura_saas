export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/db'

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug } = await params
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json([])
  const proId = new URL(request.url).searchParams.get('professionalId')
  const where: any = { tenantId: tenant.id }
  if (proId) where.professionalId = proId
  const coupons = await prisma.coupon.findMany({ where, orderBy: { createdAt: 'desc' } })
  return NextResponse.json(coupons)
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug } = await params
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
  try {
    const { code, type, value, validUntil, maxUses, professionalId } = await request.json()
    const coupon = await prisma.coupon.create({
      data: { code, type, value, validUntil: validUntil ? new Date(validUntil) : null, maxUses: maxUses ?? null, professionalId, tenantId: tenant.id },
    })
    return NextResponse.json(coupon)
  } catch (e: any) { console.error(e); return NextResponse.json({ error: 'Erro' }, { status: 500 }) }
}
