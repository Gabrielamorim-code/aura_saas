'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Ban,
  Calendar,
  CalendarDays,
  Clock,
  FileText,
  MessageSquare,
  Scissors,
  Tag,
  Users,
} from 'lucide-react'
import { AppShell } from '@/components/layouts/app-shell'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type ProfessionalPanelSection =
  | 'overview'
  | 'appts_today'
  | 'appts_all'
  | 'clients'
  | 'services'
  | 'coupons'
  | 'messages'
  | 'schedules'
  | 'blocks'
  | 'agenda'
  | 'records'

export type ProfessionalDashboardTab = Exclude<
  ProfessionalPanelSection,
  'messages' | 'agenda' | 'records'
> | 'new_booking'

const navigation = [
  { id: 'overview', label: 'Meu Painel & Métricas', icon: CalendarDays, href: '' },
  { id: 'appts_today', label: 'Minha Agenda Hoje', icon: Clock, href: '?tab=appts_today' },
  { id: 'appts_all', label: 'Todos Meus Agendamentos', icon: Calendar, href: '?tab=appts_all' },
  { id: 'clients', label: 'Meus Clientes', icon: Users, href: '/clients' },
  { id: 'services', label: 'Meus Procedimentos', icon: Scissors, href: '/services' },
  { id: 'coupons', label: 'Cupons', icon: Tag, href: '/coupons' },
  { id: 'messages', label: 'Mensagens', icon: MessageSquare, href: '/messages' },
  { id: 'schedules', label: 'Meus Horários de Atendimento', icon: Clock, href: '?tab=schedules' },
  { id: 'blocks', label: 'Bloqueios de Horário', icon: Ban, href: '?tab=blocks' },
  { id: 'agenda', label: 'Agenda Semanal', icon: CalendarDays, href: '/agenda' },
  { id: 'records', label: 'Prontuários', icon: FileText, href: '/records' },
] as const

export function ProfessionalPanelShell({
  slug,
  children,
  activeSection,
  onNavigate,
  professionalName,
  tenantName,
}: {
  slug: string
  children: React.ReactNode
  activeSection?: ProfessionalPanelSection
  onNavigate?: (section: ProfessionalPanelSection) => void
  professionalName?: string
  tenantName?: string
}) {
  const pathname = usePathname()
  const basePath = `/${slug}/pro`

  const routeSection = pathname === `${basePath}/messages` ? 'messages'
    : pathname === `${basePath}/coupons` ? 'coupons'
      : pathname === `${basePath}/services` ? 'services'
        : pathname === `${basePath}/clients` ? 'clients'
          : pathname === `${basePath}/agenda` ? 'agenda'
            : pathname === `${basePath}/records` ? 'records'
              : 'overview'
  const selectedSection = activeSection ?? routeSection

  const sidebar = (
    <div className="flex h-full flex-col">
      <div data-sidebar-header className="flex items-center gap-2 px-4 py-6">
        <CalendarDays className="h-6 w-6 shrink-0 text-primary" />
        <div className="min-w-0">
          <span className="block truncate font-display text-lg font-bold leading-tight">
            {professionalName || 'Painel Profissional'}
          </span>
          <span className="block truncate text-xs text-muted-foreground">{tenantName || 'Aura'}</span>
        </div>
      </div>
      <nav data-sidebar-nav aria-label="Navegação do profissional" className="flex-1 space-y-1 px-3">
        {navigation.map(({ id, label, icon: Icon, href }) => {
          const selected = selectedSection === id
          const className = cn(
            'w-full justify-start gap-2 border-l-2 border-transparent transition-all duration-200 ease-out focus-visible:ring-2 focus-visible:ring-ring',
            selected && 'border-primary bg-primary/10 text-primary hover:bg-primary/15',
          )

          return onNavigate ? (
            <Button
              key={id}
              type="button"
              variant="ghost"
              className={className}
              aria-current={selected ? 'page' : undefined}
              onClick={() => onNavigate(id)}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </Button>
          ) : (
            <Button key={id} asChild variant="ghost" className={className}>
              <Link
                href={`${basePath}${href}`}
                aria-current={selected ? 'page' : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </Link>
            </Button>
          )
        })}
      </nav>
    </div>
  )

  return (
    <AppShell sidebar={sidebar} className="animate-in fade-in slide-in-from-bottom-2 duration-300">
      {children}
    </AppShell>
  )
}

export function TenantAdminSettingsShell({
  slug,
  children,
}: {
  slug: string
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const links = [
    { href: `/${slug}/admin`, label: 'Painel Administrativo', icon: CalendarDays },
    { href: `/${slug}/pro/messages`, label: 'Mensagens', icon: MessageSquare },
    { href: `/${slug}/admin/settings`, label: 'Configurações', icon: Scissors },
  ]

  const sidebar = (
    <div className="flex h-full flex-col">
      <div data-sidebar-header className="flex items-center gap-2 px-4 py-6">
        <CalendarDays className="h-6 w-6 shrink-0 text-primary" />
        <span className="truncate font-display text-lg font-bold">Admin do Salão</span>
      </div>
      <nav data-sidebar-nav aria-label="Navegação administrativa" className="flex-1 space-y-1 px-3">
        {links.map(({ href, label, icon: Icon }) => {
          const selected = pathname === href
          return (
            <Button
              key={href}
              asChild
              variant="ghost"
              className={cn(
                'w-full justify-start gap-2 border-l-2 border-transparent transition-all duration-200 ease-out',
                selected && 'border-primary bg-primary/10 text-primary hover:bg-primary/15',
              )}
            >
              <Link href={href} aria-current={selected ? 'page' : undefined}>
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </Link>
            </Button>
          )
        })}
      </nav>
    </div>
  )

  return <AppShell sidebar={sidebar}>{children}</AppShell>
}
