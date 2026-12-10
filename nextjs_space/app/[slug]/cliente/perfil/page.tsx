import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { getDbForSlug, isDemoSlug } from '@/lib/db'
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
  const tenant = await prisma.tenant.findUnique({
    where: { slug },
    select: { id: true, active: true, expiresAt: true },
  })
  if (!tenant || !tenant.active) redirect('/login')
  if (isDemoSlug(slug) && (!tenant.expiresAt || tenant.expiresAt <= new Date())) redirect('/login')

  const user = await prisma.user.findFirst({
    where: { id: session.user.id, tenantId: tenant.id, role: 'CLIENT' },
    select: { name: true, email: true, phone: true, birthday: true },
  })
  if (!user) redirect(roleHome)

  return (
    <ProfileForm
      slug={slug}
      name={user.name}
      email={user.email}
      phone={user.phone ?? ''}
      birthday={user.birthday?.toISOString()?.split('T')[0] ?? ''}
    />
  )
}
