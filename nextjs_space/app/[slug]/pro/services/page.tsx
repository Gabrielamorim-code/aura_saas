import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/db'
import { ServicesPage } from './services-client'

export default async function ProServicesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const session = await auth()
  if (!session?.user) redirect('/login')
  const role = (session.user as any)?.role
  let proId = (session.user as any)?.professionalId
  if (role !== 'PROFESSIONAL' && role !== 'SUPER_ADMIN') redirect('/login')

  const tenant = await prisma.tenant.findUnique({ where: { slug } })
  if (!tenant) redirect('/')

  if (role === 'SUPER_ADMIN' && !proId) {
    const firstPro = await prisma.professional.findFirst({ where: { tenantId: tenant.id } })
    proId = firstPro?.id ?? null
  }

  if (!proId) {
    return (
      <div className="p-8 text-center">
        <p className="text-muted-foreground">Cadastre um profissional no salão antes de gerenciar os serviços.</p>
        <a href={`/${slug}/admin`} className="text-primary underline mt-2 inline-block">Ir para o Admin do Salão</a>
      </div>
    )
  }

  const services = await prisma.service.findMany({ where: { professionalId: proId }, orderBy: { createdAt: 'desc' } })
  return <ServicesPage slug={slug} proId={proId} services={services.map((s: any) => ({ id: s.id, name: s.name, description: s.description ?? '', duration: s.duration, price: s.price, active: s.active }))} />
}
