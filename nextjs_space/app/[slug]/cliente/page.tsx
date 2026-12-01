import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/db'
import { getSaoPauloDateTime } from '@/lib/sao-paulo-time'
import { getRoleHome } from '@/lib/auth-redirect'
import { ClientHome } from './client-home'

export default async function ClientePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const session = await auth()
  if (!session?.user) redirect(`/login`)
  const user = session.user as { role?: string; tenantSlug?: string | null }
  const roleHome = getRoleHome(user.role, user.tenantSlug) ?? '/login'
  if (user.role !== 'CLIENT' || user.tenantSlug !== slug) redirect(roleHome)

  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) redirect('/login')

  const userId = session.user.id
  const todayInSaoPaulo = getSaoPauloDateTime().date
  const todayStart = new Date(`${todayInSaoPaulo}T00:00:00.000Z`)

  const [upcoming, past, lastPro] = await Promise.all([
    prisma.appointment.findMany({
      where: { clientId: userId, tenantId: tenant.id, date: { gte: todayStart }, status: { not: 'CANCELLED' } },
      include: { service: true, professional: { include: { user: { select: { name: true } } } } },
      orderBy: { date: 'asc' },
    }),
    prisma.appointment.findMany({
      where: { clientId: userId, tenantId: tenant.id, status: 'COMPLETED' },
      include: { service: true, professional: { include: { user: { select: { name: true } } } } },
      orderBy: { date: 'desc' }, take: 5,
    }),
    prisma.appointment.findFirst({
      where: { clientId: userId, tenantId: tenant.id },
      orderBy: { date: 'desc' },
      include: { professional: { include: { user: { select: { name: true, avatar: true } } } } },
    }),
  ])

  const professionals = await prisma.professional.findMany({
    where: { tenantId: tenant.id, active: true },
    include: { user: { select: { id: true, name: true, avatar: true } }, services: { where: { active: true } } },
  })

  return <ClientHome
    slug={slug}
    tenantName={tenant.name}
    upcoming={upcoming.map((a: any) => ({ id: a.id, proName: a.professional?.user?.name ?? '', serviceName: a.service?.name ?? '', date: a.date.toISOString(), startTime: a.startTime, status: a.status }))}
    past={past.map((a: any) => ({ id: a.id, proName: a.professional?.user?.name ?? '', serviceName: a.service?.name ?? '', date: a.date.toISOString(), startTime: a.startTime }))}
    lastProId={lastPro?.professional?.id ?? null}
    lastProName={lastPro?.professional?.user?.name ?? null}
    professionals={professionals.map((p: any) => ({ id: p.id, name: p.user?.name ?? '', services: (p.services ?? []).map((s: any) => ({ id: s.id, name: s.name, duration: s.duration, price: s.price })) }))}
  />
}
