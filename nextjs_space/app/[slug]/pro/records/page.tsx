import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/db'
import { RecordsView } from './records-view'

export default async function RecordsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const session = await auth()
  if (!session?.user || (session.user as any)?.role !== 'PROFESSIONAL') redirect('/login')
  const proId = (session.user as any)?.professionalId
  if (!proId) redirect('/login')

  const records = await prisma.clientRecord.findMany({
    where: { professionalId: proId },
    include: { client: { select: { name: true } }, appointment: { select: { date: true, startTime: true } } },
    orderBy: { createdAt: 'desc' },
    take: 50,
  })

  return <RecordsView slug={slug} records={records.map((r: any) => ({
    id: r.id, clientName: r.client?.name ?? '', procedure: r.procedure, notes: r.notes ?? '',
    date: r.appointment?.date?.toISOString() ?? r.createdAt.toISOString(),
  }))} />
}
