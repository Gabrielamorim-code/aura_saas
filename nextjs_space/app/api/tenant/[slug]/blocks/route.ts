export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/db'

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug } = await params
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Salão não encontrado' }, { status: 404 })

  const url = new URL(request.url)
  const proId = url.searchParams.get('professionalId')
  const where: any = { tenantId: tenant.id }
  if (proId) where.professionalId = proId

  const blocks = await prisma.scheduleBlock.findMany({
    where,
    orderBy: { startDate: 'desc' },
    include: { professional: { include: { user: { select: { name: true } } } } },
  })
  return NextResponse.json(blocks)
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug } = await params
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Salão não encontrado' }, { status: 404 })

  try {
    const { professionalId, startDate, endDate, reason } = await request.json()
    if (!professionalId || !startDate || !endDate) {
      return NextResponse.json({ error: 'Profissional, data/hora inicial e final são obrigatórios' }, { status: 400 })
    }

    const block = await prisma.scheduleBlock.create({
      data: {
        professionalId,
        tenantId: tenant.id,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        reason: reason || 'Bloqueio de agenda / Intervalo',
      },
    })
    return NextResponse.json(block)
  } catch (e: any) {
    console.error('Create schedule block error:', e)
    return NextResponse.json({ error: 'Erro ao criar bloqueio' }, { status: 500 })
  }
}
