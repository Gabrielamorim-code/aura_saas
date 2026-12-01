import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/db'
import { getRoleHome } from '@/lib/auth-redirect'
import { SuperAdminDashboard } from './dashboard'

export const metadata = { title: 'Super Admin' }

export default async function AdminPage() {
  const session = await auth()
  if (!session?.user) redirect('/login')
  const user = session.user as { role?: string; tenantSlug?: string | null }
  if (user.role !== 'SUPER_ADMIN') redirect(getRoleHome(user.role, user.tenantSlug) ?? '/login')

  const tenants = await prisma.tenant.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      _count: { select: { users: true, professionals: true, appointments: true, services: true } },
    },
  })

  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      tenant: { select: { name: true, slug: true } },
      professional: { select: { id: true, specialties: true } },
    },
  })

  const appointments = await prisma.appointment.findMany({
    orderBy: { date: 'desc' },
    take: 100,
    include: {
      tenant: { select: { name: true, slug: true } },
      client: { select: { name: true, email: true, phone: true } },
      professional: { include: { user: { select: { name: true } } } },
      service: { select: { name: true, price: true, duration: true } },
    },
  })

  return (
    <SuperAdminDashboard
      tenants={tenants.map((t: any) => ({
        id: t.id,
        slug: t.slug,
        name: t.name,
        phone: t.phone ?? '',
        address: t.address ?? '',
        inactivityDays: t.inactivityDays ?? 30,
        active: t.active,
        createdAt: t.createdAt.toISOString(),
        users: t._count?.users ?? 0,
        professionals: t._count?.professionals ?? 0,
        appointments: t._count?.appointments ?? 0,
        services: t._count?.services ?? 0,
      }))}
      allUsers={users.map((u: any) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone ?? '',
        role: u.role,
        createdAt: u.createdAt.toISOString(),
        tenantName: u.tenant?.name ?? 'Geral / Sem salão',
        tenantSlug: u.tenant?.slug ?? '',
      }))}
      allAppointments={appointments.map((a: any) => ({
        id: a.id,
        tenantName: a.tenant?.name ?? 'Salão',
        clientName: a.client?.name ?? 'Cliente',
        clientPhone: a.client?.phone ?? '',
        proName: a.professional?.user?.name ?? 'Profissional',
        serviceName: a.service?.name ?? 'Serviço',
        price: a.service?.price ?? 0,
        date: a.date.toISOString(),
        startTime: a.startTime,
        endTime: a.endTime,
        status: a.status,
      }))}
    />
  )
}
