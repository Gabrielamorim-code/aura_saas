export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getDbForSlug } from '@/lib/db'
import { resolveProfessionalMessageAccess } from '@/lib/professional-message-access'

const messageInclude = {
  professional: { select: { id: true, user: { select: { name: true } } } },
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const prisma = getDbForSlug(slug)
  const access = await resolveProfessionalMessageAccess(slug)
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status })
  }

  const requestedProfessionalId = new URL(request.url).searchParams.get('professionalId')
  if (
    access.role === 'PROFESSIONAL' &&
    requestedProfessionalId &&
    requestedProfessionalId !== access.professionalId
  ) {
    return NextResponse.json({ error: 'Você só pode consultar suas próprias mensagens.' }, { status: 403 })
  }

  const professionalId = access.professionalId ?? requestedProfessionalId
  if (professionalId) {
    const professional = await prisma.professional.findFirst({
      where: { id: professionalId, tenantId: access.tenantId },
      select: { id: true },
    })
    if (!professional) {
      return NextResponse.json({ error: 'Profissional não encontrado neste salão.' }, { status: 404 })
    }
  }

  const messages = await prisma.professionalMessageTemplate.findMany({
    where: {
      tenantId: access.tenantId,
      ...(professionalId ? { professionalId } : {}),
    },
    include: messageInclude,
    orderBy: { updatedAt: 'desc' },
  })
  return NextResponse.json(messages)
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const prisma = getDbForSlug(slug)
  const access = await resolveProfessionalMessageAccess(slug)
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status })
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
  const name = typeof data.name === 'string' ? data.name.trim() : ''
  const content = typeof data.content === 'string' ? data.content.trim() : ''
  const targetProfessionalId =
    access.professionalId ??
    (typeof data.professionalId === 'string' ? data.professionalId : '')

  if (!name || name.length > 100) {
    return NextResponse.json({ error: 'O nome da mensagem é obrigatório e deve ter até 100 caracteres.' }, { status: 400 })
  }
  if (!content || content.length > 5000) {
    return NextResponse.json({ error: 'A mensagem é obrigatória e deve ter até 5000 caracteres.' }, { status: 400 })
  }
  if (!targetProfessionalId) {
    return NextResponse.json({ error: 'Selecione o profissional responsável pela mensagem.' }, { status: 400 })
  }

  const professional = await prisma.professional.findFirst({
    where: { id: targetProfessionalId, tenantId: access.tenantId },
    select: { id: true },
  })
  if (!professional) {
    return NextResponse.json({ error: 'Profissional não encontrado neste salão.' }, { status: 404 })
  }

  const message = await prisma.professionalMessageTemplate.create({
    data: {
      name,
      content,
      tenantId: access.tenantId,
      professionalId: professional.id,
    },
    include: messageInclude,
  })
  return NextResponse.json(message, { status: 201 })
}
