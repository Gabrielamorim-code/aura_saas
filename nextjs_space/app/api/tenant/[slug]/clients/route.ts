export const dynamic = 'force-dynamic'

import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { isDemoSlug, prisma as publicPrisma } from '@/lib/db'
import { requireProfessionalOrAdmin } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import {
  isValidEmail,
  isValidId,
  isValidPassword,
  normalizeEmail,
  parseStrictJsonBody,
  validateStringField,
} from '@/lib/security/validators'

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, [
      'name',
      'email',
      'password',
      'phone',
      'primaryProId',
    ])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { name, email, password, phone, primaryProId } = parsed.data
    const nameResult = validateStringField(name, { required: true, minLength: 2, maxLength: 120 })
    if (!nameResult.ok || !nameResult.value) {
      return NextResponse.json({ error: 'Nome válido é obrigatório.' }, { status: 400 })
    }
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: 'E-mail válido é obrigatório.' }, { status: 400 })
    }

    const phoneResult = validateStringField(phone, { required: false, maxLength: 30 })
    if (!phoneResult.ok) {
      return NextResponse.json({ error: 'Telefone inválido.' }, { status: 400 })
    }

    if (password !== undefined && password !== null && password !== '' && !isValidPassword(password)) {
      return NextResponse.json({ error: 'A senha deve ter entre 6 e 128 caracteres.' }, { status: 400 })
    }

    let resolvedPrimaryProId: string | null = null
    if (access.user.role === 'PROFESSIONAL') {
      if (primaryProId !== undefined && primaryProId !== null && primaryProId !== access.user.professionalId) {
        return NextResponse.json(
          { error: 'Profissionais só podem vincular clientes ao próprio perfil.' },
          { status: 403 },
        )
      }
      resolvedPrimaryProId = access.user.professionalId
    } else if (primaryProId !== undefined && primaryProId !== null && primaryProId !== '') {
      if (!isValidId(primaryProId)) {
        return NextResponse.json({ error: 'Profissional principal inválido.' }, { status: 400 })
      }
      const pro = await access.prisma.professional.findFirst({
        where: { id: primaryProId, tenantId: access.tenant.id },
        select: { id: true },
      })
      if (!pro) {
        return NextResponse.json({ error: 'Profissional não encontrado neste estabelecimento.' }, { status: 404 })
      }
      resolvedPrimaryProId = pro.id
    }

    const normalizedEmail = normalizeEmail(email)
    const existing = await access.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    })
    if (existing) {
      return NextResponse.json({ error: 'E-mail já cadastrado' }, { status: 400 })
    }

    if (isDemoSlug(slug)) {
      const existingPublic = await publicPrisma.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      })
      if (existingPublic) {
        return NextResponse.json({ error: 'E-mail já cadastrado' }, { status: 400 })
      }
    }

    const rawPassword = typeof password === 'string' && password.length >= 6
      ? password
      : `${randomUUID()}${randomUUID()}`
    const passwordHash = await bcrypt.hash(rawPassword, 12)

    const user = await access.prisma.user.create({
      data: {
        name: nameResult.value,
        email: normalizedEmail,
        phone: phoneResult.value,
        passwordHash,
        role: 'CLIENT',
        tenantId: access.tenant.id,
        primaryProId: resolvedPrimaryProId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        primaryProId: true,
        createdAt: true,
        primaryPro: {
          select: {
            id: true,
            user: { select: { name: true } },
          },
        },
      },
    })

    return NextResponse.json(user, { status: 201 })
  } catch (error) {
    return handleApiError('tenant/clients/create', error, 'Erro ao cadastrar cliente')
  }
}
