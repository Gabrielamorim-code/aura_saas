import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/db'
import { SettingsForm } from './settings-form'

export default async function SettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const session = await auth()
  if (!session?.user) redirect('/login')
  const role = (session.user as any)?.role
  if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') redirect('/login')
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) redirect('/')
  return <SettingsForm slug={slug} name={tenant.name} phone={tenant.phone ?? ''} address={tenant.address ?? ''} inactivityDays={tenant.inactivityDays} />
}
