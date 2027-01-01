export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { requireAdminAccess } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import {
  isValidBrandColor,
  parseStrictJsonBody,
  validateSafeLogoDataUrl,
  validateSlotsPerPeriodConfig,
  validateStringField,
} from '@/lib/security/validators'

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const access = await requireAdminAccess(slug)
  if (!access.ok) return access.response

  try {
    const tenant = await access.prisma.tenant.findFirst({
      where: { id: access.tenant.id, slug },
      select: {
        name: true,
        phone: true,
        address: true,
        inactivityDays: true,
        limitSlotsPerPeriod: true,
        maxSlotsPerPeriod: true,
        logo: true,
        themeMode: true,
        brandPrimary: true,
        brandSecondary: true,
        brandBackground: true,
      },
    })
    if (!tenant) {
      return NextResponse.json({ error: 'Estabelecimento não encontrado.' }, { status: 404 })
    }
    return NextResponse.json(tenant)
  } catch (error) {
    return handleApiError(
      'tenant/settings/get',
      error,
      'Não foi possível carregar as configurações do salão.',
    )
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const access = await requireAdminAccess(slug)
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, [
      'name',
      'phone',
      'address',
      'inactivityDays',
      'limitSlotsPerPeriod',
      'maxSlotsPerPeriod',
      'logo',
      'themeMode',
      'brandPrimary',
      'brandSecondary',
      'brandBackground',
    ])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const data = parsed.data
    const nameResult = validateStringField(data.name, { required: true, minLength: 2, maxLength: 120 })
    if (!nameResult.ok || !nameResult.value) {
      return NextResponse.json({ error: 'Informe o nome do salão.' }, { status: 400 })
    }

    const themeModes = ['LIGHT', 'DARK', 'LOGO'] as const
    if (typeof data.themeMode !== 'string' || !themeModes.includes(data.themeMode as (typeof themeModes)[number])) {
      return NextResponse.json({ error: 'Selecione um modo de tema válido.' }, { status: 400 })
    }

    if (
      typeof data.inactivityDays !== 'number' ||
      !Number.isInteger(data.inactivityDays) ||
      data.inactivityDays < 1 ||
      data.inactivityDays > 3650
    ) {
      return NextResponse.json(
        { error: 'Os dias de inatividade devem ser um número inteiro positivo.' },
        { status: 400 },
      )
    }

    const slotsConfig = validateSlotsPerPeriodConfig(
      data.limitSlotsPerPeriod,
      data.maxSlotsPerPeriod,
    )
    if (!slotsConfig.ok) {
      return NextResponse.json({ error: slotsConfig.error }, { status: 400 })
    }

    for (const [field, value] of [
      ['brandPrimary', data.brandPrimary],
      ['brandSecondary', data.brandSecondary],
    ] as const) {
      if (value !== null && value !== undefined && !isValidBrandColor(value)) {
        return NextResponse.json(
          { error: `A cor ${field === 'brandPrimary' ? 'primária' : 'secundária'} é inválida.` },
          { status: 400 },
        )
      }
    }

    if (data.brandBackground !== 'LIGHT' && data.brandBackground !== 'DARK') {
      return NextResponse.json(
        { error: 'Selecione um fundo claro ou escuro para o tema da logo.' },
        { status: 400 },
      )
    }

    let validatedLogo: string | null | undefined = undefined
    if (data.logo === null) {
      validatedLogo = null
    } else if (data.logo !== undefined) {
      const logoResult = validateSafeLogoDataUrl(data.logo)
      if (!logoResult.ok) {
        return NextResponse.json({ error: logoResult.error }, { status: 400 })
      }
      validatedLogo = logoResult.value
    }

    const phoneResult = validateStringField(data.phone, { required: false, maxLength: 30 })
    const addressResult = validateStringField(data.address, { required: false, maxLength: 250 })
    if (!phoneResult.ok || !addressResult.ok) {
      return NextResponse.json(
        { error: 'Telefone e endereço devem ser textos válidos.' },
        { status: 400 },
      )
    }

    await access.prisma.tenant.updateMany({
      where: { id: access.tenant.id, slug },
      data: {
        name: nameResult.value,
        phone: phoneResult.value,
        address: addressResult.value,
        inactivityDays: data.inactivityDays,
        ...(slotsConfig.limitSlotsPerPeriod !== undefined
          ? { limitSlotsPerPeriod: slotsConfig.limitSlotsPerPeriod }
          : {}),
        ...(slotsConfig.maxSlotsPerPeriod !== undefined
          ? { maxSlotsPerPeriod: slotsConfig.maxSlotsPerPeriod }
          : {}),
        themeMode: data.themeMode,
        brandPrimary: typeof data.brandPrimary === 'string' ? data.brandPrimary : null,
        brandSecondary: typeof data.brandSecondary === 'string' ? data.brandSecondary : null,
        brandBackground: data.brandBackground,
        ...(validatedLogo !== undefined ? { logo: validatedLogo } : {}),
      },
    })
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleApiError(
      'tenant/settings/update',
      error,
      'Não foi possível salvar as configurações do salão.',
    )
  }
}
