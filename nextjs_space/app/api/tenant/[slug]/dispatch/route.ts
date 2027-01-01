export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { requireProfessionalOrAdmin } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/security/rate-limit'
import { isValidId, parseStrictJsonBody } from '@/lib/security/validators'
import { buildDispatchQueue, sendViaGateway } from '@/lib/whatsapp-dispatch'

const DISPATCH_RATE_LIMIT = { id: 'whatsapp-dispatch', limit: 10, windowMs: 15 * 60 * 1000 }

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const rate = checkRateLimit(request, DISPATCH_RATE_LIMIT)
  if (!rate.allowed) return rateLimitExceededResponse(rate)

  const { slug } = await params
  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, ['appointmentIds', 'templateId'])
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

    const { appointmentIds, templateId } = parsed.data
    if (
      !Array.isArray(appointmentIds) ||
      appointmentIds.length < 1 ||
      appointmentIds.length > 100 ||
      !appointmentIds.every(isValidId) ||
      new Set(appointmentIds).size !== appointmentIds.length
    ) {
      return NextResponse.json({ error: 'Selecione entre 1 e 100 agendamentos válidos.' }, { status: 400 })
    }
    if (!isValidId(templateId)) {
      return NextResponse.json({ error: 'Selecione um modelo de mensagem válido.' }, { status: 400 })
    }

    const professionalId = access.user.role === 'PROFESSIONAL'
      ? access.user.professionalId
      : undefined
    if (access.user.role === 'PROFESSIONAL' && !professionalId) {
      return NextResponse.json({ error: 'Perfil profissional inválido.' }, { status: 403 })
    }

    const [template, appointments] = await Promise.all([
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
          tenant: { select: { name: true } },
        },
      }),
    ])

    if (!template) {
      return NextResponse.json({ error: 'Modelo não encontrado neste estabelecimento.' }, { status: 404 })
    }
    if (appointments.length !== appointmentIds.length) {
      return NextResponse.json({ error: 'Um ou mais agendamentos não foram encontrados.' }, { status: 404 })
    }

    const queue = buildDispatchQueue(appointments, template.content)
    const dispatches = []
    for (const item of queue) {
      const log = await access.prisma.messageDispatchLog.create({
        data: {
          tenantId: access.tenant.id,
          appointmentId: item.appointmentId,
          recipientName: item.recipientName,
          recipientPhone: item.recipientPhone,
          renderedContent: item.renderedContent,
          scheduledAt: item.scheduledAt,
          status: 'PENDING',
        },
        select: { id: true },
      })

      const result = await sendViaGateway(item.recipientPhone, item.renderedContent)
      if (result.status !== 'PENDING') {
        await access.prisma.messageDispatchLog.update({
          where: { id: log.id },
          data: {
            status: result.status,
            ...(result.status === 'SENT' ? { sentAt: new Date() } : {}),
          },
        })
      }
      dispatches.push({
        id: log.id,
        appointmentId: item.appointmentId,
        status: result.status,
        ...(result.status === 'PENDING' ? { manualUrl: result.manualUrl } : {}),
      })
    }

    return NextResponse.json({ dispatches }, { status: 201 })
  } catch (error) {
    return handleApiError('tenant/dispatch/create', error, 'Não foi possível enviar as mensagens.')
  }
}
