import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { LoginForm } from './login-form'

export const metadata = { title: 'Entrar' }

export default async function LoginPage() {
  const session = await auth()
  if (session?.user) {
    const role = (session.user as any)?.role
    const slug = (session.user as any)?.tenantSlug
    if (role === 'SUPER_ADMIN') redirect('/admin')
    if (role === 'ADMIN' && slug) redirect(`/${slug}/admin`)
    if (role === 'PROFESSIONAL' && slug) redirect(`/${slug}/pro`)
    if (role === 'CLIENT' && slug) redirect(`/${slug}/cliente`)
    redirect('/')
  }
  return <LoginForm />
}
