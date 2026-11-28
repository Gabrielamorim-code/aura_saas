export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/db'

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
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
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
  try {
    const { name, description, duration, price, professionalId } = await request.json()
    const service = await prisma.service.create({ data: { name, description, duration, price, professionalId, tenantId: tenant.id } })
    return NextResponse.json(service)
  } catch (e: any) { console.error(e); return NextResponse.json({ error: 'Erro' }, { status: 500 }) }
}
