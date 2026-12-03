'use client'

import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PageHeader } from '@/components/layouts/page-header'
import { CalendarDays, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { AppShell } from '@/components/layouts/app-shell'
import { BrandLogo } from '@/components/brand-logo'

export function ProfileForm({ slug, name: initN, email, phone: initP, birthday: initB }: { slug: string; name: string; email: string; phone: string; birthday: string }) {
  const [name, setName] = useState(initN)
  const [phone, setPhone] = useState(initP)
  const [birthday, setBirthday] = useState(initB)
  const [saving, setSaving] = useState(false)
  const router = useRouter()

  async function save() {
    setSaving(true)
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, birthday: birthday || null }),
      })
      if (res.ok) { toast.success('Perfil atualizado!'); router.refresh() }
      else toast.error('Erro')
    } catch { toast.error('Erro') } finally { setSaving(false) }
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div data-sidebar-header className="flex items-center gap-2 px-4 py-6">
        <BrandLogo size="sm" />
        <span className="truncate font-display text-lg font-bold">Minha Conta</span>
      </div>
      <nav data-sidebar-nav aria-label="Navegação do cliente" className="flex-1 space-y-1 px-3">
        <Button asChild variant="ghost" className="w-full justify-start gap-2">
          <Link href={`/${slug}/cliente`}>
            <CalendarDays className="h-4 w-4" />
            <span>Agendamentos</span>
          </Link>
        </Button>
        <Button
          asChild
          variant="ghost"
          className="w-full justify-start gap-2 border-l-2 border-primary bg-primary/10 text-primary hover:bg-primary/15"
        >
          <Link href={`/${slug}/cliente/perfil`} aria-current="page">
            <UserRound className="h-4 w-4" />
            <span>Meu Perfil</span>
          </Link>
        </Button>
      </nav>
    </div>
  )

  return (
    <AppShell sidebar={sidebar}>
      <div className="mx-auto max-w-md space-y-6">
        <PageHeader title="Meu Perfil" description="Edite suas informações" />
        <Card>
          <CardContent className="space-y-4 pt-6">
            <div className="space-y-2"><Label>Nome</Label><Input value={name} onChange={(e: any) => setName(e.target.value)} /></div>
            <div className="space-y-2"><Label>Email</Label><Input value={email} disabled className="opacity-60" /></div>
            <div className="space-y-2"><Label>WhatsApp</Label><Input value={phone} onChange={(e: any) => setPhone(e.target.value)} placeholder="5511999999999" /></div>
            <div className="space-y-2"><Label>Data de Nascimento</Label><Input type="date" value={birthday} onChange={(e: any) => setBirthday(e.target.value)} /></div>
            <Button onClick={save} loading={saving}>Salvar</Button>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}
