import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { LandingPage } from '@/components/landing/landing-page'

export default async function Home() {
  const session = await auth()
  if (session?.user) {
    const role = (session.user as any)?.role
    const slug = (session.user as any)?.tenantSlug
    if (role === 'SUPER_ADMIN') redirect('/admin')
    if (role === 'ADMIN' && slug) redirect(`/${slug}/admin`)
    if (role === 'PROFESSIONAL' && slug) redirect(`/${slug}/pro`)
    if (role === 'CLIENT' && slug) redirect(`/${slug}/cliente`)
  }
  return <LandingPage />
}
