'use client'

import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PageHeader } from '@/components/layouts/page-header'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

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

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="mx-auto max-w-md space-y-6">
        <Link href={`/${slug}/cliente`}><Button variant="ghost" size="sm" className="gap-1"><ArrowLeft className="h-4 w-4" /> Voltar</Button></Link>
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
    </div>
  )
}
