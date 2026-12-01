import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { getRoleHome } from '@/lib/auth-redirect'
import { SignupForm } from './signup-form'

export const metadata = { title: 'Cadastrar' }

export default async function SignupPage() {
  const session = await auth()
  if (session?.user) {
    const user = session.user as { role?: string; tenantSlug?: string | null }
    redirect(getRoleHome(user.role, user.tenantSlug) ?? '/login')
  }
  return <SignupForm />
}
