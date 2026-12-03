import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { getDbForSlug } from '@/lib/db'
import { getRoleHome } from '@/lib/auth-redirect'
import { RecordsView } from './records-view'

export default async function RecordsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const session = await auth()
  if (!session?.user) redirect('/login')
  const user = session.user as { role?: string; tenantSlug?: string | null; professionalId?: string | null }
  const roleHome = getRoleHome(user.role, user.tenantSlug) ?? '/login'
  if (!['PROFESSIONAL', 'ADMIN'].includes(user.role ?? '') || user.tenantSlug !== slug) redirect(roleHome)
  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({ where: { slug }, select: { id: true } })
  if (!tenant) redirect('/login')
  const proId = user.role === 'PROFESSIONAL'
    ? user.professionalId
    : (await prisma.professional.findFirst({ where: { tenantId: tenant.id }, select: { id: true } }))?.id
  if (!proId) redirect(roleHome)

  const records = await prisma.clientRecord.findMany({
    where: { professionalId: proId, tenantId: tenant.id },
    include: { client: { select: { name: true } }, appointment: { select: { date: true, startTime: true } } },
    orderBy: { createdAt: 'desc' },
    take: 50,
  })

  return <RecordsView slug={slug} records={records.map((r: any) => ({
    id: r.id, clientName: r.client?.name ?? '', procedure: r.procedure, notes: r.notes ?? '',
    date: r.appointment?.date?.toISOString() ?? r.createdAt.toISOString(),
  }))} />
}
