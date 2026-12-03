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
    const user = session.user as { role?: string; tenantSlug?: string; professionalId?: string }
    if (
      !['PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN'].includes(user.role ?? '') ||
      (user.role === 'ADMIN' && user.tenantSlug !== slug)
    ) return NextResponse.json({ error: 'Não autorizado para este estabelecimento' }, { status: 403 })
    const data = await request.json()
    const { name, description, duration, price, professionalId, active } = data

    const existing = await prisma.service.findFirst({ where: { id, tenant: { slug } } })
    if (!existing) return NextResponse.json({ error: 'Serviço não encontrado' }, { status: 404 })
    if (user.role === 'PROFESSIONAL' && existing.professionalId !== user.professionalId) {
      return NextResponse.json({ error: 'Não autorizado para este profissional' }, { status: 403 })
    }
    if (duration !== undefined && (!Number.isInteger(Number(duration)) || Number(duration) < 5)) {
      return NextResponse.json({ error: 'Duração inválida' }, { status: 400 })
    }
    if (price !== undefined && (!Number.isFinite(Number(price)) || Number(price) < 0)) {
      return NextResponse.json({ error: 'Preço inválido' }, { status: 400 })
    }
    if (professionalId !== undefined) {
      const professional = await prisma.professional.findFirst({ where: { id: professionalId, tenantId: existing.tenantId } })
      if (!professional) return NextResponse.json({ error: 'Profissional não encontrado neste estabelecimento' }, { status: 404 })
    }
    const service = await prisma.service.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(duration !== undefined ? { duration: Number(duration) } : {}),
        ...(price !== undefined ? { price: Number(price) } : {}),
        ...(professionalId !== undefined ? { professionalId } : {}),
        ...(active !== undefined ? { active: Boolean(active) } : {}),
      },
    })
    return NextResponse.json(service)
  } catch (e: any) {
    console.error('Update service error:', e)
    return NextResponse.json({ error: 'Erro ao atualizar serviço' }, { status: 500 })
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug, id } = await params
  const prisma = getDbForSlug(slug)
  try {
    const user = session.user as { role?: string; tenantSlug?: string; professionalId?: string }
    if (
      !['PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN'].includes(user.role ?? '') ||
      (user.role === 'ADMIN' && user.tenantSlug !== slug)
    ) return NextResponse.json({ error: 'Não autorizado para este estabelecimento' }, { status: 403 })
    const service = await prisma.service.findFirst({
      where: { id, tenant: { slug }, ...(user.role === 'PROFESSIONAL' ? { professionalId: user.professionalId } : {}) },
    })
    if (!service) return NextResponse.json({ error: 'Serviço não encontrado' }, { status: 404 })
    await prisma.service.update({ where: { id: service.id }, data: { active: false } })
    return NextResponse.json({ success: true })
  } catch (e: any) {
    console.error(e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
