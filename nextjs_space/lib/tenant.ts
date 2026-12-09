import { getDbForSlug } from '@/lib/db'

export async function getTenantBySlug(slug: string) {
  const prisma = getDbForSlug(slug)
  return prisma.tenant.findUnique({
    where: { slug },
  })
}

export async function getTenantWithProfessionals(slug: string) {
  const prisma = getDbForSlug(slug)
  return prisma.tenant.findUnique({
    where: { slug },
    include: {
      professionals: {
        where: { active: true },
        include: {
          user: { select: { id: true, name: true, avatar: true, phone: true } },
          services: { where: { active: true } },
        },
      },
    },
  })
}
