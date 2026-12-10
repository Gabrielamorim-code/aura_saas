export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { requireProfessionalOrAdmin } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import {
  isValidId,
  parseStrictJsonBody,
  validateStringField,
} from '@/lib/security/validators'

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response

  try {
    const requestedProId = new URL(request.url).searchParams.get('professionalId')
    if (requestedProId && !isValidId(requestedProId)) {
      return NextResponse.json({ error: 'Identificador de profissional inválido.' }, { status: 400 })
    }
    if (access.user.role === 'PROFESSIONAL' && requestedProId && requestedProId !== access.user.professionalId) {
      return NextResponse.json({ error: 'Não autorizado para este profissional' }, { status: 403 })
    }

    const proId = access.user.role === 'PROFESSIONAL' ? access.user.professionalId : requestedProId
    const blocks = await access.prisma.scheduleBlock.findMany({
      where: {
        tenantId: access.tenant.id,
        ...(proId ? { professionalId: proId } : {}),
      },
      orderBy: { startDate: 'desc' },
      select: {
        id: true,
        professionalId: true,
        tenantId: true,
        startDate: true,
        endDate: true,
        reason: true,
        createdAt: true,
        professional: { select: { user: { select: { name: true } } } },
      },
    })
    return NextResponse.json(blocks)
  } catch (error) {
    return handleApiError('tenant/blocks/get', error, 'Erro ao listar bloqueios')
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, ['professionalId', 'startDate', 'endDate', 'reason'])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { professionalId, startDate, endDate, reason } = parsed.data
    if (!isValidId(professionalId) || typeof startDate !== 'string' || typeof endDate !== 'string') {
      return NextResponse.json(
        { error: 'Profissional, data/hora inicial e final são obrigatórios' },
        { status: 400 },
      )
    }

    const startsAt = new Date(startDate)
    const endsAt = new Date(endDate)
    if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || endsAt <= startsAt) {
      return NextResponse.json(
        { error: 'A data/hora de término deve ser posterior à data/hora de início.' },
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
      return NextResponse.json({ error: 'Profissional não encontrado neste estabelecimento' }, { status: 404 })
    }

    const reasonResult = validateStringField(reason, { required: false, maxLength: 300 })
    if (!reasonResult.ok) {
      return NextResponse.json({ error: 'Motivo inválido (máximo 300 caracteres).' }, { status: 400 })
    }

    const block = await access.prisma.scheduleBlock.create({
      data: {
        professionalId,
        tenantId: access.tenant.id,
        startDate: startsAt,
        endDate: endsAt,
        reason: reasonResult.value || 'Bloqueio de agenda / Intervalo',
      },
      select: {
        id: true,
        professionalId: true,
        tenantId: true,
        startDate: true,
        endDate: true,
        reason: true,
        createdAt: true,
      },
    })
    return NextResponse.json(block, { status: 201 })
  } catch (error) {
    return handleApiError('tenant/blocks/create', error, 'Erro ao criar bloqueio')
  }
}
