export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getDbForSlug, prisma } from '@/lib/db'

export async function PATCH(request: Request) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  try {
    const user = session.user as { tenantSlug?: string | null }
    const database = user.tenantSlug ? getDbForSlug(user.tenantSlug) : prisma
    const { name, phone, birthday } = await request.json()
    const updatedUser = await database.user.update({
      where: { id: session.user.id },
      data: { name, phone: phone ?? null, birthday: birthday ? new Date(birthday) : null },
    })
    return NextResponse.json({ id: updatedUser.id })
  } catch (e: any) { console.error(e); return NextResponse.json({ error: 'Erro' }, { status: 500 }) }
}
