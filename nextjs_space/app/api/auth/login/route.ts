export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { getDemoPrisma, isDemoSlug, prisma } from '@/lib/db'
import { handleApiError } from '@/lib/security/error-handler'
import { checkRateLimit, RATE_LIMIT_RULES, rateLimitExceededResponse } from '@/lib/security/rate-limit'
import {
  isValidEmail,
  isValidPassword,
  normalizeEmail,
  parseStrictJsonBody,
} from '@/lib/security/validators'

const loginUserSelect = {
  id: true,
  name: true,
  email: true,
  passwordHash: true,
  role: true,
  tenantId: true,
  tenant: {
    select: {
      slug: true,
      active: true,
      expiresAt: true,
    },
  },
  professional: {
    select: {
      id: true,
      active: true,
    },
  },
} as const

export async function POST(request: Request) {
  const rate = checkRateLimit(request, RATE_LIMIT_RULES.AUTH_LOGIN)
  if (!rate.allowed) {
    return rateLimitExceededResponse(
      rate,
      'Muitas tentativas de login. Aguarde alguns minutos antes de tentar novamente.',
    )
  }

  try {
    const parsed = await parseStrictJsonBody(request, ['email', 'password'])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { email, password } = parsed.data
    if (!isValidEmail(email) || !isValidPassword(password)) {
      return NextResponse.json({ error: 'Email e senha são obrigatórios' }, { status: 400 })
    }

    const normalizedEmail = normalizeEmail(email)
    const user = normalizedEmail.endsWith('@demo.aura')
      ? await getDemoPrisma().user.findUnique({
          where: { email: normalizedEmail },
          select: loginUserSelect,
        })
      : (await prisma.user.findUnique({
          where: { email: normalizedEmail },
          select: loginUserSelect,
        })) ??
        (await getDemoPrisma().user.findUnique({
          where: { email: normalizedEmail },
          select: loginUserSelect,
        }))

    if (!user || !user.passwordHash) {
      return NextResponse.json({ error: 'Credenciais inválidas' }, { status: 401 })
    }

    const valid = await bcrypt.compare(password, user.passwordHash)
    if (!valid) {
      return NextResponse.json({ error: 'Credenciais inválidas' }, { status: 401 })
    }

    if (user.role !== 'SUPER_ADMIN') {
      if (!user.tenant || !user.tenant.active) {
        return NextResponse.json({ error: 'Estabelecimento inativo ou indisponível' }, { status: 403 })
      }
      if (
        isDemoSlug(user.tenant.slug) &&
        (!user.tenant.expiresAt || user.tenant.expiresAt <= new Date())
      ) {
        return NextResponse.json({ error: 'Esta demonstração expirou' }, { status: 410 })
      }
      if (user.role === 'PROFESSIONAL' && (!user.professional || !user.professional.active)) {
        return NextResponse.json({ error: 'Conta de profissional inativa' }, { status: 403 })
      }
    }

    return NextResponse.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
      tenantSlug: user.tenant?.slug ?? null,
      professionalId: user.professional?.id ?? null,
    })
  } catch (error) {
    return handleApiError('auth/login', error, 'Erro ao fazer login')
  }
}
