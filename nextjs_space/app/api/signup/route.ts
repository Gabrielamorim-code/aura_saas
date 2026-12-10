export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { getDbForInviteToken, isDemoSlug, prisma } from '@/lib/db'
import { handleApiError } from '@/lib/security/error-handler'
import { checkRateLimit, RATE_LIMIT_RULES, rateLimitExceededResponse } from '@/lib/security/rate-limit'
import {
  isValidDateOnly,
  isValidEmail,
  isValidPassword,
  normalizeEmail,
  parseStrictJsonBody,
  validateStringField,
} from '@/lib/security/validators'

export async function POST(request: Request) {
  const rate = checkRateLimit(request, RATE_LIMIT_RULES.SIGNUP)
  if (!rate.allowed) {
    return rateLimitExceededResponse(
      rate,
      'Muitas tentativas de cadastro. Aguarde alguns minutos e tente novamente.',
    )
  }

  try {
    const parsed = await parseStrictJsonBody(request, [
      'name',
      'email',
      'password',
      'phone',
      'birthday',
      'inviteToken',
    ])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { name, email, password, phone, birthday, inviteToken } = parsed.data

    const nameResult = validateStringField(name, { required: true, minLength: 2, maxLength: 120 })
    if (!nameResult.ok || !nameResult.value) {
      return NextResponse.json({ error: 'Informe um nome válido (entre 2 e 120 caracteres).' }, { status: 400 })
    }
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: 'Informe um e-mail válido.' }, { status: 400 })
    }
    if (!isValidPassword(password)) {
      return NextResponse.json({ error: 'A senha deve ter entre 6 e 128 caracteres.' }, { status: 400 })
    }

    const phoneResult = validateStringField(phone, { required: false, maxLength: 30 })
    if (!phoneResult.ok) {
      return NextResponse.json({ error: 'Telefone inválido.' }, { status: 400 })
    }

    let parsedBirthday: Date | null = null
    if (birthday !== undefined && birthday !== null && birthday !== '') {
      if (!isValidDateOnly(birthday)) {
        return NextResponse.json({ error: 'Data de nascimento inválida.' }, { status: 400 })
      }
      parsedBirthday = new Date(`${birthday}T00:00:00.000Z`)
      if (parsedBirthday > new Date()) {
        return NextResponse.json({ error: 'Data de nascimento não pode ser futura.' }, { status: 400 })
      }
    }

    const tokenResult = validateStringField(inviteToken, { required: false, maxLength: 128 })
    if (!tokenResult.ok) {
      return NextResponse.json({ error: 'Link de convite inválido' }, { status: 400 })
    }
    const cleanToken = tokenResult.value

    const normalizedEmail = normalizeEmail(email)
    const database = cleanToken ? await getDbForInviteToken(cleanToken) : prisma
    if (!database) {
      return NextResponse.json({ error: 'Link de convite inválido' }, { status: 400 })
    }

    const existing = await database.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    })
    if (existing) {
      return NextResponse.json({ error: 'Este email já está cadastrado' }, { status: 400 })
    }

    let resolvedTenantId: string | null = null
    if (cleanToken) {
      const invite = await database.inviteLink.findUnique({
        where: { token: cleanToken },
        select: {
          tenantId: true,
          expiresAt: true,
          tenant: {
            select: {
              slug: true,
              active: true,
              expiresAt: true,
            },
          },
        },
      })

      if (!invite || !invite.tenant.active) {
        return NextResponse.json({ error: 'Link de convite inválido' }, { status: 400 })
      }
      if (invite.expiresAt && invite.expiresAt < new Date()) {
        return NextResponse.json({ error: 'Link de convite expirado' }, { status: 400 })
      }
      if (
        isDemoSlug(invite.tenant.slug) &&
        (!invite.tenant.expiresAt || invite.tenant.expiresAt <= new Date())
      ) {
        return NextResponse.json({ error: 'Esta demonstração expirou' }, { status: 410 })
      }
      if (isDemoSlug(invite.tenant.slug)) {
        const existingPublicUser = await prisma.user.findUnique({
          where: { email: normalizedEmail },
          select: { id: true },
        })
        if (existingPublicUser) {
          return NextResponse.json({ error: 'Este email já está cadastrado' }, { status: 400 })
        }
      }
      resolvedTenantId = invite.tenantId
    }

    const passwordHash = await bcrypt.hash(password, 12)
    const user = await database.user.create({
      data: {
        name: nameResult.value,
        email: normalizedEmail,
        passwordHash,
        phone: phoneResult.value,
        birthday: parsedBirthday,
        role: 'CLIENT',
        tenantId: resolvedTenantId,
      },
      select: {
        id: true,
        email: true,
        name: true,
      },
    })

    return NextResponse.json(user, { status: 201 })
  } catch (error) {
    return handleApiError('signup', error, 'Erro ao criar conta')
  }
}
