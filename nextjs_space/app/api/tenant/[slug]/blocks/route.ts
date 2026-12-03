export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getDbForSlug } from '@/lib/db'

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug } = await params
  const prisma = getDbForSlug(slug)
  const user = session.user as { role?: string; tenantSlug?: string; professionalId?: string }
  if (
    !['PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN'].includes(user.role ?? '') ||
    (user.role === 'ADMIN' && user.tenantSlug !== slug)
  ) {
    return NextResponse.json({ error: 'Não autorizado para este estabelecimento' }, { status: 403 })
  }
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Salão não encontrado' }, { status: 404 })

  const url = new URL(request.url)
  const requestedProId = url.searchParams.get('professionalId')
  if (user.role === 'PROFESSIONAL' && requestedProId && requestedProId !== user.professionalId) {
    return NextResponse.json({ error: 'Não autorizado para este profissional' }, { status: 403 })
  }
  const proId = user.role === 'PROFESSIONAL' ? user.professionalId : requestedProId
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
  const prisma = getDbForSlug(slug)
  const user = session.user as { role?: string; tenantSlug?: string; professionalId?: string }
  if (
    !['PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN'].includes(user.role ?? '') ||
    (user.role === 'ADMIN' && user.tenantSlug !== slug)
  ) {
    return NextResponse.json({ error: 'Não autorizado para este estabelecimento' }, { status: 403 })
  }
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Salão não encontrado' }, { status: 404 })

  try {
    const { professionalId, startDate, endDate, reason } = await request.json()
    if (!professionalId || !startDate || !endDate) {
      return NextResponse.json({ error: 'Profissional, data/hora inicial e final são obrigatórios' }, { status: 400 })
    }
    const startsAt = new Date(startDate)
    const endsAt = new Date(endDate)
    if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || endsAt <= startsAt) {
      return NextResponse.json(
        { error: 'A data/hora de término deve ser posterior à data/hora de início.' },
        { status: 400 },
      )
    }
    const professional = await prisma.professional.findFirst({ where: { id: professionalId, tenantId: tenant.id } })
    if (!professional) return NextResponse.json({ error: 'Profissional não encontrado neste estabelecimento' }, { status: 404 })
    if (user.role === 'PROFESSIONAL' && user.professionalId !== professionalId) {
      return NextResponse.json({ error: 'Não autorizado para este profissional' }, { status: 403 })
    }

    const block = await prisma.scheduleBlock.create({
      data: {
        professionalId,
        tenantId: tenant.id,
        startDate: startsAt,
        endDate: endsAt,
        reason: reason || 'Bloqueio de agenda / Intervalo',
      },
    })
    return NextResponse.json(block)
  } catch (e: any) {
    console.error('Create schedule block error:', e)
    return NextResponse.json({ error: 'Erro ao criar bloqueio' }, { status: 500 })
  }
}
