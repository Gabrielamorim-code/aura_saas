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
    const { name, description, duration, price, professionalId, active } = data

    const service = await prisma.service.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(duration !== undefined ? { duration: Number(duration) } : {}),
        ...(price !== undefined ? { price: Number(price) } : {}),
        ...(professionalId !== undefined ? { professionalId } : {}),
        ...(active !== undefined ? { active: Boolean(active) } : {}),
      },
    })
    return NextResponse.json(service)
  } catch (e: any) {
    console.error('Update service error:', e)
    return NextResponse.json({ error: 'Erro ao atualizar serviço' }, { status: 500 })
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { id } = await params
  try {
    await prisma.service.update({ where: { id }, data: { active: false } })
    return NextResponse.json({ success: true })
  } catch (e: any) {
    console.error(e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
