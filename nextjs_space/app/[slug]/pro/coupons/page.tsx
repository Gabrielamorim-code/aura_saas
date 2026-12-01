import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/db'
import { CouponsClient } from './coupons-client'

export default async function CouponsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const session = await auth()
  if (!session?.user || (session.user as any)?.role !== 'PROFESSIONAL') redirect('/login')
  const proId = (session.user as any)?.professionalId
  if (!proId) redirect('/login')
  const coupons = await prisma.coupon.findMany({ where: { professionalId: proId }, orderBy: { createdAt: 'desc' } })
  return <CouponsClient slug={slug} proId={proId} coupons={coupons.map((c: any) => ({ id: c.id, code: c.code, type: c.type, value: c.value, validUntil: c.validUntil?.toISOString() ?? null, maxUses: c.maxUses, usedCount: c.usedCount, active: c.active, singleUsePerClient: c.singleUsePerClient }))} />
}
