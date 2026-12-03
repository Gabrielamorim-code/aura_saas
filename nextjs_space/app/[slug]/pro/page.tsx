import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { getDbForSlug } from '@/lib/db'
import { getRoleHome } from '@/lib/auth-redirect'
import type { ProfessionalDashboardTab } from '@/components/layouts/professional-panel-shell'
import { ProDashboard } from './dashboard'

export default async function ProPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const [{ slug }, { tab: tabValue }] = await Promise.all([params, searchParams])
  const tab = Array.isArray(tabValue) ? tabValue[0] : tabValue
  const dashboardTabs: ProfessionalDashboardTab[] = [
    'overview',
    'appts_today',
    'appts_all',
    'clients',
    'services',
    'schedules',
    'blocks',
    'coupons',
    'messages',
    'new_booking',
  ]
  const initialTab = dashboardTabs.includes(tab as ProfessionalDashboardTab)
    ? tab as ProfessionalDashboardTab
    : 'overview'
  const session = await auth()
  if (!session?.user) redirect('/login')
  const user = session.user as { role?: string; tenantSlug?: string | null; professionalId?: string | null }
  const role = user.role
  const roleHome = getRoleHome(role, user.tenantSlug) ?? '/login'
  if (!['PROFESSIONAL', 'ADMIN'].includes(role ?? '') || user.tenantSlug !== slug) redirect(roleHome)
  const prisma = getDbForSlug(slug)

  const tenant = await prisma.tenant.findUnique({
    where: { slug },
  })
  if (!tenant) redirect('/login')

  const proId = role === 'PROFESSIONAL'
    ? user.professionalId
    : (await prisma.professional.findFirst({
        where: { tenantId: tenant.id },
        select: { id: true },
      }))?.id ?? null

  if (!proId) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted-foreground">
          {role === 'ADMIN'
            ? 'Nenhum profissional cadastrado neste estabelecimento para exibir o painel.'
            : 'Sua conta ainda não está vinculada a um profissional neste estabelecimento.'}
        </p>
      </div>
    )
  }

  const currentPro = await prisma.professional.findUnique({
    where: { id: proId, tenantId: tenant.id },
    include: { user: true },
  })
  if (!currentPro) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted-foreground">Sua conta não está vinculada a um profissional ativo neste estabelecimento.</p>
      </div>
    )
  }

  const now = new Date()
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const todayEnd = new Date(todayStart)
  todayEnd.setDate(todayEnd.getDate() + 1)

  const weekStart = new Date(todayStart)
  weekStart.setDate(weekStart.getDate() - weekStart.getDay())

  // Busca dados RESTRITOS exclusivamente a este profissional
  const [appointments, services, schedules, blocks, clients, coupons, messages] = await Promise.all([
    prisma.appointment.findMany({
      where: { professionalId: proId, tenantId: tenant.id },
      include: {
        service: true,
        coupon: { select: { code: true } },
        client: { select: { name: true, phone: true, email: true } },
        tenant: { select: { name: true } },
      },
      orderBy: { date: 'desc' },
      take: 200,
    }),
    prisma.service.findMany({
      where: { professionalId: proId, tenantId: tenant.id },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.schedule.findMany({
      where: { professionalId: proId, tenantId: tenant.id },
      orderBy: { dayOfWeek: 'asc' },
    }),
    prisma.scheduleBlock.findMany({
      where: { professionalId: proId, tenantId: tenant.id },
      orderBy: { startDate: 'desc' },
    }),
    // Clientes que estão vinculados diretamente a este profissional ou que já agendaram com ele
    prisma.user.findMany({
      where: {
        tenantId: tenant.id,
        role: 'CLIENT',
        OR: [
          { primaryProId: proId },
          { appointments: { some: { professionalId: proId } } },
        ],
      },
      orderBy: { name: 'asc' },
    }),
    prisma.coupon.findMany({ where: { professionalId: proId, tenantId: tenant.id }, orderBy: { createdAt: 'desc' } }),
    prisma.professionalMessageTemplate.findMany({
      where: { professionalId: proId, tenantId: tenant.id },
      include: { professional: { select: { user: { select: { name: true } } } } },
      orderBy: { updatedAt: 'desc' },
    }),
  ])

  return (
    <ProDashboard
      slug={slug}
      initialTab={initialTab}
      tenantName={tenant.name}
      proId={proId}
      proName={currentPro.user?.name ?? 'Profissional'}
      proEmail={currentPro.user?.email ?? ''}
      specialties={currentPro.specialties ?? ''}
      appointments={appointments.map((a) => ({
        id: a.id,
        clientId: a.clientId,
        clientName: a.client?.name ?? 'Cliente',
        clientPhone: a.client?.phone ?? '',
        clientEmail: a.client?.email ?? '',
        serviceName: a.service?.name ?? 'Serviço',
        couponCode: a.coupon?.code ?? null,
        duration: a.service?.duration ?? 60,
        price: a.service?.price ?? 0,
        date: a.date.toISOString(),
        startTime: a.startTime,
        endTime: a.endTime,
        status: a.status,
        notes: a.notes,
      }))}
      services={services.map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description ?? '',
        duration: s.duration,
        price: s.price,
        active: s.active,
      }))}
      schedules={schedules.map((sch) => ({
        id: sch.id,
        dayOfWeek: sch.dayOfWeek,
        startTime: sch.startTime,
        endTime: sch.endTime,
      }))}
      blocks={blocks.map((b) => ({
        id: b.id,
        startDate: b.startDate.toISOString(),
        endDate: b.endDate.toISOString(),
        reason: b.reason ?? 'Bloqueio de horário',
      }))}
      clients={clients.map((c) => ({
        id: c.id,
        name: c.name,
        email: c.email,
        phone: c.phone ?? '',
        createdAt: c.createdAt.toISOString(),
        isPrimary: c.primaryProId === proId,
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
      }))}
      messages={messages.map((message) => ({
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
