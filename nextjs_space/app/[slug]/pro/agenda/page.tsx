import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/db'
import { getRoleHome } from '@/lib/auth-redirect'
import { APPOINTMENT_CONFIRMATION_TEMPLATE_TYPE } from '@/lib/appointment-confirmation'
import { AgendaView } from './agenda-view'

export default async function AgendaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const session = await auth()
  if (!session?.user) redirect('/login')
  const user = session.user as { role?: string; tenantSlug?: string | null; professionalId?: string | null }
  const roleHome = getRoleHome(user.role, user.tenantSlug) ?? '/login'
  if (!['PROFESSIONAL', 'ADMIN'].includes(user.role ?? '') || user.tenantSlug !== slug) redirect(roleHome)

  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) redirect('/login')
  const proId = user.role === 'PROFESSIONAL'
    ? user.professionalId
    : (await prisma.professional.findFirst({ where: { tenantId: tenant.id }, select: { id: true } }))?.id

  if (!proId) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted-foreground">Cadastre um profissional no salão antes de gerenciar a agenda.</p>
        <a href={`/${slug}/admin`} className="text-primary underline mt-2 inline-block">Ir para o Admin do Salão</a>
      </div>
    )
  }

  const professional = await prisma.professional.findFirst({
    where: { id: proId, tenantId: tenant.id },
    select: { user: { select: { name: true } } },
  })
  if (!professional) redirect(roleHome)

  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7)
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 30)

  const [appointments, schedules, confirmationTemplate] = await Promise.all([
    prisma.appointment.findMany({
      where: { professionalId: proId, tenantId: tenant.id, date: { gte: start, lte: end } },
      include: {
        service: true,
        coupon: { select: { code: true } },
        client: { select: { id: true, name: true, phone: true } },
        tenant: { select: { name: true } },
      },
      orderBy: { date: 'asc' },
    }),
    prisma.schedule.findMany({ where: { professionalId: proId, tenantId: tenant.id } }),
    prisma.messageTemplate.findFirst({
      where: {
        professionalId: proId,
        tenantId: tenant.id,
        type: APPOINTMENT_CONFIRMATION_TEMPLATE_TYPE,
      },
      select: { content: true },
    }),
  ])

  return <AgendaView
    slug={slug}
    appointments={appointments.map((a) => ({
      id: a.id,
      clientId: a.client.id,
      clientName: a.client.name ?? '',
      clientPhone: a.client.phone ?? '',
      serviceName: a.service.name ?? '',
      couponCode: a.coupon?.code ?? null,
      startTime: a.startTime,
      endTime: a.endTime,
      status: a.status,
      date: a.date.toISOString(),
      notes: a.notes,
    }))}
    professionalId={proId}
    professionalName={professional.user.name}
    confirmationMessage={confirmationTemplate?.content ?? null}
    schedules={schedules.map((s: any) => ({ id: s.id, dayOfWeek: s.dayOfWeek, startTime: s.startTime, endTime: s.endTime }))}
  />
}
