export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { resolveProfessionalMessageAccess } from '@/lib/professional-message-access'
import { handleApiError } from '@/lib/security/error-handler'
import {
  isValidId,
  parseStrictJsonBody,
  validateStringField,
} from '@/lib/security/validators'

const messageSelect = {
  id: true,
  name: true,
  content: true,
  professionalId: true,
  tenantId: true,
  createdAt: true,
  updatedAt: true,
  professional: { select: { id: true, user: { select: { name: true } } } },
} as const

async function updateMessage(
  request: Request,
  context: { params: Promise<{ slug: string; id: string }> },
  partial: boolean,
) {
  const { slug, id } = await context.params
  if (!isValidId(id)) {
    return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 })
  }

  const access = await resolveProfessionalMessageAccess(slug)
  if (!access.ok) return access.response

  try {
    const scopeWhere = {
      id,
      tenantId: access.tenantId,
      ...(access.professionalId ? { professionalId: access.professionalId } : {}),
    }

    const existing = await access.prisma.professionalMessageTemplate.findFirst({
      where: scopeWhere,
      select: { id: true },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Mensagem não encontrada neste salão.' }, { status: 404 })
    }

    const parsed = await parseStrictJsonBody(request, ['name', 'content', 'professionalId'])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const data = parsed.data
    if (!partial && (typeof data.name !== 'string' || typeof data.content !== 'string')) {
      return NextResponse.json(
        { error: 'Nome e conteúdo são obrigatórios para substituir a mensagem.' },
        { status: 400 },
      )
    }

    const updateData: { name?: string; content?: string; professionalId?: string } = {}
    if (data.name !== undefined) {
      const nameResult = validateStringField(data.name, { required: true, minLength: 1, maxLength: 100 })
      if (!nameResult.ok || !nameResult.value) {
        return NextResponse.json(
          { error: 'O nome é obrigatório e deve ter até 100 caracteres.' },
          { status: 400 },
        )
      }
      updateData.name = nameResult.value
    }

    if (data.content !== undefined) {
      const contentResult = validateStringField(data.content, {
        required: true,
        minLength: 1,
        maxLength: 5000,
      })
      if (!contentResult.ok || !contentResult.value) {
        return NextResponse.json(
          { error: 'O conteúdo é obrigatório e deve ter até 5000 caracteres.' },
          { status: 400 },
        )
      }
      updateData.content = contentResult.value
    }

    if (access.professionalId) {
      if (data.professionalId !== undefined && data.professionalId !== access.professionalId) {
        return NextResponse.json(
          { error: 'Você só pode vincular mensagens ao seu próprio perfil.' },
          { status: 403 },
        )
      }
    } else if (data.professionalId !== undefined) {
      if (!isValidId(data.professionalId)) {
        return NextResponse.json({ error: 'Selecione um profissional válido.' }, { status: 400 })
      }
      const professional = await access.prisma.professional.findFirst({
        where: { id: data.professionalId, tenantId: access.tenantId },
        select: { id: true },
      })
      if (!professional) {
        return NextResponse.json({ error: 'Profissional não encontrado neste salão.' }, { status: 404 })
      }
      updateData.professionalId = professional.id
    }

    if (!Object.keys(updateData).length) {
      return NextResponse.json({ error: 'Informe ao menos um campo para atualizar.' }, { status: 400 })
    }

    await access.prisma.professionalMessageTemplate.updateMany({
      where: scopeWhere,
      data: updateData,
    })

    const updated = await access.prisma.professionalMessageTemplate.findFirst({
      where: { id: existing.id, tenantId: access.tenantId },
      select: messageSelect,
    })
    return NextResponse.json(updated)
  } catch (error) {
    return handleApiError('tenant/professional-messages/update', error, 'Erro ao atualizar mensagem')
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ slug: string; id: string }> },
) {
  return updateMessage(request, context, false)
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ slug: string; id: string }> },
) {
  return updateMessage(request, context, true)
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ slug: string; id: string }> },
) {
  const { slug, id } = await params
  if (!isValidId(id)) {
    return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 })
  }

  const access = await resolveProfessionalMessageAccess(slug)
  if (!access.ok) return access.response

  try {
    const deleted = await access.prisma.professionalMessageTemplate.deleteMany({
      where: {
        id,
        tenantId: access.tenantId,
        ...(access.professionalId ? { professionalId: access.professionalId } : {}),
      },
    })
    if (!deleted.count) {
      return NextResponse.json({ error: 'Mensagem não encontrada neste salão.' }, { status: 404 })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleApiError('tenant/professional-messages/delete', error, 'Erro ao excluir mensagem')
  }
}
