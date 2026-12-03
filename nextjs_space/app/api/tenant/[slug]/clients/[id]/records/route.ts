export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getDbForSlug } from '@/lib/db'

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug, id } = await params
  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Estabelecimento não encontrado' }, { status: 404 })

  const role = (session.user as { role?: string; professionalId?: string }).role
  const signedInUser = session.user as { role?: string; professionalId?: string; tenantSlug?: string }
  const professionalId = signedInUser.professionalId
  if (role === 'ADMIN' && signedInUser.tenantSlug !== slug) return NextResponse.json({ error: 'Não autorizado' }, { status: 403 })
  const client = await prisma.user.findFirst({ where: { id, tenantId: tenant.id, role: 'CLIENT' } })
  if (!client) return NextResponse.json({ error: 'Cliente não encontrado' }, { status: 404 })
  if (role === 'PROFESSIONAL' && !professionalId) return NextResponse.json({ error: 'Não autorizado' }, { status: 403 })
  if (!['PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN'].includes(role ?? '')) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 403 })
  }
  if (role === 'PROFESSIONAL' && !(await prisma.professional.findFirst({ where: { id: professionalId, tenantId: tenant.id, userId: session.user.id } }))) {
    return NextResponse.json({ error: 'Não autorizado para este estabelecimento' }, { status: 403 })
  }

  const records = await prisma.clientRecord.findMany({
    where: { clientId: id, tenantId: tenant.id, ...(role === 'PROFESSIONAL' ? { professionalId } : {}) },
    include: { professional: { include: { user: { select: { name: true } } } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })
  return NextResponse.json(records.map((record) => ({
    id: record.id,
    procedure: record.procedure,
    notes: record.notes,
    createdAt: record.createdAt,
    professionalName: record.professional.user.name,
  })))
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug, id } = await params
  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Estabelecimento não encontrado' }, { status: 404 })

  try {
    const { procedure, notes, appointmentId, professionalId: requestedProId } = await request.json()
    if (typeof procedure !== 'string' || !procedure.trim()) {
      return NextResponse.json({ error: 'Informe o procedimento ou evolução' }, { status: 400 })
    }

    const role = (session.user as { role?: string; professionalId?: string }).role
    const sessionProId = (session.user as { professionalId?: string }).professionalId
    const tenantSlug = (session.user as { tenantSlug?: string }).tenantSlug
    if (!['PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN'].includes(role ?? '')) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 403 })
    }
    if (role === 'ADMIN' && tenantSlug !== slug) return NextResponse.json({ error: 'Não autorizado' }, { status: 403 })
    const professionalId = role === 'PROFESSIONAL' ? sessionProId : requestedProId
    if (!professionalId) return NextResponse.json({ error: 'Profissional não encontrado' }, { status: 400 })

    const [client, professional] = await Promise.all([
      prisma.user.findFirst({ where: { id, tenantId: tenant.id, role: 'CLIENT' } }),
      prisma.professional.findFirst({
        where: {
          id: professionalId,
          tenantId: tenant.id,
          ...(role === 'PROFESSIONAL' ? { userId: session.user.id } : {}),
        },
      }),
    ])
    if (!client || !professional) return NextResponse.json({ error: 'Cliente ou profissional inválido' }, { status: 404 })

    if (appointmentId) {
      const appointment = await prisma.appointment.findFirst({
        where: { id: appointmentId, clientId: id, professionalId, tenantId: tenant.id },
      })
      if (!appointment) return NextResponse.json({ error: 'Agendamento não encontrado' }, { status: 404 })
    }

    const record = await prisma.clientRecord.create({
      data: {
        clientId: id,
        professionalId,
        tenantId: tenant.id,
        appointmentId: appointmentId || null,
        procedure: procedure.trim(),
        notes: typeof notes === 'string' ? notes.trim() || null : null,
      },
      include: { professional: { include: { user: { select: { name: true } } } } },
    })
    return NextResponse.json({
      id: record.id,
      procedure: record.procedure,
      notes: record.notes,
      createdAt: record.createdAt,
      professionalName: record.professional.user.name,
    }, { status: 201 })
  } catch (error) {
    console.error('Create client record error:', error)
    return NextResponse.json({ error: 'Não foi possível salvar o prontuário' }, { status: 500 })
  }
}
