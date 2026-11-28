import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/db'
import { ProfileForm } from './profile-form'

export default async function PerfilPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const session = await auth()
  if (!session?.user) redirect('/login')
  const user = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (!user) redirect('/login')
  return <ProfileForm slug={slug} name={user.name} email={user.email} phone={user.phone ?? ''} birthday={user.birthday?.toISOString()?.split('T')[0] ?? ''} />
}
