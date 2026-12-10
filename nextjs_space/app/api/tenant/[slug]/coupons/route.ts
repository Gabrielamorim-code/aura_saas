export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { requireProfessionalOrAdmin, requireTenantAccess } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import { checkRateLimit, RATE_LIMIT_RULES, rateLimitExceededResponse } from '@/lib/security/rate-limit'
import { isValidId, parseStrictJsonBody, validateStringField } from '@/lib/security/validators'

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const access = await requireTenantAccess(slug)
  if (!access.ok) return access.response

  try {
    const searchParams = new URL(request.url).searchParams
    const requestedProId = searchParams.get('professionalId')
    const requestedClientId = searchParams.get('clientId')
    const rawCode = searchParams.get('code')

    if (requestedProId && !isValidId(requestedProId)) {
      return NextResponse.json({ error: 'Identificador de profissional inválido.' }, { status: 400 })
    }
    if (requestedClientId && !isValidId(requestedClientId)) {
      return NextResponse.json({ error: 'Identificador de cliente inválido.' }, { status: 400 })
    }

    if (access.user.role === 'PROFESSIONAL' && requestedProId && requestedProId !== access.user.professionalId) {
      return NextResponse.json({ error: 'Não autorizado para este profissional' }, { status: 403 })
    }

    const code = rawCode?.trim().toUpperCase()
    if (access.user.role === 'CLIENT' && !code) {
      return NextResponse.json({ error: 'Não autorizado para listar cupons.' }, { status: 403 })
    }

    if (code) {
      const rate = checkRateLimit(request, RATE_LIMIT_RULES.COUPON_CHECK, access.tenant.id)
      if (!rate.allowed) {
        return rateLimitExceededResponse(rate, 'Muitas consultas de cupom. Aguarde alguns minutos.')
      }
    }

    const proId = access.user.role === 'PROFESSIONAL' ? access.user.professionalId : requestedProId
    const clientId = access.user.role === 'CLIENT' ? access.user.id : requestedClientId

    if (clientId && access.user.role !== 'CLIENT') {
      const client = await access.prisma.user.findFirst({
        where: { id: clientId, tenantId: access.tenant.id, role: 'CLIENT' },
        select: { id: true },
      })
      if (!client) {
        return NextResponse.json({ error: 'Cliente não encontrado neste estabelecimento' }, { status: 404 })
      }
    }

    if (code) {
      if (code.length > 40) {
        return NextResponse.json({ error: 'Código de cupom inválido.' }, { status: 400 })
      }
      const coupon = await access.prisma.coupon.findFirst({
        where: {
          tenantId: access.tenant.id,
          code,
          active: true,
          ...(proId ? { professionalId: proId } : {}),
          OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }],
        },
        select: {
          id: true,
          code: true,
          type: true,
          value: true,
          singleUsePerClient: true,
          maxUses: true,
          usedCount: true,
          professionalId: true,
        },
      })
      if (!coupon || (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses)) {
        return NextResponse.json(
          { error: 'Cupom inválido, expirado ou sem usos disponíveis' },
          { status: 404 },
        )
      }
      if (coupon.singleUsePerClient && clientId) {
        const previousUse = await access.prisma.appointment.findFirst({
          where: {
            clientId,
            tenantId: access.tenant.id,
            couponId: coupon.id,
            status: { not: 'CANCELLED' },
          },
          select: { id: true },
        })
        if (previousUse) {
          return NextResponse.json(
            { error: 'Este cupom é de uso único por cliente e já foi utilizado por você.' },
            { status: 400 },
          )
        }
      }

      if (access.user.role === 'CLIENT') {
        return NextResponse.json({
          id: coupon.id,
          code: coupon.code,
          type: coupon.type,
          value: coupon.value,
          singleUsePerClient: coupon.singleUsePerClient,
          professionalId: coupon.professionalId,
        })
      }

      return NextResponse.json(coupon)
    }

    const coupons = await access.prisma.coupon.findMany({
      where: {
        tenantId: access.tenant.id,
        ...(proId ? { professionalId: proId } : {}),
      },
      orderBy: { createdAt: 'desc' },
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
        createdAt: true,
      },
    })
    return NextResponse.json(coupons)
  } catch (error) {
    return handleApiError('tenant/coupons/get', error, 'Erro ao consultar cupons')
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, [
      'code',
      'type',
      'value',
      'validUntil',
      'maxUses',
      'professionalId',
      'singleUsePerClient',
    ])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { code, type, value, validUntil, maxUses, professionalId, singleUsePerClient } = parsed.data
    const codeResult = validateStringField(code, { required: true, minLength: 1, maxLength: 40 })
    if (!codeResult.ok || !codeResult.value || !/^[A-Z0-9_-]{1,40}$/i.test(codeResult.value)) {
      return NextResponse.json({ error: 'Código de cupom inválido.' }, { status: 400 })
    }

    if (type !== 'PERCENT' && type !== 'FIXED') {
      return NextResponse.json({ error: 'Tipo de cupom inválido.' }, { status: 400 })
    }

    const parsedValue = Number(value)
    const parsedMaxUses = maxUses === null || maxUses === undefined || maxUses === '' ? null : Number(maxUses)
    const parsedValidUntil = validUntil ? new Date(String(validUntil)) : null
    const useOnce = singleUsePerClient !== undefined ? Boolean(singleUsePerClient) : true

    if (
      !Number.isFinite(parsedValue) ||
      parsedValue <= 0 ||
      (type === 'PERCENT' && parsedValue > 100) ||
      !isValidId(professionalId) ||
      (parsedMaxUses !== null && (!Number.isInteger(parsedMaxUses) || parsedMaxUses < 1)) ||
      (parsedValidUntil !== null && !Number.isFinite(parsedValidUntil.getTime()))
    ) {
      return NextResponse.json({ error: 'Preencha os dados válidos do cupom' }, { status: 400 })
    }

    if (access.user.role === 'PROFESSIONAL' && access.user.professionalId !== professionalId) {
      return NextResponse.json({ error: 'Não autorizado para este profissional' }, { status: 403 })
    }

    const professional = await access.prisma.professional.findFirst({
      where: { id: professionalId, tenantId: access.tenant.id },
      select: { id: true },
    })
    if (!professional) {
      return NextResponse.json({ error: 'Profissional não encontrado neste estabelecimento' }, { status: 404 })
    }

    const coupon = await access.prisma.coupon.create({
      data: {
        code: codeResult.value.toUpperCase(),
        type,
        value: parsedValue,
        singleUsePerClient: useOnce,
        validUntil: parsedValidUntil,
        maxUses: parsedMaxUses,
        professionalId,
        tenantId: access.tenant.id,
      },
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
        createdAt: true,
      },
    })
    return NextResponse.json(coupon, { status: 201 })
  } catch (error) {
    return handleApiError('tenant/coupons/create', error, 'Erro ao criar cupom')
  }
}
