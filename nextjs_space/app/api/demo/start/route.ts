import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { getDbForSlug, prisma } from '@/lib/db'
import { seedDemoTenant } from '@/lib/demo-seed'
import { isValidCpf, normalizeCpf } from '@/lib/cpf'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

interface DemoStartPayload {
  fullName?: unknown
  cpf?: unknown
  birthDate?: unknown
}

function parseBirthDate(value: unknown): Date | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null

  const [year, month, day] = trimmed.split('-').map(Number)
  const parsed = new Date(Date.UTC(year, month - 1, day))

  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null
  }

  const now = new Date()
  if (year < 1900 || parsed > now) return null

  return parsed
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as DemoStartPayload | null

    const fullName =
      typeof body?.fullName === 'string'
        ? body.fullName.trim().replace(/\s+/g, ' ')
        : ''
    if (fullName.length < 3 || !fullName.includes(' ')) {
      return NextResponse.json(
        { error: 'Informe seu nome completo.' },
        { status: 400 },
      )
    }

    const cpf = typeof body?.cpf === 'string' ? normalizeCpf(body.cpf) : ''
    if (!isValidCpf(cpf)) {
      return NextResponse.json(
        { error: 'Informe um CPF válido.' },
        { status: 400 },
      )
    }

    const birthDate = parseBirthDate(body?.birthDate)
    if (!birthDate) {
      return NextResponse.json(
        { error: 'Informe uma data de nascimento válida.' },
        { status: 400 },
      )
    }

    const existingLead = await prisma.demoLead.findUnique({
      where: { cpf },
      select: { id: true },
    })

    if (existingLead) {
      return NextResponse.json(
        {
          error:
            'Já existe uma demonstração registrada para este CPF. Cada pessoa pode solicitar apenas uma demonstração.',
        },
        { status: 409 },
      )
    }

    const slug = `demo-${randomUUID().replace(/-/g, '')}`
    const password = `${randomUUID()}${randomUUID()}`
    const passwordHash = await bcrypt.hash(password, 12)
    const demoPrisma = getDbForSlug(slug)

    const { adminEmail, tenantId } = await demoPrisma.$transaction(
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
        const seeded = await seedDemoTenant(tx, tenant, passwordHash)
        return { adminEmail: seeded.adminEmail, tenantId: tenant.id }
      },
      { maxWait: 5_000, timeout: 22_000 },
    )

    await prisma.demoLead.create({
      data: {
        fullName,
        cpf,
        birthDate,
        tenantId,
        tenantSlug: slug,
      },
    })

    return NextResponse.json({
      email: adminEmail,
      password,
      slug,
      tenantSlug: slug,
      redirectUrl: `/${slug}/admin`,
    })
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: string }).code === 'P2002'
    ) {
      return NextResponse.json(
        {
          error:
            'Já existe uma demonstração registrada para este CPF. Cada pessoa pode solicitar apenas uma demonstração.',
        },
        { status: 409 },
      )
    }

    console.error('Demo environment creation failed:', error)
    return NextResponse.json(
      {
        error: 'Não foi possível criar o ambiente de demonstração.',
        details: error instanceof Error
          ? error.message.replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, '[database URL]').slice(0, 500)
          : 'Erro inesperado ao criar o ambiente demo.',
      },
      { status: 500 },
    )
  }
}
