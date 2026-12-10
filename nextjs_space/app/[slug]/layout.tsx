import Link from 'next/link'
import { auth } from '@/auth'
import { DemoRenewButton } from '@/components/demo-renew-button'
import { TenantThemeWrapper } from '@/components/tenant-theme-wrapper'
import { Button } from '@/components/ui/button'
import { getDbForSlug, isDemoSlug } from '@/lib/db'
import { isValidSlug } from '@/lib/security/validators'
import { notFound } from 'next/navigation'

export const dynamic = 'force-dynamic'

const demoViews = [
  { href: 'admin', label: 'Visão Salão' },
  { href: 'pro', label: 'Visão Profissional' },
  { href: 'cliente', label: 'Visão Cliente' },
]

export default async function TenantLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  if (!isValidSlug(slug)) {
    notFound()
  }

  const database = getDbForSlug(slug)
  const tenant = await database.tenant.findUnique({
    where: { slug },
    select: {
      name: true,
      logo: true,
      active: true,
      expiresAt: true,
      themeMode: true,
      brandPrimary: true,
      brandSecondary: true,
      brandBackground: true,
    },
  })
  if (!tenant) {
    if (isDemoSlug(slug)) notFound()
    return children
  }

  if (!tenant.active) {
    notFound()
  }

  if (isDemoSlug(slug) && (!tenant.expiresAt || tenant.expiresAt <= new Date())) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-4">
        <section className="w-full max-w-lg space-y-4 rounded-xl border bg-card p-6 text-center shadow-lg sm:p-8">
          <p className="text-sm font-medium uppercase tracking-wide text-primary">Demonstração expirada</p>
          <h1 className="font-display text-2xl font-bold">Esta demonstração chegou ao fim</h1>
          <p className="text-muted-foreground">
            O ambiente de demonstração fica disponível por 24 horas. Inicie uma nova sessão para continuar explorando a Aura.
          </p>
          <DemoRenewButton />
        </section>
      </main>
    )
  }

  const session = isDemoSlug(slug) ? await auth() : null
  const user = session?.user as { tenantSlug?: string | null } | undefined
  const showDemoBanner = user?.tenantSlug === slug

  return (
    <TenantThemeWrapper
      tenantName={tenant.name}
      logo={tenant.logo}
      themeMode={tenant.themeMode}
      brandPrimary={tenant.brandPrimary}
      brandSecondary={tenant.brandSecondary}
      brandBackground={tenant.brandBackground}
    >
      {showDemoBanner && (
        <nav
          aria-label="Navegação da demonstração"
          className="flex flex-wrap items-center justify-center gap-2 border-b border-primary/20 bg-primary/10 px-3 py-2 text-sm sm:justify-between sm:px-6"
        >
          <span className="font-medium text-primary">Modo demonstração · {tenant.name}</span>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {demoViews.map(({ href, label }) => (
              <Button key={href} asChild variant="outline" size="sm">
                <Link href={`/${slug}/${href}`}>{label}</Link>
              </Button>
            ))}
          </div>
        </nav>
      )}
      {children}
    </TenantThemeWrapper>
  )
}
