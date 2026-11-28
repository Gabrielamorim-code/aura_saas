'use client'

import { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { PageHeader } from '@/components/layouts/page-header'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Plus, Tag, ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { SafeDate } from '@/components/safe-format'

interface Cpn { id: string; code: string; type: string; value: number; validUntil: string | null; maxUses: number | null; usedCount: number; active: boolean }

export function CouponsClient({ slug, proId, coupons }: { slug: string; proId: string; coupons: Cpn[] }) {
  const [show, setShow] = useState(false)
  const [code, setCode] = useState('')
  const [type, setType] = useState('PERCENT')
  const [value, setValue] = useState(10)
  const [validUntil, setValidUntil] = useState('')
  const [maxUses, setMaxUses] = useState(50)
  const [creating, setCreating] = useState(false)
  const router = useRouter()

  async function create() {
    if (!code) { toast.error('Código obrigatório'); return }
    setCreating(true)
    try {
      const res = await fetch(`/api/tenant/${slug}/coupons`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.toUpperCase(), type, value, validUntil: validUntil || null, maxUses, professionalId: proId }),
      })
      if (res.ok) { toast.success('Cupom criado!'); setShow(false); setCode(''); router.refresh() }
      else toast.error('Erro')
    } catch { toast.error('Erro') } finally { setCreating(false) }
  }

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <Link href={`/${slug}/pro`}><Button variant="ghost" size="sm" className="gap-1"><ArrowLeft className="h-4 w-4" /> Voltar</Button></Link>
        <PageHeader title="Cupons de Desconto" description="Crie e gerencie seus cupons" actions={
          <Dialog open={show} onOpenChange={setShow}>
            <DialogTrigger asChild><Button size="sm" className="gap-1"><Plus className="h-4 w-4" /> Novo Cupom</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Criar Cupom</DialogTitle></DialogHeader>
              <div className="space-y-4 pt-2">
                <div className="space-y-2"><Label>Código</Label><Input value={code} onChange={(e: any) => setCode(e.target.value)} placeholder="BEMVINDA10" /></div>
                <div className="space-y-2">
                  <Label>Tipo</Label>
                  <Select value={type} onValueChange={setType}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PERCENT">Percentual (%)</SelectItem>
                      <SelectItem value="FIXED">Valor Fixo (R$)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2"><Label>Valor</Label><Input type="number" value={value} onChange={(e: any) => setValue(Number(e.target.value))} /></div>
                  <div className="space-y-2"><Label>Limite de uso</Label><Input type="number" value={maxUses} onChange={(e: any) => setMaxUses(Number(e.target.value))} /></div>
                </div>
                <div className="space-y-2"><Label>Validade</Label><Input type="date" value={validUntil} onChange={(e: any) => setValidUntil(e.target.value)} /></div>
                <Button className="w-full" onClick={create} loading={creating}>Criar</Button>
              </div>
            </DialogContent>
          </Dialog>
        } />
        <div className="space-y-3">
          {(coupons ?? []).map((c: Cpn) => (
            <Card key={c.id}>
              <CardContent className="flex items-center justify-between p-4">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-primary/10 p-2"><Tag className="h-4 w-4 text-primary" /></div>
                  <div>
                    <p className="font-mono font-bold">{c.code}</p>
                    <p className="text-xs text-muted-foreground">
                      {c.type === 'PERCENT' ? `${c.value}%` : `R$ ${c.value?.toFixed?.(2)}`} · {c.usedCount}/{c.maxUses ?? '∞'} usos
                      {c.validUntil && <> · Até <SafeDate date={c.validUntil} options={{ dateStyle: 'short' }} /></>}
                    </p>
                  </div>
                </div>
                <Badge variant={c.active ? 'default' : 'secondary'}>{c.active ? 'Ativo' : 'Inativo'}</Badge>
              </CardContent>
            </Card>
          ))}
          {(coupons?.length ?? 0) === 0 && <p className="text-center text-muted-foreground">Nenhum cupom</p>}
        </div>
      </div>
    </div>
  )
}
