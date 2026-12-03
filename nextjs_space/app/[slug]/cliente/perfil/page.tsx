import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { getDbForSlug } from '@/lib/db'
import { getRoleHome } from '@/lib/auth-redirect'
import { ProfileForm } from './profile-form'

export default async function PerfilPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const session = await auth()
  if (!session?.user) redirect('/login')
  const userSession = session.user as { role?: string; tenantSlug?: string | null }
  const roleHome = getRoleHome(userSession.role, userSession.tenantSlug) ?? '/login'
  if (userSession.role !== 'CLIENT' || userSession.tenantSlug !== slug) redirect(roleHome)
  const prisma = getDbForSlug(slug)
  const user = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (!user) redirect(roleHome)
  return <ProfileForm slug={slug} name={user.name} email={user.email} phone={user.phone ?? ''} birthday={user.birthday?.toISOString()?.split('T')[0] ?? ''} />
}
