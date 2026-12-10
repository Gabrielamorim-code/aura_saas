export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { requireProfessionalOrAdmin } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import {
  isValidId,
  parseStrictJsonBody,
  validateStringField,
} from '@/lib/security/validators'

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ slug: string; id: string }> },
) {
  const { slug, id } = await params
  if (!isValidId(id)) {
    return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 })
  }

  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, [
      'name',
      'description',
      'duration',
      'price',
      'professionalId',
      'active',
    ])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const scopeWhere = {
      id,
      tenantId: access.tenant.id,
      ...(access.user.role === 'PROFESSIONAL'
        ? { professionalId: access.user.professionalId ?? '' }
        : {}),
    }

    const existing = await access.prisma.service.findFirst({
      where: scopeWhere,
      select: { id: true, tenantId: true, professionalId: true },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Serviço não encontrado' }, { status: 404 })
    }

    const { name, description, duration, price, professionalId, active } = parsed.data
    const updateData: {
      name?: string
      description?: string | null
      duration?: number
      price?: number
      professionalId?: string
      active?: boolean
    } = {}

    if (name !== undefined) {
      const nameResult = validateStringField(name, { required: true, minLength: 2, maxLength: 120 })
      if (!nameResult.ok || !nameResult.value) {
        return NextResponse.json({ error: 'Nome do serviço inválido.' }, { status: 400 })
      }
      updateData.name = nameResult.value
    }

    if (description !== undefined) {
      const descResult = validateStringField(description, { required: false, maxLength: 500 })
      if (!descResult.ok) {
        return NextResponse.json({ error: 'Descrição inválida.' }, { status: 400 })
      }
      updateData.description = descResult.value
    }

    if (duration !== undefined) {
      const parsedDuration = Number(duration)
      if (!Number.isInteger(parsedDuration) || parsedDuration < 5 || parsedDuration > 480) {
        return NextResponse.json({ error: 'Duração inválida' }, { status: 400 })
      }
      updateData.duration = parsedDuration
    }

    if (price !== undefined) {
      const parsedPrice = Number(price)
      if (!Number.isFinite(parsedPrice) || parsedPrice < 0 || parsedPrice > 100_000) {
        return NextResponse.json({ error: 'Preço inválido' }, { status: 400 })
      }
      updateData.price = parsedPrice
    }

    if (professionalId !== undefined) {
      if (access.user.role === 'PROFESSIONAL' && professionalId !== access.user.professionalId) {
        return NextResponse.json(
          { error: 'Não autorizado para transferir serviço para outro profissional' },
          { status: 403 },
        )
      }
      if (!isValidId(professionalId)) {
        return NextResponse.json({ error: 'Profissional inválido.' }, { status: 400 })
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
      updateData.professionalId = professional.id
    }

    if (active !== undefined) {
      if (typeof active !== 'boolean') {
        return NextResponse.json({ error: 'Status ativo inválido.' }, { status: 400 })
      }
      updateData.active = active
    }

    if (!Object.keys(updateData).length) {
      return NextResponse.json({ error: 'Nenhuma alteração informada.' }, { status: 400 })
    }

    await access.prisma.service.updateMany({
      where: scopeWhere,
      data: updateData,
    })

    const service = await access.prisma.service.findFirst({
      where: { id: existing.id, tenantId: access.tenant.id },
      select: {
        id: true,
        name: true,
        description: true,
        duration: true,
        price: true,
        active: true,
        professionalId: true,
      },
    })
    return NextResponse.json(service)
  } catch (error) {
    return handleApiError('tenant/services/update', error, 'Erro ao atualizar serviço')
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ slug: string; id: string }> },
) {
  const { slug, id } = await params
  if (!isValidId(id)) {
    return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 })
  }

  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response

  try {
    const result = await access.prisma.service.updateMany({
      where: {
        id,
        tenantId: access.tenant.id,
        ...(access.user.role === 'PROFESSIONAL'
          ? { professionalId: access.user.professionalId ?? '' }
          : {}),
      },
      data: { active: false },
    })
    if (!result.count) {
      return NextResponse.json({ error: 'Serviço não encontrado' }, { status: 404 })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleApiError('tenant/services/delete', error, 'Erro ao desativar serviço')
  }
}
