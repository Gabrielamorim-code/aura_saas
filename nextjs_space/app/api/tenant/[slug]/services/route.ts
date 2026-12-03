export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getDbForSlug } from '@/lib/db'

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
  const url = new URL(request.url)
  const proId = url.searchParams.get('professionalId')
  const where: any = { tenantId: tenant.id, active: true }
  if (proId) where.professionalId = proId
  const services = await prisma.service.findMany({ where, include: { professional: { include: { user: { select: { name: true } } } } } })
  return NextResponse.json(services)
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug } = await params
  const prisma = getDbForSlug(slug)
  const user = session.user as { role?: string; tenantSlug?: string; professionalId?: string }
  if (
    !['PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN'].includes(user.role ?? '') ||
    (user.role === 'ADMIN' && user.tenantSlug !== slug)
  ) return NextResponse.json({ error: 'Não autorizado para este estabelecimento' }, { status: 403 })
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
  try {
    const { name, description, duration, price, professionalId } = await request.json()
    const parsedDuration = Number(duration)
    const parsedPrice = Number(price)
    if (!name || !professionalId || !Number.isInteger(parsedDuration) || parsedDuration < 5 || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
      return NextResponse.json({ error: 'Informe nome, duração e preço válidos' }, { status: 400 })
    }
    const professional = await prisma.professional.findFirst({ where: { id: professionalId, tenantId: tenant.id } })
    if (!professional) return NextResponse.json({ error: 'Profissional não encontrado neste estabelecimento' }, { status: 404 })
    if (user.role === 'PROFESSIONAL' && user.professionalId !== professionalId) {
      return NextResponse.json({ error: 'Não autorizado para este profissional' }, { status: 403 })
    }
    const service = await prisma.service.create({ data: { name, description, duration: parsedDuration, price: parsedPrice, professionalId, tenantId: tenant.id } })
    return NextResponse.json(service)
  } catch (e: any) { console.error(e); return NextResponse.json({ error: 'Erro' }, { status: 500 }) }
}
