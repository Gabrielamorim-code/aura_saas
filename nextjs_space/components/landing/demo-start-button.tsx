'use client'

import { useState } from 'react'
import { signIn } from 'next-auth/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

export function DemoStartButton() {
  const [loading, setLoading] = useState(false)

  async function startDemo() {
    if (loading) return
    setLoading(true)
    try {
      const response = await fetch('/api/demo/start', {
        method: 'POST',
        cache: 'no-store',
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        const reason = [data?.error, data?.details].filter(Boolean).join(': ')
        throw new Error(reason || 'Não foi possível iniciar a demonstração.')
      }
      if (!data?.email || !data?.password || !data?.tenantSlug || !data?.redirectUrl) {
        throw new Error('A resposta do servidor não contém os dados necessários para iniciar a demonstração.')
      }

      const result = await signIn('credentials', {
        email: data.email,
        password: data.password,
        redirect: false,
      })
      if (!result?.ok || result.error) {
        throw new Error('Não foi possível autenticar o acesso de demonstração.')
      }

      const sessionResponse = await fetch('/api/auth/session', {
        cache: 'no-store',
        credentials: 'same-origin',
      })
      if (!sessionResponse.ok) throw new Error('Não foi possível carregar a sessão da demonstração.')
      const session = await sessionResponse.json()
      if (session?.user?.tenantSlug !== data.tenantSlug || session?.user?.role !== 'ADMIN') {
        throw new Error('A sessão de demonstração não corresponde ao estabelecimento criado.')
      }

      window.location.replace(data.redirectUrl)
    } catch (error) {
      console.error('Demo startup failed:', error)
      toast.error(error instanceof Error ? error.message : 'Erro ao iniciar a demonstração.')
      setLoading(false)
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className="px-8"
      onClick={startDemo}
      loading={loading}
    >
      {loading ? 'Preparando ambiente demo...' : 'Ver Demo'}
    </Button>
  )
}
