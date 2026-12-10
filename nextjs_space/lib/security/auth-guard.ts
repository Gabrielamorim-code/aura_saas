import { NextResponse } from 'next/server'
import type { PrismaClient } from '@prisma/client'
import { auth } from '@/auth'
import { getDbForSlug, isDemoSlug, prisma as publicPrisma } from '@/lib/db'
import { isValidSlug } from '@/lib/security/validators'

export type AppRole = 'SUPER_ADMIN' | 'ADMIN' | 'PROFESSIONAL' | 'CLIENT'

export interface AuthenticatedSessionUser {
  id: string
  role: AppRole
  tenantId: string | null
  tenantSlug: string | null
  professionalId: string | null
  name?: string | null
  email?: string | null
}

export interface TenantContext {
  id: string
  slug: string
  name: string
  active: boolean
  expiresAt: Date | null
  inactivityDays: number
}

export type TenantAccessSuccess = {
  ok: true
  prisma: PrismaClient
  tenant: TenantContext
  user: AuthenticatedSessionUser
}

export type TenantAccessFailure = {
  ok: false
  response: NextResponse
}

export type TenantAccessResult = TenantAccessSuccess | TenantAccessFailure

export type SuperAdminAccessResult =
  | { ok: true; prisma: PrismaClient; user: AuthenticatedSessionUser }
  | { ok: false; response: NextResponse }

const VALID_ROLES: readonly AppRole[] = ['SUPER_ADMIN', 'ADMIN', 'PROFESSIONAL', 'CLIENT']

function parseSessionUser(raw: unknown): AuthenticatedSessionUser | null {
  if (!raw || typeof raw !== 'object') return null
  const candidate = raw as Record<string, unknown>
  if (typeof candidate.id !== 'string' || !candidate.id) return null
  if (typeof candidate.role !== 'string' || !VALID_ROLES.includes(candidate.role as AppRole)) {
    return null
  }
  return {
    id: candidate.id,
    role: candidate.role as AppRole,
    tenantId: typeof candidate.tenantId === 'string' ? candidate.tenantId : null,
    tenantSlug: typeof candidate.tenantSlug === 'string' ? candidate.tenantSlug : null,
    professionalId: typeof candidate.professionalId === 'string' ? candidate.professionalId : null,
    name: typeof candidate.name === 'string' ? candidate.name : null,
    email: typeof candidate.email === 'string' ? candidate.email : null,
  }
}

export async function requireSuperAdmin(): Promise<SuperAdminAccessResult> {
  const session = await auth()
  const user = parseSessionUser(session?.user)
  if (!user) {
    return { ok: false, response: NextResponse.json({ error: 'Não autorizado' }, { status: 401 }) }
  }
  if (user.role !== 'SUPER_ADMIN') {
    return { ok: false, response: NextResponse.json({ error: 'Acesso restrito ao Super Admin.' }, { status: 403 }) }
  }

  const dbUser = await publicPrisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, role: true },
  })
  if (!dbUser || dbUser.role !== 'SUPER_ADMIN') {
    return { ok: false, response: NextResponse.json({ error: 'Acesso restrito ao Super Admin.' }, { status: 403 }) }
  }

  return { ok: true, prisma: publicPrisma, user }
}

export async function requireTenantAccess(
  slug: string,
  options?: {
    allowedRoles?: readonly AppRole[]
    allowSuperAdmin?: boolean
  },
): Promise<TenantAccessResult> {
  if (!isValidSlug(slug)) {
    return { ok: false, response: NextResponse.json({ error: 'Estabelecimento inválido.' }, { status: 400 }) }
  }

  const session = await auth()
  const user = parseSessionUser(session?.user)
  if (!user) {
    return { ok: false, response: NextResponse.json({ error: 'Não autorizado' }, { status: 401 }) }
  }

  const allowedRoles = options?.allowedRoles ?? VALID_ROLES
  if (!allowedRoles.includes(user.role)) {
    return { ok: false, response: NextResponse.json({ error: 'Você não tem permissão para esta ação.' }, { status: 403 }) }
  }

  if (user.role === 'SUPER_ADMIN' && options?.allowSuperAdmin === false) {
    return { ok: false, response: NextResponse.json({ error: 'Acesso restrito ao estabelecimento.' }, { status: 403 }) }
  }

  const database = getDbForSlug(slug)
  const tenant = await database.tenant.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      active: true,
      expiresAt: true,
      inactivityDays: true,
    },
  })

  if (!tenant) {
    return { ok: false, response: NextResponse.json({ error: 'Estabelecimento não encontrado.' }, { status: 404 }) }
  }

  if (!tenant.active) {
    return { ok: false, response: NextResponse.json({ error: 'Este estabelecimento está inativo.' }, { status: 403 }) }
  }

  if (isDemoSlug(slug) && (!tenant.expiresAt || tenant.expiresAt <= new Date())) {
    return { ok: false, response: NextResponse.json({ error: 'Esta demonstração expirou.' }, { status: 410 }) }
  }

  if (user.role !== 'SUPER_ADMIN') {
    if (user.tenantSlug !== slug || user.tenantId !== tenant.id) {
      return {
        ok: false,
        response: NextResponse.json({ error: 'Não autorizado para este estabelecimento.' }, { status: 403 }),
      }
    }

    const dbUser = await database.user.findFirst({
      where: {
        id: user.id,
        tenantId: tenant.id,
        role: user.role,
      },
      select: {
        id: true,
        role: true,
        professional: { select: { id: true, active: true } },
      },
    })

    if (!dbUser) {
      return {
        ok: false,
        response: NextResponse.json({ error: 'Vínculo de usuário inválido para este estabelecimento.' }, { status: 403 }),
      }
    }

    if (user.role === 'PROFESSIONAL') {
      if (!dbUser.professional || !dbUser.professional.active || dbUser.professional.id !== user.professionalId) {
        return {
          ok: false,
          response: NextResponse.json({ error: 'Profissional inativo ou não vinculado a este estabelecimento.' }, { status: 403 }),
        }
      }
    }
  } else {
    const dbSuperAdmin = await publicPrisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, role: true },
    })
    if (!dbSuperAdmin || dbSuperAdmin.role !== 'SUPER_ADMIN') {
      return { ok: false, response: NextResponse.json({ error: 'Não autorizado.' }, { status: 403 }) }
    }
  }

  return {
    ok: true,
    prisma: database,
    tenant,
    user,
  }
}

export async function requireAdminAccess(slug: string): Promise<TenantAccessResult> {
  return requireTenantAccess(slug, { allowedRoles: ['ADMIN', 'SUPER_ADMIN'] })
}

export async function requireProfessionalOrAdmin(slug: string): Promise<TenantAccessResult> {
  return requireTenantAccess(slug, { allowedRoles: ['PROFESSIONAL', 'ADMIN', 'SUPER_ADMIN'] })
}
