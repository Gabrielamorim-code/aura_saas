export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/db'

export async function POST(request: Request) {
  const session = await auth()
  if (!session?.user || (session.user as any)?.role !== 'SUPER_ADMIN') {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }
  try {
    const { name, slug } = await request.json()
    if (!name || !slug) return NextResponse.json({ error: 'Nome e slug obrigatórios' }, { status: 400 })
    const existing = await prisma.tenant.findUnique({ where: { slug } })
    if (existing) return NextResponse.json({ error: 'Slug já existe' }, { status: 400 })
    const tenant = await prisma.tenant.create({ data: { name, slug } })
    return NextResponse.json(tenant)
  } catch (error: any) {
    console.error('Create tenant error:', error)
    return NextResponse.json({ error: 'Erro ao criar salão' }, { status: 500 })
  }
}
