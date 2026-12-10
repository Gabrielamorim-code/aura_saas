export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { requireProfessionalOrAdmin } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import {
  isValidId,
  parseStrictJsonBody,
  validateStringField,
} from '@/lib/security/validators'

export async function GET(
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
    const client = await access.prisma.user.findFirst({
      where: { id, tenantId: access.tenant.id, role: 'CLIENT' },
      select: { id: true },
    })
    if (!client) {
      return NextResponse.json({ error: 'Cliente não encontrado' }, { status: 404 })
    }

    const records = await access.prisma.clientRecord.findMany({
      where: {
        clientId: id,
        tenantId: access.tenant.id,
        ...(access.user.role === 'PROFESSIONAL'
          ? { professionalId: access.user.professionalId ?? '' }
          : {}),
      },
      select: {
        id: true,
        procedure: true,
        notes: true,
        createdAt: true,
        professional: { select: { user: { select: { name: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    })

    return NextResponse.json(
      records.map((record) => ({
        id: record.id,
        procedure: record.procedure,
        notes: record.notes,
        createdAt: record.createdAt,
        professionalName: record.professional.user.name,
      })),
    )
  } catch (error) {
    return handleApiError('tenant/clients/records/get', error, 'Erro ao carregar prontuário')
  }
}

export async function POST(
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
      'procedure',
      'notes',
      'appointmentId',
      'professionalId',
    ])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { procedure, notes, appointmentId, professionalId: requestedProId } = parsed.data
    const procResult = validateStringField(procedure, { required: true, minLength: 1, maxLength: 200 })
    if (!procResult.ok || !procResult.value) {
      return NextResponse.json({ error: 'Informe o procedimento ou evolução (até 200 caracteres)' }, { status: 400 })
    }

    const notesResult = validateStringField(notes, { required: false, maxLength: 2000 })
    if (!notesResult.ok) {
      return NextResponse.json({ error: 'Observações devem ter até 2000 caracteres.' }, { status: 400 })
    }

    if (appointmentId !== undefined && appointmentId !== null && !isValidId(appointmentId)) {
      return NextResponse.json({ error: 'Agendamento inválido.' }, { status: 400 })
    }

    const professionalId =
      access.user.role === 'PROFESSIONAL'
        ? access.user.professionalId
        : isValidId(requestedProId)
          ? requestedProId
          : null

    if (!professionalId) {
      return NextResponse.json({ error: 'Profissional não encontrado' }, { status: 400 })
    }

    const [client, professional] = await Promise.all([
      access.prisma.user.findFirst({
        where: { id, tenantId: access.tenant.id, role: 'CLIENT' },
        select: { id: true },
      }),
      access.prisma.professional.findFirst({
        where: {
          id: professionalId,
          tenantId: access.tenant.id,
        },
        select: { id: true },
      }),
    ])
    if (!client || !professional) {
      return NextResponse.json({ error: 'Cliente ou profissional inválido' }, { status: 404 })
    }

    if (typeof appointmentId === 'string') {
      const appointment = await access.prisma.appointment.findFirst({
        where: { id: appointmentId, clientId: id, professionalId, tenantId: access.tenant.id },
        select: { id: true },
      })
      if (!appointment) {
        return NextResponse.json({ error: 'Agendamento não encontrado' }, { status: 404 })
      }
    }

    const record = await access.prisma.clientRecord.create({
      data: {
        clientId: id,
        professionalId,
        tenantId: access.tenant.id,
        appointmentId: typeof appointmentId === 'string' ? appointmentId : null,
        procedure: procResult.value,
        notes: notesResult.value,
      },
      select: {
        id: true,
        procedure: true,
        notes: true,
        createdAt: true,
        professional: { select: { user: { select: { name: true } } } },
      },
    })

    return NextResponse.json(
      {
        id: record.id,
        procedure: record.procedure,
        notes: record.notes,
        createdAt: record.createdAt,
        professionalName: record.professional.user.name,
      },
      { status: 201 },
    )
  } catch (error) {
    return handleApiError('tenant/clients/records/create', error, 'Não foi possível salvar o prontuário')
  }
}
