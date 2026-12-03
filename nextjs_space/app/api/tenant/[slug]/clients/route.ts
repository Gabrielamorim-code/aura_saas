export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getDbForSlug } from '@/lib/db'

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug } = await params
  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Salão não encontrado' }, { status: 404 })
  try {
    const { name, email, password, phone, primaryProId } = await request.json()
    if (!name || !email) return NextResponse.json({ error: 'Nome e email são obrigatórios' }, { status: 400 })

    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) return NextResponse.json({ error: 'E-mail já cadastrado' }, { status: 400 })

    const bcrypt = (await import('bcryptjs')).default
    const passwordHash = await bcrypt.hash(password || 'cliente123', 10)

    const user = await prisma.user.create({
      data: {
        name,
        email,
        phone: phone || null,
        passwordHash,
        role: 'CLIENT',
        tenantId: tenant.id,
        primaryProId: primaryProId || null,
      },
      include: {
        primaryPro: { include: { user: { select: { name: true } } } },
      },
    })
    return NextResponse.json(user)
  } catch (e: any) {
    console.error('Create client error:', e)
    return NextResponse.json({ error: 'Erro ao cadastrar cliente' }, { status: 500 })
  }
}
