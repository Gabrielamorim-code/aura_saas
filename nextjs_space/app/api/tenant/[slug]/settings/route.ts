export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/db'

export async function PATCH(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug } = await params
  try {
    const data = await request.json()
    const tenant = await prisma.tenant.update({ where: { slug }, data: { name: data.name, phone: data.phone, address: data.address, inactivityDays: data.inactivityDays } })
    return NextResponse.json(tenant)
  } catch (e: any) { console.error(e); return NextResponse.json({ error: 'Erro' }, { status: 500 }) }
}
