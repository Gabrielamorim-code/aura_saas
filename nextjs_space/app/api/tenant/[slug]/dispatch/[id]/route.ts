export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { requireProfessionalOrAdmin } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import { isDemoSlug } from '@/lib/db'
import { isValidId, parseStrictJsonBody } from '@/lib/security/validators'
import { sendViaGateway } from '@/lib/whatsapp-dispatch'

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ slug: string; id: string }> },
) {
  const { slug, id } = await params
  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response
  if (!isValidId(id)) {
    return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 })
  }

  try {
    const parsed = await parseStrictJsonBody(request, ['action'])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }
    const action = parsed.data.action
    if (action !== 'mark_sent' && action !== 'mark_failed' && action !== 'send_now') {
      return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 })
    }

    const professionalId =
      access.user.role === 'PROFESSIONAL' ? access.user.professionalId : null
    if (access.user.role === 'PROFESSIONAL' && !professionalId) {
      return NextResponse.json({ error: 'Perfil profissional inválido.' }, { status: 403 })
    }

    const log = await access.prisma.messageDispatchLog.findFirst({
      where: {
        id,
        tenantId: access.tenant.id,
        ...(professionalId
          ? { appointment: { is: { professionalId } } }
          : {}),
      },
      select: {
        id: true,
        recipientPhone: true,
        renderedContent: true,
      },
    })
    if (!log) {
      return NextResponse.json({ error: 'Registro não encontrado.' }, { status: 404 })
    }

    if (action === 'mark_sent') {
      const updated = await access.prisma.messageDispatchLog.update({
        where: { id: log.id },
        data: { status: 'SENT', sentAt: new Date(), errorMessage: null },
        select: {
          id: true,
          status: true,
          sentAt: true,
          errorMessage: true,
        },
      })
      return NextResponse.json(updated)
    }

    if (action === 'mark_failed') {
      const updated = await access.prisma.messageDispatchLog.update({
        where: { id: log.id },
        data: { status: 'FAILED' },
        select: {
          id: true,
          status: true,
          sentAt: true,
          errorMessage: true,
        },
      })
      return NextResponse.json(updated)
    }

    const tenant = await access.prisma.tenant.findFirst({
      where: { id: access.tenant.id, slug },
      select: {
        whatsappProvider: true,
        whatsappGatewayUrl: true,
        whatsappGatewayToken: true,
        whatsappInstanceName: true,
      },
    })
    if (!tenant) {
      return NextResponse.json({ error: 'Salão não encontrado.' }, { status: 404 })
    }
    if (isDemoSlug(slug) || tenant.whatsappProvider === 'MANUAL') {
      return NextResponse.json(
        { error: 'Envio externo indisponível em modo manual ou demonstração.' },
        { status: 400 },
      )
    }

    const provider = tenant.whatsappProvider
    if (provider !== 'EVOLUTION' && provider !== 'ZAPI') {
      return NextResponse.json({ error: 'Modo de envio externo inválido.' }, { status: 400 })
    }

    const result = await sendViaGateway(log.recipientPhone, log.renderedContent, {
      provider,
      gatewayUrl: tenant.whatsappGatewayUrl,
      gatewayToken: tenant.whatsappGatewayToken,
      instanceName: tenant.whatsappInstanceName,
    })

    if (result.sent) {
      const updated = await access.prisma.messageDispatchLog.update({
        where: { id: log.id },
        data: { status: 'SENT', sentAt: new Date(), errorMessage: null },
        select: {
          id: true,
          status: true,
          sentAt: true,
          errorMessage: true,
          recipientPhone: true,
          renderedContent: true,
        },
      })
      return NextResponse.json(updated)
    }

    const updated = await access.prisma.messageDispatchLog.update({
      where: { id: log.id },
      data: {
        status: 'FAILED',
        errorMessage:
          result.mode === 'failed'
            ? result.error
            : 'Envio manual necessário.',
      },
      select: {
        id: true,
        status: true,
        sentAt: true,
        errorMessage: true,
      },
    })
    return NextResponse.json(updated)
  } catch (error) {
    return handleApiError('tenant/dispatch/action', error, 'Não foi possível atualizar o disparo.')
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ slug: string; id: string }> },
) {
  const { slug, id } = await params
  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response
  if (!isValidId(id)) {
    return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 })
  }

  try {
    const professionalId =
      access.user.role === 'PROFESSIONAL' ? access.user.professionalId : null
    if (access.user.role === 'PROFESSIONAL' && !professionalId) {
      return NextResponse.json({ error: 'Perfil profissional inválido.' }, { status: 403 })
    }

    const log = await access.prisma.messageDispatchLog.findFirst({
      where: {
        id,
        tenantId: access.tenant.id,
        status: 'PENDING',
        ...(professionalId
          ? { appointment: { is: { professionalId } } }
          : {}),
      },
      select: { id: true },
    })
    if (!log) {
      return NextResponse.json(
        { error: 'Registro pendente não encontrado neste estabelecimento.' },
        { status: 404 },
      )
    }

    await access.prisma.messageDispatchLog.delete({
      where: { id: log.id },
    })
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleApiError('tenant/dispatch/delete', error, 'Não foi possível remover o disparo.')
  }
}
