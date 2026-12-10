export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import {
  APPOINTMENT_CONFIRMATION_TEMPLATE_TYPE,
  DEFAULT_APPOINTMENT_CONFIRMATION_MESSAGE,
} from '@/lib/appointment-confirmation'
import { requireProfessionalOrAdmin } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import {
  isValidId,
  parseStrictJsonBody,
  validateStringField,
} from '@/lib/security/validators'

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, ['professionalId', 'useDefault', 'content'])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { professionalId, useDefault, content: rawContent } = parsed.data
    if (!isValidId(professionalId) || typeof useDefault !== 'boolean') {
      return NextResponse.json({ error: 'Dados da mensagem inválidos' }, { status: 400 })
    }

    const contentResult = validateStringField(rawContent, {
      required: !useDefault,
      minLength: useDefault ? 0 : 1,
      maxLength: 2000,
    })
    if (!contentResult.ok || (!useDefault && !contentResult.value)) {
      return NextResponse.json(
        { error: 'A mensagem personalizada deve ter entre 1 e 2000 caracteres' },
        { status: 400 },
      )
    }

    if (access.user.role === 'PROFESSIONAL' && access.user.professionalId !== professionalId) {
      return NextResponse.json({ error: 'Não autorizado para este profissional' }, { status: 403 })
    }

    const professional = await access.prisma.professional.findFirst({
      where: { id: professionalId, tenantId: access.tenant.id },
      select: { id: true },
    })
    if (!professional) {
      return NextResponse.json(
        { error: 'Profissional não encontrado neste estabelecimento' },
        { status: 404 },
      )
    }

    const content = useDefault
      ? DEFAULT_APPOINTMENT_CONFIRMATION_MESSAGE
      : (contentResult.value ?? DEFAULT_APPOINTMENT_CONFIRMATION_MESSAGE)

    const existing = await access.prisma.messageTemplate.findFirst({
      where: {
        professionalId,
        tenantId: access.tenant.id,
        type: APPOINTMENT_CONFIRMATION_TEMPLATE_TYPE,
      },
      select: { id: true },
    })

    const template = existing
      ? await (async () => {
          await access.prisma.messageTemplate.updateMany({
            where: { id: existing.id, tenantId: access.tenant.id },
            data: { content },
          })
          return { content }
        })()
      : await access.prisma.messageTemplate.create({
          data: {
            professionalId,
            tenantId: access.tenant.id,
            type: APPOINTMENT_CONFIRMATION_TEMPLATE_TYPE,
            content,
          },
          select: { content: true },
        })

    return NextResponse.json({ content: template.content, useDefault })
  } catch (error) {
    return handleApiError(
      'tenant/message-templates/confirmation',
      error,
      'Não foi possível salvar a mensagem',
    )
  }
}
