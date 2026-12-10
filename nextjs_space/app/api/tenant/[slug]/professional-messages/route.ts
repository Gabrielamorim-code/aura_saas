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

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const access = await resolveProfessionalMessageAccess(slug)
  if (!access.ok) return access.response

  try {
    const requestedProfessionalId = new URL(request.url).searchParams.get('professionalId')
    if (requestedProfessionalId && !isValidId(requestedProfessionalId)) {
      return NextResponse.json({ error: 'Identificador de profissional inválido.' }, { status: 400 })
    }
    if (
      access.role === 'PROFESSIONAL' &&
      requestedProfessionalId &&
      requestedProfessionalId !== access.professionalId
    ) {
      return NextResponse.json({ error: 'Você só pode consultar suas próprias mensagens.' }, { status: 403 })
    }

    const professionalId = access.professionalId ?? requestedProfessionalId
    if (professionalId) {
      const professional = await access.prisma.professional.findFirst({
        where: { id: professionalId, tenantId: access.tenantId },
        select: { id: true },
      })
      if (!professional) {
        return NextResponse.json({ error: 'Profissional não encontrado neste salão.' }, { status: 404 })
      }
    }

    const messages = await access.prisma.professionalMessageTemplate.findMany({
      where: {
        tenantId: access.tenantId,
        ...(professionalId ? { professionalId } : {}),
      },
      select: messageSelect,
      orderBy: { updatedAt: 'desc' },
    })
    return NextResponse.json(messages)
  } catch (error) {
    return handleApiError('tenant/professional-messages/get', error, 'Erro ao listar mensagens')
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const access = await resolveProfessionalMessageAccess(slug)
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, ['name', 'content', 'professionalId'])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const nameResult = validateStringField(parsed.data.name, { required: true, minLength: 1, maxLength: 100 })
    if (!nameResult.ok || !nameResult.value) {
      return NextResponse.json(
        { error: 'O nome da mensagem é obrigatório e deve ter até 100 caracteres.' },
        { status: 400 },
      )
    }

    const contentResult = validateStringField(parsed.data.content, {
      required: true,
      minLength: 1,
      maxLength: 5000,
    })
    if (!contentResult.ok || !contentResult.value) {
      return NextResponse.json(
        { error: 'A mensagem é obrigatória e deve ter até 5000 caracteres.' },
        { status: 400 },
      )
    }

    const rawProId = parsed.data.professionalId
    if (
      access.professionalId &&
      rawProId !== undefined &&
      rawProId !== null &&
      rawProId !== access.professionalId
    ) {
      return NextResponse.json(
        { error: 'Você só pode vincular mensagens ao seu próprio perfil.' },
        { status: 403 },
      )
    }

    const targetProfessionalId = access.professionalId ?? (isValidId(rawProId) ? rawProId : '')
    if (!targetProfessionalId) {
      return NextResponse.json({ error: 'Selecione o profissional responsável pela mensagem.' }, { status: 400 })
    }

    const professional = await access.prisma.professional.findFirst({
      where: { id: targetProfessionalId, tenantId: access.tenantId },
      select: { id: true },
    })
    if (!professional) {
      return NextResponse.json({ error: 'Profissional não encontrado neste salão.' }, { status: 404 })
    }

    const message = await access.prisma.professionalMessageTemplate.create({
      data: {
        name: nameResult.value,
        content: contentResult.value,
        tenantId: access.tenantId,
        professionalId: professional.id,
      },
      select: messageSelect,
    })
    return NextResponse.json(message, { status: 201 })
  } catch (error) {
    return handleApiError('tenant/professional-messages/create', error, 'Erro ao cadastrar mensagem')
  }
}
