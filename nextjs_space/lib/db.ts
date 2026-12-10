import { PrismaClient } from '@prisma/client'
import { assertSecurityEnvOnStartup } from '@/lib/security/env'

assertSecurityEnvOnStartup()

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
  prismaDemo: PrismaClient | undefined
}

function configureDatabaseUrl(databaseUrl: string, schema?: string) {
  const url = new URL(databaseUrl)
  if (schema) url.searchParams.set('schema', schema)

  if (url.port === '6543' || url.hostname.endsWith('.pooler.supabase.com')) {
    url.searchParams.set('pgbouncer', 'true')
    url.searchParams.set('connection_limit', '1')
  }

  return url.toString()
}

function createPrismaClient(databaseUrl?: string) {
  return databaseUrl
    ? new PrismaClient({ datasources: { db: { url: databaseUrl } } })
    : new PrismaClient()
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient(
  process.env.DATABASE_URL
    ? configureDatabaseUrl(process.env.DATABASE_URL)
    : undefined,
)

globalForPrisma.prisma = prisma

export function getDemoPrisma() {
  if (!globalForPrisma.prismaDemo) {
    const databaseUrl = process.env.DEMO_DATABASE_URL ?? process.env.DATABASE_URL
    if (!databaseUrl) throw new Error('DATABASE_URL ou DEMO_DATABASE_URL não configurada')
    globalForPrisma.prismaDemo = createPrismaClient(configureDatabaseUrl(databaseUrl, 'demo'))
  }

  return globalForPrisma.prismaDemo
}

export function isDemoSlug(slug: string) {
  return slug.startsWith('demo-')
}

export function getDbForSlug(slug: string) {
  return isDemoSlug(slug) ? getDemoPrisma() : prisma
}

export async function getDbForAppointmentId(appointmentId: string) {
  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    select: { id: true },
  })
  return appointment ? prisma : getDemoPrisma()
}

export async function getDbForInviteToken(token: string) {
  const publicInvite = await prisma.inviteLink.findUnique({
    where: { token },
    include: { tenant: { select: { slug: true } } },
  })
  if (publicInvite && !isDemoSlug(publicInvite.tenant.slug)) return prisma

  const demoPrisma = getDemoPrisma()
  const demoInvite = await demoPrisma.inviteLink.findUnique({
    where: { token },
    select: { id: true },
  })
  return demoInvite ? demoPrisma : null
}
