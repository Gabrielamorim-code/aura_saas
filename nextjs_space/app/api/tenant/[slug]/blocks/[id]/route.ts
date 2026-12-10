export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { requireProfessionalOrAdmin } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import { isValidId } from '@/lib/security/validators'

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ slug: string; id: string }> },
) {
  const { slug, id } = await params
  if (!isValidId(id)) {
    return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 })
  }

  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response

  try {
    const deleted = await access.prisma.scheduleBlock.deleteMany({
      where: {
        id,
        tenantId: access.tenant.id,
        ...(access.user.role === 'PROFESSIONAL'
          ? { professionalId: access.user.professionalId ?? '' }
          : {}),
      },
    })

    if (!deleted.count) {
      return NextResponse.json({ error: 'Bloqueio não encontrado' }, { status: 404 })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleApiError('tenant/blocks/delete', error, 'Erro ao remover bloqueio')
  }
}
