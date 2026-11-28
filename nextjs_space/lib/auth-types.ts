import { UserRole } from '@prisma/client'

export interface SessionUser {
  id: string
  name: string
  email: string
  role: UserRole
  tenantId: string | null
  tenantSlug: string | null
  professionalId: string | null
  avatar: string | null
}

declare module 'next-auth' {
  interface Session {
    user: SessionUser & {
      id: string
    }
  }
  interface User {
    role?: UserRole
    tenantId?: string | null
    tenantSlug?: string | null
    professionalId?: string | null
    avatar?: string | null
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    role?: UserRole
    tenantId?: string | null
    tenantSlug?: string | null
    professionalId?: string | null
    avatar?: string | null
  }
}
