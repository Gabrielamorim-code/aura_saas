export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getDbForSlug } from '@/lib/db'
import bcrypt from 'bcryptjs'

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug } = await params
  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Salão não encontrado' }, { status: 404 })
  try {
    const { name, email, password, specialties, bio } = await request.json()
    if (!name || !email || !password) return NextResponse.json({ error: 'Campos obrigatórios' }, { status: 400 })
    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) return NextResponse.json({ error: 'Email já cadastrado' }, { status: 400 })
    const passwordHash = await bcrypt.hash(password, 12)
    const user = await prisma.user.create({ data: { name, email, passwordHash, role: 'PROFESSIONAL', tenantId: tenant.id } })
    const pro = await prisma.professional.create({ data: { userId: user.id, tenantId: tenant.id, specialties: specialties ?? null, bio: bio ?? null } })
    return NextResponse.json({ id: pro.id, name: user.name })
  } catch (e: any) { console.error(e); return NextResponse.json({ error: 'Erro' }, { status: 500 }) }
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
  const pros = await prisma.professional.findMany({
    where: { tenantId: tenant.id, active: true },
    include: { user: { select: { name: true, avatar: true } }, services: { where: { active: true } } },
  })
  return NextResponse.json(pros)
}
