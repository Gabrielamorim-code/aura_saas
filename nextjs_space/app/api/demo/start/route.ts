import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/db'
import { seedDemoTenant } from '@/lib/demo-seed'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function POST() {
  try {
    const slug = `demo-${randomUUID().replace(/-/g, '')}`
    const password = `${randomUUID()}${randomUUID()}`
    const passwordHash = await bcrypt.hash(password, 12)

    const { adminEmail } = await prisma.$transaction(
      async (tx) => {
        const tenant = await tx.tenant.create({
          data: {
            slug,
            name: 'Studio Aura Beleza & Estética (Demo)',
            phone: '(11) 90000-0000',
            address: 'Rua Exemplo, 250 - Vila Madalena, São Paulo - SP',
          },
        })
        return seedDemoTenant(tx, tenant, passwordHash)
      },
      { maxWait: 5_000, timeout: 22_000 },
    )

    return NextResponse.json({
      email: adminEmail,
      password,
      tenantSlug: slug,
      redirectUrl: `/${slug}/admin`,
    })
  } catch (error) {
    console.error('Demo environment creation failed:', error)
    return NextResponse.json(
      { error: 'Não foi possível iniciar a demonstração. Tente novamente.' },
      { status: 500 },
    )
  }
}
