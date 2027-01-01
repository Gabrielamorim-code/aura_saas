export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { getDbForInviteToken, isDemoSlug, prisma } from '@/lib/db'
import { handleApiError } from '@/lib/security/error-handler'
import { sendLeadSignupNotification } from '@/lib/security/mailer'
import { checkRateLimit, RATE_LIMIT_RULES, rateLimitExceededResponse } from '@/lib/security/rate-limit'
import {
  isValidCpfOrCnpj,
  isValidDateOnly,
  isValidEmail,
  isValidPassword,
  normalizeDocument,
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
      'document',
      'phone',
      'password',
      'birthday',
      'inviteToken',
    ])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { name, email, document, phone, password, birthday, inviteToken } = parsed.data

    const nameResult = validateStringField(name, { required: true, minLength: 2, maxLength: 120 })
    if (!nameResult.ok || !nameResult.value) {
      return NextResponse.json(
        { error: 'Informe um nome válido (entre 2 e 120 caracteres).' },
        { status: 400 },
      )
    }
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: 'Informe um e-mail válido.' }, { status: 400 })
    }

    const normalizedEmail = normalizeEmail(email)
    const tokenResult = validateStringField(inviteToken, { required: false, maxLength: 128 })
    if (!tokenResult.ok) {
      return NextResponse.json({ error: 'Link de convite inválido' }, { status: 400 })
    }
    const cleanToken = tokenResult.value

    if (cleanToken) {
      if (!isValidPassword(password)) {
        return NextResponse.json(
          { error: 'A senha deve ter entre 6 e 128 caracteres.' },
          { status: 400 },
        )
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
          return NextResponse.json(
            { error: 'Data de nascimento não pode ser futura.' },
            { status: 400 },
          )
        }
      }

      const database = await getDbForInviteToken(cleanToken)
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

      const invite = await database.inviteLink.findUnique({
        where: { token: cleanToken },
        select: {
          tenantId: true,
          expiresAt: true,
          tenant: { select: { slug: true, active: true, expiresAt: true } },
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

      const passwordHash = await bcrypt.hash(password, 12)
      const user = await database.user.create({
        data: {
          name: nameResult.value,
          email: normalizedEmail,
          passwordHash,
          phone: phoneResult.value,
          birthday: parsedBirthday,
          role: 'CLIENT',
          tenantId: invite.tenantId,
        },
        select: { id: true, email: true, name: true },
      })

      return NextResponse.json(user, { status: 201 })
    }

    if (!isValidCpfOrCnpj(document)) {
      return NextResponse.json({ error: 'Informe um CPF ou CNPJ válido.' }, { status: 400 })
    }

    const phoneResult = validateStringField(phone, { required: true, minLength: 8, maxLength: 30 })
    const phoneDigits = phoneResult.ok && phoneResult.value ? phoneResult.value.replace(/\D/g, '') : ''
    if (!phoneResult.ok || !phoneResult.value || phoneDigits.length < 10 || phoneDigits.length > 15) {
      return NextResponse.json({ error: 'Informe um número de WhatsApp válido.' }, { status: 400 })
    }

    const normalizedDoc = normalizeDocument(document)
    const lead = await prisma.leadSignup.create({
      data: {
        name: nameResult.value,
        email: normalizedEmail,
        document: normalizedDoc,
        phone: phoneResult.value,
        status: 'PENDING',
      },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
      },
    })

    try {
      await sendLeadSignupNotification({
        name: lead.name,
        email: lead.email,
        document: normalizedDoc,
        phone: phoneResult.value,
        createdAt: lead.createdAt,
      })
    } catch (mailError) {
      const error = mailError && typeof mailError === 'object' ? mailError as {
        code?: unknown
        stack?: unknown
      } : {}
      const code = typeof error.code === 'string' ? error.code : 'MAIL_NOTIFICATION_FAILED'
      const location = typeof error.stack === 'string'
        ? error.stack.split('\n').find((line) => line.includes('mailer.ts'))?.trim()
        : undefined
      console.error('[signup] lead saved; notification failed', {
        code,
        location: location ?? 'lib/security/mailer.ts',
      })
    }

    return NextResponse.json(
      {
        id: lead.id,
        email: lead.email,
        name: lead.name,
        message: 'Cadastro recebido com sucesso! Nossa equipe entrará em contato.',
      },
      { status: 201 },
    )
  } catch (error) {
    return handleApiError('signup', error, 'Erro ao criar conta')
  }
}
