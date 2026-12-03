import { auth } from '@/auth'
import { getDbForSlug } from '@/lib/db'

export async function resolveProfessionalMessageAccess(slug: string) {
  const prisma = getDbForSlug(slug)
  const session = await auth()
  if (!session?.user) {
    return { ok: false as const, status: 401, error: 'É necessário entrar para acessar as mensagens.' }
  }

  const user = session.user as {
    id: string
    role?: string
    tenantSlug?: string | null
    professionalId?: string | null
  }
  if (!['PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN'].includes(user.role ?? '')) {
    return { ok: false as const, status: 403, error: 'Você não tem permissão para acessar estas mensagens.' }
  }

  const tenant = await prisma.tenant.findUnique({
    where: { slug },
    select: { id: true },
  })
  if (!tenant) {
    return { ok: false as const, status: 404, error: 'Salão não encontrado.' }
  }

  if (user.role !== 'SUPER_ADMIN' && user.tenantSlug !== slug) {
    return { ok: false as const, status: 403, error: 'Você não tem acesso a este salão.' }
  }

  let professionalId: string | null = null
  if (user.role === 'PROFESSIONAL') {
    if (!user.professionalId) {
      return { ok: false as const, status: 403, error: 'Sua conta não está vinculada a um profissional.' }
    }
    const professional = await prisma.professional.findFirst({
      where: { id: user.professionalId, tenantId: tenant.id },
      select: { id: true },
    })
    if (!professional) {
      return { ok: false as const, status: 403, error: 'Você não tem acesso a este profissional.' }
    }
    professionalId = professional.id
  }

  return {
    ok: true as const,
    tenantId: tenant.id,
    role: user.role,
    professionalId,
  }
}
