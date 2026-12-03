import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { getDbForSlug } from '@/lib/db'
import { getRoleHome } from '@/lib/auth-redirect'
import { CouponsClient } from './coupons-client'

export default async function CouponsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const session = await auth()
  if (!session?.user) redirect('/login')
  const user = session.user as { role?: string; tenantSlug?: string | null; professionalId?: string | null }
  const roleHome = getRoleHome(user.role, user.tenantSlug) ?? '/login'
  if (!['PROFESSIONAL', 'ADMIN'].includes(user.role ?? '') || user.tenantSlug !== slug) redirect(roleHome)
  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({ where: { slug }, select: { id: true } })
  if (!tenant) redirect('/login')
  const proId = user.role === 'PROFESSIONAL'
    ? user.professionalId
    : (await prisma.professional.findFirst({ where: { tenantId: tenant.id }, select: { id: true } }))?.id
  if (!proId) redirect(roleHome)
  const coupons = await prisma.coupon.findMany({ where: { professionalId: proId, tenantId: tenant.id }, orderBy: { createdAt: 'desc' } })
  return <CouponsClient slug={slug} proId={proId} coupons={coupons.map((c: any) => ({ id: c.id, code: c.code, type: c.type, value: c.value, validUntil: c.validUntil?.toISOString() ?? null, maxUses: c.maxUses, usedCount: c.usedCount, active: c.active, singleUsePerClient: c.singleUsePerClient }))} />
}
