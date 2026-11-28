import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { SignupForm } from './signup-form'

export const metadata = { title: 'Cadastrar' }

export default async function SignupPage() {
  const session = await auth()
  if (session?.user) redirect('/')
  return <SignupForm />
}
