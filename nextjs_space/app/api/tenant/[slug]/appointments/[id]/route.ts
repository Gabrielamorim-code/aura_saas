export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { requireTenantAccess } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import {
  isValidId,
  parseStrictJsonBody,
  validateStringField,
} from '@/lib/security/validators'

const ALLOWED_STATUSES = ['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ slug: string; id: string }> },
) {
  const { slug, id } = await params
  if (!isValidId(id)) {
    return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 })
  }

  const access = await requireTenantAccess(slug)
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, ['status', 'notes'])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { status, notes } = parsed.data
    const appointment = await access.prisma.appointment.findFirst({
      where: { id, tenantId: access.tenant.id },
      select: {
        id: true,
        status: true,
        clientId: true,
        professionalId: true,
      },
    })
    if (!appointment) {
      return NextResponse.json({ error: 'Agendamento não encontrado' }, { status: 404 })
    }

    const { role, id: userId, professionalId } = access.user
    if (
      (role === 'PROFESSIONAL' && appointment.professionalId !== professionalId) ||
      (role === 'CLIENT' && appointment.clientId !== userId)
    ) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 403 })
    }

    if (
      status !== undefined &&
      (typeof status !== 'string' ||
        !ALLOWED_STATUSES.includes(status as (typeof ALLOWED_STATUSES)[number]))
    ) {
      return NextResponse.json({ error: 'Status inválido' }, { status: 400 })
    }

    if (role === 'CLIENT') {
      if (notes !== undefined) {
        return NextResponse.json({ error: 'Clientes não podem alterar observações internas.' }, { status: 403 })
      }
      if (status !== 'CONFIRMED' && status !== 'CANCELLED') {
        return NextResponse.json(
          { error: 'Clientes podem confirmar ou cancelar seus agendamentos' },
          { status: 403 },
        )
      }
      if (status === 'CONFIRMED' && appointment.status !== 'PENDING') {
        return NextResponse.json(
          { error: 'Apenas agendamentos pendentes podem ser confirmados' },
          { status: 400 },
        )
      }
      if (status === 'CANCELLED' && !['PENDING', 'CONFIRMED'].includes(appointment.status)) {
        return NextResponse.json(
          { error: 'Este agendamento não pode mais ser cancelado' },
          { status: 400 },
        )
      }
    }

    const updateData: {
      status?: (typeof ALLOWED_STATUSES)[number]
      notes?: string | null
    } = {}

    if (status !== undefined) {
      updateData.status = status as (typeof ALLOWED_STATUSES)[number]
    }
    if (notes !== undefined) {
      const notesResult = validateStringField(notes, { required: false, maxLength: 1000 })
      if (!notesResult.ok) {
        return NextResponse.json({ error: 'Observações inválidas (máximo 1000 caracteres).' }, { status: 400 })
      }
      updateData.notes = notesResult.value
    }

    if (!Object.keys(updateData).length) {
      return NextResponse.json({ error: 'Nenhuma alteração informada' }, { status: 400 })
    }

    await access.prisma.appointment.updateMany({
      where: { id: appointment.id, tenantId: access.tenant.id },
      data: updateData,
    })

    const updated = await access.prisma.appointment.findFirst({
      where: { id: appointment.id, tenantId: access.tenant.id },
      select: {
        id: true,
        status: true,
        notes: true,
        date: true,
        startTime: true,
        endTime: true,
      },
    })

    return NextResponse.json(updated)
  } catch (error) {
    return handleApiError('tenant/appointments/update', error, 'Erro ao atualizar agendamento')
  }
}
