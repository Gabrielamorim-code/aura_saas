import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { LandingPage } from '@/components/landing/landing-page'
import { getRoleHome } from '@/lib/auth-redirect'

export default async function Home() {
  const session = await auth()
  if (session?.user) {
    const user = session.user as { role?: string; tenantSlug?: string | null }
    redirect(getRoleHome(user.role, user.tenantSlug) ?? '/login')
  }
  return <LandingPage />
}
