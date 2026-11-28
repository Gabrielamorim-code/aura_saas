export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/db'

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user || (session.user as any)?.role !== 'SUPER_ADMIN') {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }
  const { id } = await params
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id },
      include: {
        _count: { select: { users: true, professionals: true, appointments: true, services: true } },
      },
    })
    if (!tenant) return NextResponse.json({ error: 'Salão não encontrado' }, { status: 404 })
    return NextResponse.json(tenant)
  } catch (error: any) {
    console.error('Fetch tenant error:', error)
    return NextResponse.json({ error: 'Erro ao buscar salão' }, { status: 500 })
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user || (session.user as any)?.role !== 'SUPER_ADMIN') {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }
  const { id } = await params
  try {
    const data = await request.json()
    const { name, slug, phone, address, inactivityDays, active } = data
    const updateData: any = {}
    if (name !== undefined) updateData.name = name
    if (slug !== undefined) updateData.slug = slug
    if (phone !== undefined) updateData.phone = phone
    if (address !== undefined) updateData.address = address
    if (inactivityDays !== undefined) updateData.inactivityDays = Number(inactivityDays)
    if (active !== undefined) updateData.active = Boolean(active)

    const tenant = await prisma.tenant.update({
      where: { id },
      data: updateData,
    })
    return NextResponse.json(tenant)
  } catch (error: any) {
    console.error('Update tenant error:', error)
    return NextResponse.json({ error: 'Erro ao atualizar' }, { status: 500 })
  }
}
