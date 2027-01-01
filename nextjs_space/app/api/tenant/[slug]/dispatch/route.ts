export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { requireProfessionalOrAdmin } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/security/rate-limit'
import {
  isValidId,
  normalizeWhatsAppPhone,
  parseStrictJsonBody,
} from '@/lib/security/validators'
import { buildDispatchQueue, buildWhatsAppLink } from '@/lib/whatsapp-dispatch'

const DISPATCH_RATE_LIMIT = { id: 'whatsapp-dispatch', limit: 10, windowMs: 15 * 60 * 1000 }

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const rate = checkRateLimit(request, DISPATCH_RATE_LIMIT)
  if (!rate.allowed) return rateLimitExceededResponse(rate)

  const { slug } = await params
  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response

  try {
    const professionalId =
      access.user.role === 'PROFESSIONAL' ? access.user.professionalId : null
    if (access.user.role === 'PROFESSIONAL' && !professionalId) {
      return NextResponse.json({ error: 'Perfil profissional inválido.' }, { status: 403 })
    }

    const logs = await access.prisma.messageDispatchLog.findMany({
      where: {
        tenantId: access.tenant.id,
        ...(professionalId
          ? { appointment: { professionalId } }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        appointmentId: true,
        senderNumber: true,
        recipientName: true,
        recipientPhone: true,
        renderedContent: true,
        status: true,
        errorMessage: true,
        scheduledAt: true,
        sentAt: true,
        createdAt: true,
      },
    })

    return NextResponse.json({
      dispatches: logs.map((log) => ({
        ...log,
        whatsappLink: buildWhatsAppLink(log.recipientPhone, log.renderedContent),
      })),
    })
  } catch (error) {
    return handleApiError('tenant/dispatch/get', error, 'Não foi possível carregar a fila.')
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const rate = checkRateLimit(request, DISPATCH_RATE_LIMIT)
  if (!rate.allowed) return rateLimitExceededResponse(rate)

  const { slug } = await params
  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, ['appointmentIds', 'templateId'])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { appointmentIds, templateId } = parsed.data
    if (
      !Array.isArray(appointmentIds) ||
      appointmentIds.length < 1 ||
      appointmentIds.length > 100 ||
      !appointmentIds.every(isValidId) ||
      new Set(appointmentIds).size !== appointmentIds.length
    ) {
      return NextResponse.json(
        { error: 'Selecione entre 1 e 100 agendamentos válidos.' },
        { status: 400 },
      )
    }
    if (!isValidId(templateId)) {
      return NextResponse.json({ error: 'Selecione um modelo válido.' }, { status: 400 })
    }

    const professionalId =
      access.user.role === 'PROFESSIONAL' ? access.user.professionalId : null
    if (access.user.role === 'PROFESSIONAL' && !professionalId) {
      return NextResponse.json({ error: 'Perfil profissional inválido.' }, { status: 403 })
    }

    const [tenant, template, appointments] = await Promise.all([
      access.prisma.tenant.findFirst({
        where: { id: access.tenant.id, slug },
        select: { whatsappSenderNumber: true },
      }),
      access.prisma.professionalMessageTemplate.findFirst({
        where: {
          id: templateId,
          tenantId: access.tenant.id,
          ...(professionalId ? { professionalId } : {}),
        },
        select: { content: true },
      }),
      access.prisma.appointment.findMany({
        where: {
          id: { in: appointmentIds },
          tenantId: access.tenant.id,
          ...(professionalId ? { professionalId } : {}),
        },
        select: {
          id: true,
          date: true,
          startTime: true,
          client: { select: { name: true, phone: true } },
          professional: { select: { user: { select: { name: true } } } },
          service: { select: { name: true } },
        },
      }),
    ])

    if (!tenant) {
      return NextResponse.json({ error: 'Salão não encontrado.' }, { status: 404 })
    }
    if (!template) {
      return NextResponse.json({ error: 'Modelo não encontrado neste estabelecimento.' }, { status: 404 })
    }
    if (appointments.length !== appointmentIds.length) {
      return NextResponse.json(
        { error: 'Um ou mais agendamentos não pertencem ao seu escopo.' },
        { status: 403 },
      )
    }

    const validItems: Array<{
      appointmentId: string
      recipientName: string
      recipientPhone: string
      renderedContent: string
    }> = []
    let skippedWithoutPhone = 0

    for (const appointment of appointments) {
      const recipientPhone = normalizeWhatsAppPhone(appointment.client.phone)
      if (!recipientPhone) {
        skippedWithoutPhone += 1
        continue
      }
      const date = appointment.date.toLocaleDateString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
      })
      const renderedContent = template.content
        .replaceAll('{cliente}', appointment.client.name)
        .replaceAll('{profissional}', appointment.professional.user.name)
        .replaceAll('{servico}', appointment.service.name)
        .replaceAll('{data}', date)
        .replaceAll('{horario}', appointment.startTime)

      validItems.push({
        appointmentId: appointment.id,
        recipientName: appointment.client.name,
        recipientPhone,
        renderedContent,
      })
    }

    const queue = buildDispatchQueue(validItems)
    const dispatches = []
    const senderNumber = normalizeWhatsAppPhone(tenant.whatsappSenderNumber)
    for (const item of queue) {
      const log = await access.prisma.messageDispatchLog.create({
        data: {
          tenantId: access.tenant.id,
          appointmentId: item.appointmentId,
          senderNumber,
          recipientName: item.recipientName,
          recipientPhone: item.recipientPhone,
          renderedContent: item.renderedContent,
          status: 'PENDING',
          scheduledAt: item.scheduledAt,
        },
        select: {
          id: true,
          appointmentId: true,
          senderNumber: true,
          recipientName: true,
          recipientPhone: true,
          renderedContent: true,
          status: true,
          errorMessage: true,
          scheduledAt: true,
          sentAt: true,
          createdAt: true,
        },
      })
      dispatches.push({
        ...log,
        whatsappLink: buildWhatsAppLink(log.recipientPhone, log.renderedContent),
      })
    }

    return NextResponse.json(
      { dispatches, skippedWithoutPhone, queued: dispatches.length },
      { status: 201 },
    )
  } catch (error) {
    return handleApiError(
      'tenant/dispatch/create',
      error,
      'Não foi possível gerar a fila de disparos.',
    )
  }
}
