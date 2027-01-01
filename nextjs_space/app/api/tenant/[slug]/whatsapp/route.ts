export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { requireAdminAccess } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import {
  isSafeGatewayUrl,
  isValidWhatsAppProvider,
  normalizeWhatsAppPhone,
  parseStrictJsonBody,
  validateStringField,
} from '@/lib/security/validators'
import { isDemoSlug } from '@/lib/db'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const access = await requireAdminAccess(slug)
  if (!access.ok) return access.response

  try {
    const tenant = await access.prisma.tenant.findFirst({
      where: { id: access.tenant.id, slug },
      select: {
        whatsappSenderNumber: true,
        whatsappProvider: true,
        whatsappInstanceName: true,
        whatsappGatewayUrl: true,
        whatsappGatewayToken: true,
      },
    })
    if (!tenant) {
      return NextResponse.json({ error: 'Salão não encontrado.' }, { status: 404 })
    }
    return NextResponse.json({
      senderNumber: tenant.whatsappSenderNumber,
      provider: tenant.whatsappProvider,
      instanceName: tenant.whatsappInstanceName,
      gatewayUrl: tenant.whatsappGatewayUrl,
      hasGatewayToken: Boolean(tenant.whatsappGatewayToken),
      isDemoMode: isDemoSlug(slug),
    })
  } catch (error) {
    return handleApiError('tenant/whatsapp/get', error, 'Não foi possível carregar o WhatsApp.')
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const access = await requireAdminAccess(slug)
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, [
      'senderNumber',
      'provider',
      'instanceName',
      'gatewayUrl',
      'gatewayToken',
      'clearGatewayToken',
    ])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const data = parsed.data
    if (!isValidWhatsAppProvider(data.provider)) {
      return NextResponse.json({ error: 'Modo de envio do WhatsApp inválido.' }, { status: 400 })
    }
    if (isDemoSlug(slug) && data.provider !== 'MANUAL') {
      return NextResponse.json(
        { error: 'Envio externo fica desativado em ambientes de demonstração.' },
        { status: 400 },
      )
    }

    let senderNumber: string | null = null
    if (typeof data.senderNumber !== 'string') {
      return NextResponse.json({ error: 'O número de envio é obrigatório.' }, { status: 400 })
    }
    if (data.senderNumber.trim()) {
      const normalized = normalizeWhatsAppPhone(data.senderNumber)
      if (!normalized) {
        return NextResponse.json(
          { error: 'Informe o número no formato 5511999999999.' },
          { status: 400 },
        )
      }
      senderNumber = normalized
    }

    const current = await access.prisma.tenant.findFirst({
      where: { id: access.tenant.id, slug },
      select: {
        whatsappInstanceName: true,
        whatsappGatewayUrl: true,
      },
    })
    if (!current) {
      return NextResponse.json({ error: 'Salão não encontrado.' }, { status: 404 })
    }

    const instanceResult = validateStringField(data.instanceName, {
      required: false,
      maxLength: 100,
    })
    if (!instanceResult.ok) {
      return NextResponse.json({ error: 'Nome da instância inválido.' }, { status: 400 })
    }

    let gatewayUrl: string | null = current.whatsappGatewayUrl
    if (typeof data.gatewayUrl === 'string' && data.gatewayUrl.trim()) {
      if (!isSafeGatewayUrl(data.gatewayUrl)) {
        return NextResponse.json(
          { error: 'URL do gateway inválida ou não permitida.' },
          { status: 400 },
        )
      }
      gatewayUrl = data.gatewayUrl.trim()
    } else if (typeof data.gatewayUrl === 'string' && data.gatewayUrl.trim() === '') {
      gatewayUrl = null
    }

    if (data.clearGatewayToken !== undefined && typeof data.clearGatewayToken !== 'boolean') {
      return NextResponse.json({ error: 'clearGatewayToken deve ser booleano.' }, { status: 400 })
    }

    let gatewayTokenUpdate: { whatsappGatewayToken: string | null } | null = null
    if (data.clearGatewayToken === true) {
      gatewayTokenUpdate = { whatsappGatewayToken: null }
    } else if (typeof data.gatewayToken === 'string' && data.gatewayToken.trim()) {
      const token = data.gatewayToken.trim()
      if (token.length > 512) {
        return NextResponse.json({ error: 'Token da API excede o tamanho permitido.' }, { status: 400 })
      }
      gatewayTokenUpdate = { whatsappGatewayToken: token }
    }

    await access.prisma.tenant.updateMany({
      where: { id: access.tenant.id, slug },
      data: {
        whatsappSenderNumber: senderNumber,
        whatsappProvider: isDemoSlug(slug) ? 'MANUAL' : data.provider,
        ...(data.instanceName === undefined
          ? {}
          : { whatsappInstanceName: instanceResult.value }),
        whatsappGatewayUrl: gatewayUrl,
        ...gatewayTokenUpdate,
      },
    })

    const tenant = await access.prisma.tenant.findFirst({
      where: { id: access.tenant.id, slug },
      select: {
        whatsappSenderNumber: true,
        whatsappProvider: true,
        whatsappInstanceName: true,
        whatsappGatewayUrl: true,
        whatsappGatewayToken: true,
      },
    })
    if (!tenant) {
      return NextResponse.json({ error: 'Salão não encontrado.' }, { status: 404 })
    }

    return NextResponse.json({
      senderNumber: tenant.whatsappSenderNumber,
      provider: tenant.whatsappProvider,
      instanceName: tenant.whatsappInstanceName,
      gatewayUrl: tenant.whatsappGatewayUrl,
      hasGatewayToken: Boolean(tenant.whatsappGatewayToken),
      isDemoMode: isDemoSlug(slug),
    })
  } catch (error) {
    return handleApiError('tenant/whatsapp/update', error, 'Não foi possível salvar o WhatsApp.')
  }
}
