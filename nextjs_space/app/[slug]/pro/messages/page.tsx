import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { getDbForSlug } from '@/lib/db'
import { getRoleHome } from '@/lib/auth-redirect'
import { MessagesClient } from './messages-client'

export default async function ProfessionalMessagesPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const session = await auth()
  if (!session?.user) redirect('/login')

  const user = session.user as {
    role?: string
    tenantSlug?: string | null
    professionalId?: string | null
  }
  const role = user.role ?? ''
  const roleHome = getRoleHome(role, user.tenantSlug) ?? '/login'
  if (!['PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN'].includes(role)) {
    redirect(roleHome)
  }
  if (role !== 'SUPER_ADMIN' && user.tenantSlug !== slug) redirect(roleHome)
  if (role === 'PROFESSIONAL') redirect(`/${slug}/pro?tab=messages`)

  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({
    where: { slug },
    select: { id: true },
  })
  if (!tenant) redirect(roleHome)

  const professionalId = role === 'PROFESSIONAL' ? user.professionalId ?? null : null
  if (role === 'PROFESSIONAL' && !professionalId) redirect(roleHome)

  const where = {
    tenantId: tenant.id,
    ...(professionalId ? { professionalId } : {}),
  }
  const [professionals, messages] = await Promise.all([
    role === 'PROFESSIONAL'
      ? prisma.professional.findMany({
          where: { id: professionalId ?? '', tenantId: tenant.id },
          select: { id: true, user: { select: { name: true } } },
        })
      : prisma.professional.findMany({
          where: { tenantId: tenant.id },
          select: { id: true, user: { select: { name: true } } },
          orderBy: { user: { name: 'asc' } },
        }),
    prisma.professionalMessageTemplate.findMany({
      where,
      include: {
        professional: { select: { id: true, user: { select: { name: true } } } },
      },
      orderBy: { updatedAt: 'desc' },
    }),
  ])

  return (
    <MessagesClient
      slug={slug}
      role={role}
      professionalId={professionalId}
      professionals={professionals.map((professional) => ({
        id: professional.id,
        name: professional.user.name,
      }))}
      initialMessages={messages.map((message) => ({
        id: message.id,
        name: message.name,
        content: message.content,
        professionalId: message.professionalId,
        professionalName: message.professional.user.name,
        createdAt: message.createdAt.toISOString(),
        updatedAt: message.updatedAt.toISOString(),
      }))}
    />
  )
}
