export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { requireProfessionalOrAdmin } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import { isValidId, parseStrictJsonBody } from '@/lib/security/validators'

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ slug: string; id: string }> },
) {
  const { slug, id } = await params
  if (!isValidId(id)) {
    return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 })
  }

  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, ['active', 'singleUsePerClient'])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { active, singleUsePerClient } = parsed.data
    if (
      (active !== undefined && typeof active !== 'boolean') ||
      (singleUsePerClient !== undefined && typeof singleUsePerClient !== 'boolean') ||
      (active === undefined && singleUsePerClient === undefined)
    ) {
      return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
    }

    const scopeWhere = {
      id,
      tenantId: access.tenant.id,
      ...(access.user.role === 'PROFESSIONAL'
        ? { professionalId: access.user.professionalId ?? '' }
        : {}),
    }

    const result = await access.prisma.coupon.updateMany({
      where: scopeWhere,
      data: {
        ...(active !== undefined ? { active } : {}),
        ...(singleUsePerClient !== undefined ? { singleUsePerClient } : {}),
      },
    })

    if (!result.count) {
      return NextResponse.json({ error: 'Cupom não encontrado' }, { status: 404 })
    }

    const updated = await access.prisma.coupon.findFirst({
      where: scopeWhere,
      select: {
        id: true,
        code: true,
        type: true,
        value: true,
        singleUsePerClient: true,
        validUntil: true,
        maxUses: true,
        usedCount: true,
        active: true,
        professionalId: true,
      },
    })
    return NextResponse.json(updated)
  } catch (error) {
    return handleApiError('tenant/coupons/update', error, 'Erro ao atualizar cupom')
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ slug: string; id: string }> },
) {
  const { slug, id } = await params
  if (!isValidId(id)) {
    return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 })
  }

  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response

  try {
    const scopeWhere = {
      id,
      tenantId: access.tenant.id,
      ...(access.user.role === 'PROFESSIONAL'
        ? { professionalId: access.user.professionalId ?? '' }
        : {}),
    }

    const coupon = await access.prisma.coupon.findFirst({
      where: scopeWhere,
      select: { id: true },
    })
    if (!coupon) {
      return NextResponse.json({ error: 'Cupom não encontrado' }, { status: 404 })
    }

    const linkedAppointments = await access.prisma.appointment.count({
      where: { couponId: coupon.id, tenantId: access.tenant.id },
    })
    if (linkedAppointments) {
      return NextResponse.json(
        { error: 'Este cupom já foi usado em agendamentos; desative-o para impedir novos usos' },
        { status: 409 },
      )
    }

    await access.prisma.coupon.deleteMany({ where: scopeWhere })
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleApiError('tenant/coupons/delete', error, 'Erro ao excluir cupom')
  }
}
