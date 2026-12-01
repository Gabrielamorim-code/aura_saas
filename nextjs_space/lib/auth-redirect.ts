export function getRoleHome(role: unknown, tenantSlug?: unknown): string | null {
  if (role === 'SUPER_ADMIN') return '/admin'
  if (typeof tenantSlug !== 'string' || !tenantSlug) return null

  const tenantPath = `/${encodeURIComponent(tenantSlug)}`
  if (role === 'ADMIN') return `${tenantPath}/admin`
  if (role === 'PROFESSIONAL') return `${tenantPath}/pro`
  if (role === 'CLIENT') return `${tenantPath}/cliente`
  return null
}
