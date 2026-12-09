import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { getDbForSlug } from '@/lib/db'
import { getRoleHome } from '@/lib/auth-redirect'
import { TenantAdminDashboard } from './dashboard'

export default async function TenantAdminPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const session = await auth()
  if (!session?.user) redirect('/login')
  const user = session.user as { role?: string; tenantSlug?: string | null }
  const role = user.role
  const roleHome = getRoleHome(role, user.tenantSlug) ?? '/login'
  if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') redirect(roleHome)
  if (role === 'ADMIN' && user.tenantSlug !== slug) redirect(roleHome)
  const prisma = getDbForSlug(slug)

  const tenant = await prisma.tenant.findUnique({
    where: { slug },
    include: {
      services: {
        orderBy: { createdAt: 'desc' },
        include: { professional: { include: { user: { select: { name: true } } } } },
      },
      schedules: {
        include: { professional: { include: { user: { select: { name: true } } } } },
        orderBy: [{ professionalId: 'asc' }, { dayOfWeek: 'asc' }],
      },
      coupons: {
        where: { active: true, OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }] },
        orderBy: { createdAt: 'desc' },
      },
    },
  })
  if (!tenant) redirect('/login')

  const now = new Date()
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const todayEnd = new Date(todayStart)
  todayEnd.setDate(todayEnd.getDate() + 1)

  const weekStart = new Date(todayStart)
  weekStart.setDate(weekStart.getDate() - weekStart.getDay())

  const [todayApptsCount, weekApptsCount, totalClientsCount, professionals, clients, appointments, coupons, messages] =
    await Promise.all([
      prisma.appointment.count({
        where: { tenantId: tenant.id, date: { gte: todayStart, lt: todayEnd } },
      }),
      prisma.appointment.count({
        where: { tenantId: tenant.id, date: { gte: weekStart } },
      }),
      prisma.user.count({ where: { tenantId: tenant.id, role: 'CLIENT' } }),
      prisma.professional.findMany({
        where: { tenantId: tenant.id },
        include: {
          user: { select: { name: true, email: true, phone: true } },
          services: true,
          _count: { select: { appointments: true, services: true } },
        },
      }),
      prisma.user.findMany({
        where: { tenantId: tenant.id, role: 'CLIENT' },
        orderBy: { createdAt: 'desc' },
        include: {
          primaryPro: { include: { user: { select: { name: true } } } },
        },
      }),
      prisma.appointment.findMany({
        where: { tenantId: tenant.id },
        orderBy: { date: 'desc' },
        take: 200,
        include: {
          service: true,
          client: { select: { name: true, phone: true, email: true } },
          professional: { include: { user: { select: { name: true } } } },
        },
      }),
      prisma.coupon.findMany({
        where: { tenantId: tenant.id },
        orderBy: { createdAt: 'desc' },
        include: { professional: { include: { user: { select: { name: true } } } } },
      }),
      prisma.professionalMessageTemplate.findMany({
        where: { tenantId: tenant.id },
        include: { professional: { select: { user: { select: { name: true } } } } },
        orderBy: { updatedAt: 'desc' },
      }),
    ])

  return (
    <TenantAdminDashboard
      slug={slug}
      tenantName={tenant.name}
      tenantPhone={tenant.phone ?? ''}
      tenantAddress={tenant.address ?? ''}
      todayApptsCount={todayApptsCount}
      weekApptsCount={weekApptsCount}
      totalClientsCount={totalClientsCount}
      inactivityDays={tenant.inactivityDays}
      professionals={professionals.map((p) => ({
        id: p.id,
        name: p.user?.name ?? '',
        email: p.user?.email ?? '',
        phone: p.user?.phone ?? '',
        active: p.active,
        specialties: p.specialties ?? '',
        bio: p.bio ?? '',
        appointmentsCount: p._count?.appointments ?? 0,
        servicesCount: p._count?.services ?? 0,
      }))}
      clients={clients.map((c: any) => ({
        id: c.id,
        name: c.name,
        email: c.email,
        phone: c.phone ?? '',
        createdAt: c.createdAt.toISOString(),
        primaryProId: c.primaryProId ?? null,
        primaryProName: c.primaryPro?.user?.name ?? null,
      }))}
      appointments={appointments.map((a) => ({
        id: a.id,
        clientName: a.client?.name ?? 'Cliente',
        clientPhone: a.client?.phone ?? '',
        clientEmail: a.client?.email ?? '',
        proId: a.professionalId,
        proName: a.professional?.user?.name ?? 'Profissional',
        serviceName: a.service?.name ?? 'Serviço',
        duration: a.service?.duration ?? 60,
        price: a.service?.price ?? 0,
        date: a.date.toISOString(),
        startTime: a.startTime,
        endTime: a.endTime,
        status: a.status,
      }))}
      services={(tenant.services || []).map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description ?? '',
        duration: s.duration,
        price: s.price,
        active: s.active,
        professionalId: s.professionalId,
        professionalName: (s as any).professional?.user?.name ?? 'Profissional',
      }))}
      schedules={(tenant.schedules || []).map((sch) => ({
        id: sch.id,
        professionalId: sch.professionalId,
        professionalName: (sch as any).professional?.user?.name ?? 'Profissional',
        dayOfWeek: sch.dayOfWeek,
        startTime: sch.startTime,
        endTime: sch.endTime,
      }))}
      coupons={coupons.map((coupon) => ({
        id: coupon.id,
        code: coupon.code,
        type: coupon.type,
        value: coupon.value,
        validUntil: coupon.validUntil?.toISOString() ?? null,
        maxUses: coupon.maxUses,
        usedCount: coupon.usedCount,
        active: coupon.active,
        singleUsePerClient: coupon.singleUsePerClient,
        professionalId: coupon.professionalId,
        professionalName: coupon.professional.user?.name ?? 'Profissional',
      }))}
      couponProfessionals={professionals.map((professional) => ({
        id: professional.id,
        name: professional.user?.name ?? 'Profissional',
      }))}
      inviteCoupons={(tenant.coupons || []).filter((coupon) => coupon.maxUses === null || coupon.usedCount < coupon.maxUses).map((coupon) => ({
        id: coupon.id,
        code: coupon.code,
        type: coupon.type,
        value: coupon.value,
        professionalId: coupon.professionalId,
      }))}
      messages={messages.map((message) => ({
        id: message.id,
        name: message.name,
        content: message.content,
        professionalId: message.professionalId,
        professionalName: message.professional?.user?.name ?? 'Profissional',
        createdAt: message.createdAt.toISOString(),
        updatedAt: message.updatedAt.toISOString(),
      }))}
    />
  )
}
