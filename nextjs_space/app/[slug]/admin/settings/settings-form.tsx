'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { PageHeader } from '@/components/layouts/page-header'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'

export function SettingsForm({ slug, name: initName, phone: initPhone, address: initAddr, inactivityDays: initDays }: {
  slug: string; name: string; phone: string; address: string; inactivityDays: number
}) {
  const [name, setName] = useState(initName)
  const [phone, setPhone] = useState(initPhone)
  const [address, setAddress] = useState(initAddr)
  const [days, setDays] = useState(initDays)
  const [saving, setSaving] = useState(false)
  const router = useRouter()

  async function save() {
    setSaving(true)
    try {
      const res = await fetch(`/api/tenant/${slug}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, address, inactivityDays: days }),
      })
      if (res.ok) { toast.success('Configurações salvas!'); router.push(`/${slug}/admin`); router.refresh() }
      else toast.error('Erro ao salvar')
    } catch { toast.error('Erro') } finally { setSaving(false) }
  }

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <Link href={`/${slug}/admin`}><Button variant="ghost" size="sm" className="gap-1 mb-4"><ArrowLeft className="h-4 w-4" /> Voltar</Button></Link>
        <PageHeader title="Configurações" description="Ajuste as configurações do seu salão" />
        <Card>
          <CardHeader><CardTitle>Informações do Salão</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2"><Label>Nome</Label><Input value={name} onChange={(e: any) => setName(e.target.value)} /></div>
            <div className="space-y-2"><Label>Telefone</Label><Input value={phone} onChange={(e: any) => setPhone(e.target.value)} /></div>
            <div className="space-y-2"><Label>Endereço</Label><Input value={address} onChange={(e: any) => setAddress(e.target.value)} /></div>
            <div className="space-y-2"><Label>Dias de inatividade (para alertar clientes inativos)</Label><Input type="number" value={days} onChange={(e: any) => setDays(Number(e.target.value))} /></div>
            <Button onClick={save} loading={saving}>Salvar</Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
