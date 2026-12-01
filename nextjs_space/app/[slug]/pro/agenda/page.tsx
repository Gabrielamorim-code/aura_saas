import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/db'
import { AgendaView } from './agenda-view'

export default async function AgendaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const session = await auth()
  if (!session?.user) redirect('/login')
  const role = (session.user as any)?.role
  let proId = (session.user as any)?.professionalId
  if (role !== 'PROFESSIONAL' && role !== 'SUPER_ADMIN') redirect('/login')

  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) redirect('/')

  if (role === 'SUPER_ADMIN' && !proId) {
    const firstPro = await prisma.professional.findFirst({ where: { tenantId: tenant.id } })
    proId = firstPro?.id ?? null
  }

  if (!proId) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted-foreground">Cadastre um profissional no salão antes de gerenciar a agenda.</p>
        <a href={`/${slug}/admin`} className="text-primary underline mt-2 inline-block">Ir para o Admin do Salão</a>
      </div>
    )
  }

  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7)
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 30)

  const [appointments, schedules] = await Promise.all([
    prisma.appointment.findMany({
      where: { professionalId: proId, date: { gte: start, lte: end } },
      include: { service: true, client: { select: { id: true, name: true, phone: true } } },
      orderBy: { date: 'asc' },
    }),
    prisma.schedule.findMany({ where: { professionalId: proId } }),
  ])

  return <AgendaView
    slug={slug}
    appointments={appointments.map((a) => ({
      id: a.id,
      clientId: a.client.id,
      clientName: a.client.name ?? '',
      clientPhone: a.client.phone ?? '',
      serviceName: a.service.name ?? '',
      startTime: a.startTime,
      endTime: a.endTime,
      status: a.status,
      date: a.date.toISOString(),
      notes: a.notes,
    }))}
    professionalId={proId}
    schedules={schedules.map((s: any) => ({ id: s.id, dayOfWeek: s.dayOfWeek, startTime: s.startTime, endTime: s.endTime }))}
  />
}
