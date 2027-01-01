import NextAuth from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import { PrismaAdapter } from '@auth/prisma-adapter'
import { getDemoPrisma, isDemoSlug, prisma } from '@/lib/db'
import { assertSecurityEnvOnStartup, getAuthSecret } from '@/lib/security/env'
import { isValidEmail, isValidPassword, normalizeEmail } from '@/lib/security/validators'
import bcrypt from 'bcryptjs'

assertSecurityEnvOnStartup()

const isProduction = process.env.NODE_ENV === 'production'

const authUserSelect = {
  id: true,
  name: true,
  email: true,
  passwordHash: true,
  role: true,
  tenantId: true,
  avatar: true,
  tenant: {
    select: {
      slug: true,
      active: true,
      expiresAt: true,
    },
  },
  professional: {
    select: {
      id: true,
      active: true,
    },
  },
} as const

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  secret: getAuthSecret(),
  adapter: PrismaAdapter(prisma) as any,
  session: {
    strategy: 'jwt',
    maxAge: 24 * 60 * 60,
    updateAge: 60 * 60,
  },
  cookies: {
    sessionToken: {
      name: isProduction ? '__Secure-authjs.session-token' : 'authjs.session-token',
      options: {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: isProduction,
      },
    },
  },
  pages: {
    signIn: '/login',
  },
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Senha', type: 'password' },
      },
      async authorize(credentials) {
        if (!isValidEmail(credentials?.email) || !isValidPassword(credentials?.password)) {
          return null
        }

        const email = normalizeEmail(credentials.email)
        const demoEmail = email.endsWith('@demo.aura')
        const user = demoEmail
          ? await getDemoPrisma().user.findUnique({
              where: { email },
              select: authUserSelect,
            })
          : (await prisma.user.findUnique({
              where: { email },
              select: authUserSelect,
            })) ??
            (await getDemoPrisma().user.findUnique({
              where: { email },
              select: authUserSelect,
            }))

        if (!user || !user.passwordHash) return null

        const valid = await bcrypt.compare(credentials.password, user.passwordHash)
        if (!valid) return null

        if (user.role !== 'SUPER_ADMIN') {
          if (!user.tenant || !user.tenant.active) return null
          if (
            isDemoSlug(user.tenant.slug) &&
            (!user.tenant.expiresAt || user.tenant.expiresAt <= new Date())
          ) {
            return null
          }
          if (user.role === 'PROFESSIONAL' && (!user.professional || !user.professional.active)) {
            return null
          }
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          tenantId: user.tenantId,
          tenantSlug: user.tenant?.slug ?? null,
          professionalId: user.professional?.id ?? null,
          avatar: user.avatar,
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id
        token.role = user.role
        token.tenantId = user.tenantId ?? null
        token.tenantSlug = user.tenantSlug ?? null
        token.professionalId = user.professionalId ?? null
        token.avatar = user.avatar ?? null
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.sub ?? token.id ?? '') as string
        if (token.role) session.user.role = token.role
        session.user.tenantId = token.tenantId ?? null
        session.user.tenantSlug = token.tenantSlug ?? null
        session.user.professionalId = token.professionalId ?? null
        session.user.avatar = token.avatar ?? null
      }
      return session
    },
    async redirect({ url, baseUrl }) {
      try {
        const base = new URL(baseUrl)
        const destination = new URL(url, base)
        return destination.origin === base.origin ? destination.toString() : baseUrl
      } catch {
        return baseUrl
      }
    },
  },
})
