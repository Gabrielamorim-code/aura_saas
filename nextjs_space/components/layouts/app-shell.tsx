'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { LoaderCircle, LogOut, PanelLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { signOut } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { TenantBrand } from '@/components/tenant-brand'

export function AppShell({
  sidebar,
  header,
  children,
  className,
}: {
  sidebar: React.ReactNode
  header?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const router = useRouter()

  useEffect(() => {
    if (!sidebarOpen) return
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setSidebarOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [sidebarOpen])

  async function handleSignOut() {
    if (signingOut) return
    setSigningOut(true)
    try {
      await signOut({ redirect: false })
      toast.success('Você saiu da sua conta.')
      router.replace('/login')
      router.refresh()
    } catch {
      toast.error('Não foi possível encerrar a sessão. Tente novamente.')
      setSigningOut(false)
    }
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Drawer overlay */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Fechar menu"
          className="fixed inset-0 z-40 cursor-pointer animate-in fade-in duration-200 bg-background/80 backdrop-blur-sm"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        id="app-sidebar"
        aria-label="Menu principal"
        className={cn(
          'fixed bottom-0 left-0 top-14 z-50 w-64 -translate-x-full overflow-hidden border-r bg-card transition-transform duration-200 ease-in-out',
          sidebarOpen && 'translate-x-0'
        )}
      >
        <div
          className="flex h-full w-64 flex-col overflow-y-auto p-4 md:p-2"
          onClick={(event) => {
            if (event.target instanceof Element && event.target.closest('a, button')) {
              setSidebarOpen(false)
            }
          }}
        >
          {sidebar}
        </div>
      </aside>

      {/* Main area */}
      <div className="min-w-0 w-full">
        {/* Header */}
        <header className="sticky top-0 z-[60] flex h-14 items-center gap-4 border-b bg-background/95 px-4 backdrop-blur sm:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0"
            aria-label={sidebarOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={sidebarOpen}
            aria-controls="app-sidebar"
            onClick={() => setSidebarOpen((open) => !open)}
          >
            <PanelLeft className="h-5 w-5" />
          </Button>
          <TenantBrand
            className="min-w-0 flex-1"
            nameClassName="hidden text-base sm:block"
          />
          {header && <div className="min-w-0 flex-1">{header}</div>}
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto gap-2 text-muted-foreground transition-all duration-200 ease-out hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-destructive"
            onClick={handleSignOut}
            disabled={signingOut}
            aria-label="Sair"
            title="Sair"
          >
            {signingOut ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
            <span className="hidden sm:inline">{signingOut ? 'Saindo...' : 'Sair'}</span>
          </Button>
        </header>

        {/* Content */}
        <main className={cn('min-w-0 max-w-full p-4 animate-in fade-in slide-in-from-bottom-2 duration-300 sm:p-6 lg:p-8', className)}>
          {children}
        </main>
      </div>
    </div>
  )
}
