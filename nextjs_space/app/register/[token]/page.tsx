import { getDbForInviteToken } from '@/lib/db'
import { notFound } from 'next/navigation'
import { InviteSignupForm } from './invite-signup-form'

export const metadata = { title: 'Cadastro por Convite' }

export default async function InviteRegisterPage({ params, searchParams }: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ coupon?: string | string[] }>
}) {
  const { token } = await params
  const { coupon: couponParam } = await searchParams
  const couponCode = Array.isArray(couponParam) ? couponParam[0] : couponParam
  const database = await getDbForInviteToken(token)
  if (!database) notFound()
  const invite = await database.inviteLink.findUnique({
    where: { token },
    include: { tenant: true },
  })
  if (!invite || (invite.expiresAt && invite.expiresAt < new Date())) {
    notFound()
  }
  if (invite.tenant.slug.startsWith('demo-') && invite.tenant.expiresAt && invite.tenant.expiresAt <= new Date()) {
    notFound()
  }
  const foundCoupon = couponCode ? await database.coupon.findFirst({
    where: {
      tenantId: invite.tenantId,
      code: couponCode.toUpperCase(),
      active: true,
      OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }],
    },
  }) : null
  const coupon = foundCoupon && (foundCoupon.maxUses === null || foundCoupon.usedCount < foundCoupon.maxUses) ? foundCoupon : null
  const couponDescription = coupon
    ? coupon.type === 'PERCENT'
      ? `${coupon.value}% de desconto`
      : `R$ ${coupon.value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} de desconto`
    : null
  return <InviteSignupForm tenantName={invite?.tenant?.name ?? 'Salão'} inviteToken={token} couponCode={coupon?.code ?? null} couponDescription={couponDescription} />
}
