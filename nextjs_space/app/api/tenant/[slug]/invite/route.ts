export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/db'
import crypto from 'crypto'

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug } = await params
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) return NextResponse.json({ error: 'Salão não encontrado' }, { status: 404 })
  const token = crypto.randomBytes(16).toString('hex')
  const invite = await prisma.inviteLink.create({
    data: { tenantId: tenant.id, token, expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) },
  })
  return NextResponse.json({ token: invite.token })
}
