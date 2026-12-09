'use client'

import { signIn } from 'next-auth/react'

export interface DemoLeadInput {
  fullName: string
  cpf: string
  birthDate: string
}

interface DemoStartResponse {
  error?: string
  details?: string
  email?: string
  password?: string
  slug?: string
  tenantSlug?: string
  redirectUrl?: string
}

export async function startDemoSession(payload?: DemoLeadInput) {
  const response = await fetch('/api/demo/start', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload ?? {}),
    cache: 'no-store',
  })
  const data = (await response.json().catch(() => null)) as DemoStartResponse | null
  if (!response.ok) {
    const reason = [data?.error, data?.details].filter(Boolean).join(': ')
    throw new Error(reason || 'Falha ao iniciar demonstração')
  }

  const slug = data?.slug ?? data?.tenantSlug
  if (!data?.email || !data?.password || !slug) {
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
  if (session?.user?.tenantSlug !== slug || session?.user?.role !== 'ADMIN') {
    throw new Error('A sessão de demonstração não corresponde ao estabelecimento criado.')
  }

  window.location.href = data.redirectUrl || `/${slug}/admin`
}
