import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { getDbForSlug, isDemoSlug } from '@/lib/db'
import { getSaoPauloDateTime } from '@/lib/sao-paulo-time'
import { getRoleHome } from '@/lib/auth-redirect'
import { ClientHome } from './client-home'

export default async function ClientePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const session = await auth()
  if (!session?.user) redirect('/login')
  const user = session.user as { role?: string; tenantSlug?: string | null }
  const roleHome = getRoleHome(user.role, user.tenantSlug) ?? '/login'
  const demoPreview = user.role === 'ADMIN' && isDemoSlug(slug) && user.tenantSlug === slug
  if ((user.role !== 'CLIENT' && !demoPreview) || (user.role === 'CLIENT' && user.tenantSlug !== slug)) {
    redirect(roleHome)
  }

  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({
    where: { slug },
    select: { id: true, name: true, active: true, expiresAt: true },
  })
  if (!tenant || !tenant.active) redirect('/login')
  if (isDemoSlug(slug) && (!tenant.expiresAt || tenant.expiresAt <= new Date())) redirect('/login')

  const demoClient = demoPreview
    ? await prisma.user.findFirst({
        where: { tenantId: tenant.id, role: 'CLIENT' },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      })
    : null
  const userId = demoPreview ? demoClient?.id : session.user.id
  if (!userId) redirect(roleHome)

  const todayInSaoPaulo = getSaoPauloDateTime().date
  const todayStart = new Date(`${todayInSaoPaulo}T00:00:00.000Z`)

  const [upcoming, past, lastPro, professionals] = await Promise.all([
    prisma.appointment.findMany({
      where: { clientId: userId, tenantId: tenant.id, date: { gte: todayStart }, status: { not: 'CANCELLED' } },
      select: {
        id: true,
        date: true,
        startTime: true,
        status: true,
        service: { select: { name: true } },
        professional: { select: { user: { select: { name: true } } } },
      },
      orderBy: { date: 'asc' },
    }),
    prisma.appointment.findMany({
      where: { clientId: userId, tenantId: tenant.id, status: 'COMPLETED' },
      select: {
        id: true,
        date: true,
        startTime: true,
        service: { select: { name: true } },
        professional: { select: { user: { select: { name: true } } } },
      },
      orderBy: { date: 'desc' },
      take: 5,
    }),
    prisma.appointment.findFirst({
      where: { clientId: userId, tenantId: tenant.id },
      orderBy: { date: 'desc' },
      select: {
        professional: { select: { id: true, user: { select: { name: true } } } },
      },
    }),
    prisma.professional.findMany({
      where: { tenantId: tenant.id, active: true },
      select: {
        id: true,
        user: { select: { name: true } },
        services: {
          where: { active: true },
          select: { id: true, name: true, duration: true, price: true },
        },
      },
    }),
  ])

  return (
    <ClientHome
      slug={slug}
      clientId={userId}
      demoPreview={demoPreview}
      tenantName={tenant.name}
      upcoming={upcoming.map((a) => ({
        id: a.id,
        proName: a.professional?.user?.name ?? '',
        serviceName: a.service?.name ?? '',
        date: a.date.toISOString(),
        startTime: a.startTime,
        status: a.status,
      }))}
      past={past.map((a) => ({
        id: a.id,
        proName: a.professional?.user?.name ?? '',
        serviceName: a.service?.name ?? '',
        date: a.date.toISOString(),
        startTime: a.startTime,
      }))}
      lastProId={lastPro?.professional?.id ?? null}
      lastProName={lastPro?.professional?.user?.name ?? null}
      professionals={professionals.map((p) => ({
        id: p.id,
        name: p.user?.name ?? '',
        services: (p.services ?? []).map((s) => ({
          id: s.id,
          name: s.name,
          duration: s.duration,
          price: s.price,
        })),
      }))}
    />
  )
}
