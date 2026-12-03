export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getDbForAppointmentId } from '@/lib/db'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  try {
    const prisma = await getDbForAppointmentId(id)
    const { status } = await request.json()
    if (status !== 'CONFIRMED' && status !== 'CANCELLED') {
      return NextResponse.json({ error: 'Ação inválida' }, { status: 400 })
    }

    const result = await prisma.appointment.updateMany({
      where: { id, status: 'PENDING' },
      data: { status },
    })
    if (!result.count) {
      const appointment = await prisma.appointment.findUnique({ where: { id }, select: { id: true } })
      return NextResponse.json(
        { error: appointment ? 'Este agendamento já foi atualizado' : 'Agendamento não encontrado' },
        { status: appointment ? 409 : 404 },
      )
    }
    return NextResponse.json({ status })
  } catch (error) {
    console.error('Appointment confirmation error:', error)
    return NextResponse.json({ error: 'Não foi possível atualizar o agendamento' }, { status: 500 })
  }
}
