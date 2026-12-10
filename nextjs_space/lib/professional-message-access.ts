import { requireProfessionalOrAdmin } from '@/lib/security/auth-guard'

export async function resolveProfessionalMessageAccess(slug: string) {
  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) {
    return {
      ok: false as const,
      response: access.response,
    }
  }

  return {
    ok: true as const,
    prisma: access.prisma,
    tenantId: access.tenant.id,
    role: access.user.role,
    professionalId: access.user.role === 'PROFESSIONAL' ? access.user.professionalId : null,
  }
}
