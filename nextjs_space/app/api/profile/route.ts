export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/db'

export async function PATCH(request: Request) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  try {
    const { name, phone, birthday } = await request.json()
    const user = await prisma.user.update({
      where: { id: session.user.id },
      data: { name, phone: phone ?? null, birthday: birthday ? new Date(birthday) : null },
    })
    return NextResponse.json({ id: user.id })
  } catch (e: any) { console.error(e); return NextResponse.json({ error: 'Erro' }, { status: 500 }) }
}
