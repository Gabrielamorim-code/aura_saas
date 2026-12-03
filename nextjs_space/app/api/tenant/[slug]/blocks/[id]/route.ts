export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getDbForSlug } from '@/lib/db'

export async function DELETE(request: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug, id } = await params
  const prisma = getDbForSlug(slug)
  try {
    const user = session.user as { role?: string; tenantSlug?: string; professionalId?: string }
    if (
      !['PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN'].includes(user.role ?? '') ||
      (user.role === 'ADMIN' && user.tenantSlug !== slug)
    ) return NextResponse.json({ error: 'Não autorizado para este estabelecimento' }, { status: 403 })
    const block = await prisma.scheduleBlock.findFirst({
      where: {
        id,
        tenant: { slug },
        ...(user.role === 'PROFESSIONAL' ? { professionalId: user.professionalId } : {}),
      },
    })
    if (!block) return NextResponse.json({ error: 'Bloqueio não encontrado' }, { status: 404 })
    await prisma.scheduleBlock.delete({ where: { id: block.id } })
    return NextResponse.json({ success: true })
  } catch (e: any) {
    console.error('Delete schedule block error:', e)
    return NextResponse.json({ error: 'Erro ao remover bloqueio' }, { status: 500 })
  }
}
