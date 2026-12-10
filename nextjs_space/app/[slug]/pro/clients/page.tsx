import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { getDbForSlug, isDemoSlug } from '@/lib/db'
import { getRoleHome } from '@/lib/auth-redirect'
import { ClientsView } from './clients-view'

export default async function ClientsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const session = await auth()
  if (!session?.user) redirect('/login')
  const user = session.user as { role?: string; tenantSlug?: string | null; professionalId?: string | null }
  const roleHome = getRoleHome(user.role, user.tenantSlug) ?? '/login'
  if (!['PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN'].includes(user.role ?? '')) redirect(roleHome)
  if (user.role !== 'SUPER_ADMIN' && user.tenantSlug !== slug) redirect(roleHome)

  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({
    where: { slug },
    select: { id: true, name: true, inactivityDays: true, active: true, expiresAt: true },
  })
  if (!tenant || !tenant.active) redirect('/login')
  if (isDemoSlug(slug) && (!tenant.expiresAt || tenant.expiresAt <= new Date())) redirect('/login')

  const proId = user.role === 'PROFESSIONAL'
    ? user.professionalId
    : (await prisma.professional.findFirst({ where: { tenantId: tenant.id }, select: { id: true } }))?.id
  if (!proId) redirect(roleHome)

  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - (tenant.inactivityDays ?? 30))
  const now = new Date()

  const myClients = await prisma.user.findMany({
    where: { tenantId: tenant.id, role: 'CLIENT', appointments: { some: { professionalId: proId } } },
    select: {
      id: true,
      name: true,
      phone: true,
      birthday: true,
      appointments: {
        where: { professionalId: proId },
        orderBy: { date: 'desc' },
        take: 1,
        select: { date: true },
      },
    },
  })

  const inactive = myClients
    .filter((c) => {
      const lastAppt = c.appointments?.[0]
      return !lastAppt || new Date(lastAppt.date) < cutoff
    })
    .map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone ?? '',
      lastDate: c.appointments?.[0]?.date?.toISOString() ?? null,
    }))

  const birthdays = myClients
    .filter((c) => {
      if (!c.birthday) return false
      const b = new Date(c.birthday)
      return b.getMonth() === now.getMonth()
    })
    .map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone ?? '',
      birthday: c.birthday?.toISOString() ?? '',
    }))

  return <ClientsView slug={slug} tenantName={tenant.name} inactive={inactive} birthdays={birthdays} />
}
