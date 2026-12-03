export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getDbForSlug } from '@/lib/db'
import { resolveProfessionalMessageAccess } from '@/lib/professional-message-access'

const messageInclude = {
  professional: { select: { id: true, user: { select: { name: true } } } },
}

async function findOwnedMessage(
  slug: string,
  id: string,
  tenantId: string,
  professionalId: string | null,
) {
  const prisma = getDbForSlug(slug)
  return prisma.professionalMessageTemplate.findFirst({
    where: {
      id,
      tenantId,
      ...(professionalId ? { professionalId } : {}),
    },
  })
}

async function updateMessage(
  request: Request,
  context: { params: Promise<{ slug: string; id: string }> },
  partial: boolean,
) {
  const { slug, id } = await context.params
  const prisma = getDbForSlug(slug)
  const access = await resolveProfessionalMessageAccess(slug)
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status })
  }

  const existing = await findOwnedMessage(slug, id, access.tenantId, access.professionalId)
  if (!existing) {
    return NextResponse.json({ error: 'Mensagem não encontrada neste salão.' }, { status: 404 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'O corpo da solicitação não contém JSON válido.' }, { status: 400 })
  }
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Informe os dados da mensagem.' }, { status: 400 })
  }
  const data = body as { name?: unknown; content?: unknown; professionalId?: unknown }
  if (!partial && (typeof data.name !== 'string' || typeof data.content !== 'string')) {
    return NextResponse.json({ error: 'Nome e conteúdo são obrigatórios para substituir a mensagem.' }, { status: 400 })
  }

  const updateData: { name?: string; content?: string; professionalId?: string } = {}
  if (data.name !== undefined) {
    if (typeof data.name !== 'string' || !data.name.trim() || data.name.trim().length > 100) {
      return NextResponse.json({ error: 'O nome é obrigatório e deve ter até 100 caracteres.' }, { status: 400 })
    }
    updateData.name = data.name.trim()
  }
  if (data.content !== undefined) {
    if (typeof data.content !== 'string' || !data.content.trim() || data.content.trim().length > 5000) {
      return NextResponse.json({ error: 'O conteúdo é obrigatório e deve ter até 5000 caracteres.' }, { status: 400 })
    }
    updateData.content = data.content.trim()
  }

  if (access.professionalId) {
    if (data.professionalId !== undefined && data.professionalId !== access.professionalId) {
      return NextResponse.json({ error: 'Você só pode vincular mensagens ao seu próprio perfil.' }, { status: 403 })
    }
  } else if (data.professionalId !== undefined) {
    if (typeof data.professionalId !== 'string' || !data.professionalId) {
      return NextResponse.json({ error: 'Selecione um profissional válido.' }, { status: 400 })
    }
    const professional = await prisma.professional.findFirst({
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

  const updated = await prisma.professionalMessageTemplate.update({
    where: { id: existing.id },
    data: updateData,
    include: messageInclude,
  })
  return NextResponse.json(updated)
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
  const prisma = getDbForSlug(slug)
  const access = await resolveProfessionalMessageAccess(slug)
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status })
  }

  const message = await findOwnedMessage(slug, id, access.tenantId, access.professionalId)
  if (!message) {
    return NextResponse.json({ error: 'Mensagem não encontrada neste salão.' }, { status: 404 })
  }
  await prisma.professionalMessageTemplate.delete({ where: { id: message.id } })
  return NextResponse.json({ success: true })
}
