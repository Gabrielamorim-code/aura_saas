export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getDbForSlug } from '@/lib/db'
import {
  APPOINTMENT_CONFIRMATION_TEMPLATE_TYPE,
  DEFAULT_APPOINTMENT_CONFIRMATION_MESSAGE,
} from '@/lib/appointment-confirmation'

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  const { slug } = await params
  const prisma = getDbForSlug(slug)
  const user = session.user as {
    role?: string
    tenantSlug?: string | null
    professionalId?: string | null
  }
  if (
    !['PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN'].includes(user.role ?? '') ||
    (user.role !== 'SUPER_ADMIN' && user.tenantSlug !== slug)
  ) {
    return NextResponse.json({ error: 'Não autorizado para este estabelecimento' }, { status: 403 })
  }

  try {
    const body = await request.json()
    const professionalId = typeof body.professionalId === 'string' ? body.professionalId : ''
    const useDefault = body.useDefault
    const customContent = typeof body.content === 'string' ? body.content.trim() : ''
    if (!professionalId || typeof useDefault !== 'boolean') {
      return NextResponse.json({ error: 'Dados da mensagem inválidos' }, { status: 400 })
    }
    if (!useDefault && (!customContent || customContent.length > 2000)) {
      return NextResponse.json(
        { error: 'A mensagem personalizada deve ter entre 1 e 2000 caracteres' },
        { status: 400 },
      )
    }
    if (user.role === 'PROFESSIONAL' && user.professionalId !== professionalId) {
      return NextResponse.json({ error: 'Não autorizado para este profissional' }, { status: 403 })
    }

    const tenant = await prisma.tenant.findUnique({ where: { slug }, select: { id: true } })
    if (!tenant) {
      return NextResponse.json({ error: 'Estabelecimento não encontrado' }, { status: 404 })
    }
    const professional = await prisma.professional.findFirst({
      where: { id: professionalId, tenantId: tenant.id },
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
      : customContent
    const existing = await prisma.messageTemplate.findFirst({
      where: {
        professionalId,
        tenantId: tenant.id,
        type: APPOINTMENT_CONFIRMATION_TEMPLATE_TYPE,
      },
      select: { id: true },
    })
    const template = existing
      ? await prisma.messageTemplate.update({
          where: { id: existing.id },
          data: { content },
        })
      : await prisma.messageTemplate.create({
          data: {
            professionalId,
            tenantId: tenant.id,
            type: APPOINTMENT_CONFIRMATION_TEMPLATE_TYPE,
            content,
          },
        })

    return NextResponse.json({ content: template.content, useDefault })
  } catch (error) {
    console.error('Appointment confirmation template update failed:', error)
    return NextResponse.json({ error: 'Não foi possível salvar a mensagem' }, { status: 500 })
  }
}
