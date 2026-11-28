export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/db'

export async function PATCH(request: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { id } = await params
  try {
    const data = await request.json()
    const appt = await prisma.appointment.update({ where: { id }, data })
    return NextResponse.json(appt)
  } catch (e: any) { console.error(e); return NextResponse.json({ error: 'Erro' }, { status: 500 }) }
}
