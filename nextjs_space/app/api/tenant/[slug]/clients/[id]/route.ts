export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getDbForSlug } from '@/lib/db'

export async function PATCH(request: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug, id } = await params
  const prisma = getDbForSlug(slug)
  try {
    const data = await request.json()
    const { name, email, phone, primaryProId } = data

    const client = await prisma.user.findUnique({ where: { id } })
    if (!client) return NextResponse.json({ error: 'Cliente não encontrado' }, { status: 404 })

    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(email !== undefined ? { email } : {}),
        ...(phone !== undefined ? { phone } : {}),
        ...(primaryProId !== undefined ? { primaryProId: primaryProId || null } : {}),
      },
      include: {
        primaryPro: { include: { user: { select: { name: true } } } },
      },
    })

    return NextResponse.json(updated)
  } catch (e: any) {
    console.error('Update client error:', e)
    return NextResponse.json({ error: 'Erro ao atualizar dados do cliente' }, { status: 500 })
  }
}
