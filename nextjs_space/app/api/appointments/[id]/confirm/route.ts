export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getDbForAppointmentId, isDemoSlug } from '@/lib/db'
import { handleApiError } from '@/lib/security/error-handler'
import { checkRateLimit, RATE_LIMIT_RULES, rateLimitExceededResponse } from '@/lib/security/rate-limit'
import { isValidId, parseStrictJsonBody } from '@/lib/security/validators'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const rate = checkRateLimit(request, RATE_LIMIT_RULES.PUBLIC_APPOINTMENT)
  if (!rate.allowed) {
    return rateLimitExceededResponse(rate)
  }

  const { id } = await params
  if (!isValidId(id)) {
    return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 })
  }

  try {
    const parsed = await parseStrictJsonBody(request, ['status'])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { status } = parsed.data
    if (status !== 'CONFIRMED' && status !== 'CANCELLED') {
      return NextResponse.json({ error: 'Ação inválida' }, { status: 400 })
    }

    const prisma = await getDbForAppointmentId(id)
    const appointment = await prisma.appointment.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        tenant: {
          select: {
            slug: true,
            active: true,
            expiresAt: true,
          },
        },
      },
    })

    if (!appointment) {
      return NextResponse.json({ error: 'Agendamento não encontrado' }, { status: 404 })
    }
    if (!appointment.tenant.active) {
      return NextResponse.json({ error: 'Estabelecimento indisponível' }, { status: 403 })
    }
    if (
      isDemoSlug(appointment.tenant.slug) &&
      (!appointment.tenant.expiresAt || appointment.tenant.expiresAt <= new Date())
    ) {
      return NextResponse.json({ error: 'Esta demonstração expirou' }, { status: 410 })
    }

    const result = await prisma.appointment.updateMany({
      where: { id, status: 'PENDING' },
      data: { status },
    })
    if (!result.count) {
      return NextResponse.json({ error: 'Este agendamento já foi atualizado' }, { status: 409 })
    }
    return NextResponse.json({ status })
  } catch (error) {
    return handleApiError('appointments/confirm', error, 'Não foi possível atualizar o agendamento')
  }
}
