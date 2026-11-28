import { prisma } from '@/lib/db'
import { notFound } from 'next/navigation'
import { InviteSignupForm } from './invite-signup-form'

export const metadata = { title: 'Cadastro por Convite' }

export default async function InviteRegisterPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const invite = await prisma.inviteLink.findUnique({
    where: { token },
    include: { tenant: true },
  })
  if (!invite || (invite.expiresAt && invite.expiresAt < new Date())) {
    notFound()
  }
  return <InviteSignupForm tenantName={invite?.tenant?.name ?? 'Salão'} inviteToken={token} />
}
