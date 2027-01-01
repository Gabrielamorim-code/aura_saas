import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { getDbForSlug, isDemoSlug } from '@/lib/db'
import { getRoleHome } from '@/lib/auth-redirect'
import { SettingsForm } from './settings-form'

export default async function SettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const session = await auth()
  if (!session?.user) redirect('/login')
  const user = session.user as { role?: string; tenantSlug?: string | null }
  const roleHome = getRoleHome(user.role, user.tenantSlug) ?? '/login'
  if (user.role !== 'SUPER_ADMIN' && (user.role !== 'ADMIN' || user.tenantSlug !== slug)) {
    redirect(roleHome)
  }
  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({
    where: { slug },
    select: {
      name: true,
      phone: true,
      address: true,
      inactivityDays: true,
      limitSlotsPerPeriod: true,
      maxSlotsPerPeriod: true,
      logo: true,
      themeMode: true,
      brandPrimary: true,
      brandSecondary: true,
      brandBackground: true,
      active: true,
      expiresAt: true,
    },
  })
  if (!tenant || !tenant.active) redirect('/login')
  if (isDemoSlug(slug) && (!tenant.expiresAt || tenant.expiresAt <= new Date())) redirect('/login')

  return (
    <SettingsForm
      slug={slug}
      name={tenant.name}
      phone={tenant.phone ?? ''}
      address={tenant.address ?? ''}
      inactivityDays={tenant.inactivityDays}
      limitSlotsPerPeriod={tenant.limitSlotsPerPeriod}
      maxSlotsPerPeriod={tenant.maxSlotsPerPeriod}
      logo={tenant.logo}
      themeMode={tenant.themeMode}
      brandPrimary={tenant.brandPrimary}
      brandSecondary={tenant.brandSecondary}
      brandBackground={tenant.brandBackground}
    />
  )
}
