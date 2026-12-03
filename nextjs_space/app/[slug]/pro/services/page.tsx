import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { getDbForSlug } from '@/lib/db'
import { getRoleHome } from '@/lib/auth-redirect'
import { ServicesPage } from './services-client'

export default async function ProServicesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const session = await auth()
  if (!session?.user) redirect('/login')
  const user = session.user as { role?: string; tenantSlug?: string | null; professionalId?: string | null }
  const roleHome = getRoleHome(user.role, user.tenantSlug) ?? '/login'
  if (!['PROFESSIONAL', 'ADMIN'].includes(user.role ?? '') || user.tenantSlug !== slug) redirect(roleHome)

  const prisma = getDbForSlug(slug)
  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) redirect('/login')
  const proId = user.role === 'PROFESSIONAL'
    ? user.professionalId
    : (await prisma.professional.findFirst({ where: { tenantId: tenant.id }, select: { id: true } }))?.id

  if (!proId) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted-foreground">Cadastre um profissional no salão antes de gerenciar os serviços.</p>
        <a href={`/${slug}/admin`} className="text-primary underline mt-2 inline-block">Ir para o Admin do Salão</a>
      </div>
    )
  }

  const services = await prisma.service.findMany({ where: { professionalId: proId, tenantId: tenant.id }, orderBy: { createdAt: 'desc' } })
  return <ServicesPage slug={slug} proId={proId} services={services.map((s: any) => ({ id: s.id, name: s.name, description: s.description ?? '', duration: s.duration, price: s.price, active: s.active }))} />
}
