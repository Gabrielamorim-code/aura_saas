export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import bcrypt from 'bcryptjs'

export async function POST(request: Request) {
  try {
    const data = await request.json()
    const { name, email, password, phone, birthday, tenantId, inviteToken } = data ?? {}

    if (!name || !email || !password) {
      return NextResponse.json({ error: 'Nome, email e senha são obrigatórios' }, { status: 400 })
    }

    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) {
      return NextResponse.json({ error: 'Este email já está cadastrado' }, { status: 400 })
    }

    let resolvedTenantId = tenantId ?? null

    // If invite token, resolve tenant
    if (inviteToken) {
      const invite = await prisma.inviteLink.findUnique({ where: { token: inviteToken } })
      if (!invite) {
        return NextResponse.json({ error: 'Link de convite inválido' }, { status: 400 })
      }
      if (invite.expiresAt && invite.expiresAt < new Date()) {
        return NextResponse.json({ error: 'Link de convite expirado' }, { status: 400 })
      }
      resolvedTenantId = invite.tenantId
    }

    const passwordHash = await bcrypt.hash(password, 12)

    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        phone: phone ?? null,
        birthday: birthday ? new Date(birthday) : null,
        role: 'CLIENT',
        tenantId: resolvedTenantId,
      },
    })

    return NextResponse.json({ id: user.id, email: user.email, name: user.name })
  } catch (error: any) {
    console.error('Signup error:', error)
    return NextResponse.json({ error: 'Erro ao criar conta' }, { status: 500 })
  }
}
