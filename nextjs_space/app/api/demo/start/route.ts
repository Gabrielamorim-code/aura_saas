import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { getDbForSlug } from '@/lib/db'
import { seedDemoTenant } from '@/lib/demo-seed'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function POST() {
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
