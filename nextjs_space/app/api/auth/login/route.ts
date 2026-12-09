export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { getDemoPrisma, prisma } from '@/lib/db'
import bcrypt from 'bcryptjs'

export async function POST(request: Request) {
  try {
    const { email, password } = await request.json()
    if (!email || !password) {
      return NextResponse.json({ error: 'Email e senha são obrigatórios' }, { status: 400 })
    }
    const normalizedEmail = String(email).trim().toLowerCase()
    const user = normalizedEmail.endsWith('@demo.aura')
      ? await getDemoPrisma().user.findUnique({
          where: { email: normalizedEmail },
          include: { tenant: true, professional: true },
        })
      : (await prisma.user.findUnique({
          where: { email: normalizedEmail },
          include: { tenant: true, professional: true },
        })) ?? (await getDemoPrisma().user.findUnique({
          where: { email: normalizedEmail },
          include: { tenant: true, professional: true },
        }))
    if (!user) {
      return NextResponse.json({ error: 'Credenciais inválidas' }, { status: 401 })
    }
    const valid = await bcrypt.compare(password, user.passwordHash)
    if (!valid) {
      return NextResponse.json({ error: 'Credenciais inválidas' }, { status: 401 })
    }
    return NextResponse.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
      tenantSlug: user?.tenant?.slug ?? null,
      professionalId: user?.professional?.id ?? null,
    })
  } catch (error: any) {
    console.error('Login error:', error)
    return NextResponse.json({ error: 'Erro ao fazer login' }, { status: 500 })
  }
}
