import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { getDbForSlug } from '@/lib/db'
import { seedDemoTenant } from '@/lib/demo-seed'
import { handleApiError } from '@/lib/security/error-handler'
import { checkRateLimit, RATE_LIMIT_RULES, rateLimitExceededResponse } from '@/lib/security/rate-limit'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function POST(request: Request) {
  const rate = checkRateLimit(request, RATE_LIMIT_RULES.DEMO_START)
  if (!rate.allowed) {
    return rateLimitExceededResponse(
      rate,
      'Muitas sessões de demonstração iniciadas em sequência. Aguarde alguns minutos.',
    )
  }

  try {
    const slug = `demo-${randomUUID().replace(/-/g, '')}`
    const password = `${randomUUID()}${randomUUID()}`
    const passwordHash = await bcrypt.hash(password, 12)
    const prisma = getDbForSlug(slug)

    const { adminEmail } = await prisma.$transaction(
      async (tx) => {
        const tenant = await tx.tenant.create({
          data: {
            slug,
            name: 'Studio Aura Beleza & Estética (Demo)',
            phone: '(11) 90000-0000',
            address: 'Rua Exemplo, 250 - Vila Madalena, São Paulo - SP',
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
        })
        return seedDemoTenant(tx, tenant, passwordHash)
      },
      { maxWait: 5_000, timeout: 22_000 },
    )

    return NextResponse.json({
      email: adminEmail,
      password,
      slug,
      tenantSlug: slug,
      redirectUrl: `/${slug}/admin`,
    })
  } catch (error) {
    return handleApiError('demo/start', error, 'Não foi possível criar o ambiente de demonstração.')
  }
}
