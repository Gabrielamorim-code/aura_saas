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
    const { active, specialties, bio, name, email } = data

    const pro = await prisma.professional.findUnique({
      where: { id },
      include: { user: true },
    })
    if (!pro) return NextResponse.json({ error: 'Profissional não encontrado' }, { status: 404 })

    if (name || email) {
      await prisma.user.update({
        where: { id: pro.userId },
        data: {
          ...(name ? { name } : {}),
          ...(email ? { email } : {}),
        },
      })
    }

    const updated = await prisma.professional.update({
      where: { id },
      data: {
        ...(active !== undefined ? { active: Boolean(active) } : {}),
        ...(specialties !== undefined ? { specialties } : {}),
        ...(bio !== undefined ? { bio } : {}),
      },
      include: { user: { select: { name: true, email: true } } },
    })

    return NextResponse.json(updated)
  } catch (e: any) {
    console.error('Update pro error:', e)
    return NextResponse.json({ error: 'Erro ao atualizar profissional' }, { status: 500 })
  }
}
