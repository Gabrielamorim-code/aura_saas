export const dynamic = 'force-dynamic'

import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { requireProfessionalOrAdmin } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import { isValidId, parseStrictJsonBody } from '@/lib/security/validators'

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, ['couponId'])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { couponId } = parsed.data
    if (couponId !== undefined && couponId !== null && !isValidId(couponId)) {
      return NextResponse.json({ error: 'Cupom inválido' }, { status: 400 })
    }

    let coupon: { id: string; code: string; type: string; value: number } | null = null
    if (typeof couponId === 'string') {
      const found = await access.prisma.coupon.findFirst({
        where: {
          id: couponId,
          tenantId: access.tenant.id,
          active: true,
          OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }],
          ...(access.user.role === 'PROFESSIONAL'
            ? { professionalId: access.user.professionalId ?? '' }
            : {}),
        },
        select: {
          id: true,
          code: true,
          type: true,
          value: true,
          maxUses: true,
          usedCount: true,
        },
      })
      if (!found || (found.maxUses !== null && found.usedCount >= found.maxUses)) {
        return NextResponse.json({ error: 'Cupom inválido ou sem usos disponíveis' }, { status: 400 })
      }
      coupon = { id: found.id, code: found.code, type: found.type, value: found.value }
    }

    const token = crypto.randomBytes(16).toString('hex')
    const invite = await access.prisma.inviteLink.create({
      data: {
        tenantId: access.tenant.id,
        token,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
      select: { token: true },
    })

    return NextResponse.json({
      token: invite.token,
      coupon,
    })
  } catch (error) {
    return handleApiError('tenant/invite/create', error, 'Erro ao gerar link de convite')
  }
}
