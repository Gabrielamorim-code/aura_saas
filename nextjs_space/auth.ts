import NextAuth from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import { PrismaAdapter } from '@auth/prisma-adapter'
import { getDemoPrisma, prisma } from '@/lib/db'
import bcrypt from 'bcryptjs'

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  adapter: PrismaAdapter(prisma) as any,
  session: { strategy: 'jwt' },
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
        if (!credentials?.email || !credentials?.password) return null
        const email = (credentials.email as string).trim().toLowerCase()
        const demoEmail = email.endsWith('@demo.aura')
        const user = demoEmail
          ? await getDemoPrisma().user.findUnique({
              where: { email },
              include: { tenant: true, professional: true },
            })
          : (await prisma.user.findUnique({
              where: { email },
              include: { tenant: true, professional: true },
            })) ?? (await getDemoPrisma().user.findUnique({
              where: { email },
              include: { tenant: true, professional: true },
            }))
        if (!user) return null
        const valid = await bcrypt.compare(credentials.password as string, user.passwordHash)
        if (!valid) return null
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
        token.role = (user as any).role
        token.tenantId = (user as any).tenantId
        token.tenantSlug = (user as any).tenantSlug
        token.professionalId = (user as any).professionalId
        token.avatar = (user as any).avatar
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub as string
        ;(session.user as any).role = token.role
        ;(session.user as any).tenantId = token.tenantId
        ;(session.user as any).tenantSlug = token.tenantSlug
        ;(session.user as any).professionalId = token.professionalId
        ;(session.user as any).avatar = token.avatar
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
