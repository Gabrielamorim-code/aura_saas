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
import { Plus, Tag, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { SafeDate } from '@/components/safe-format'
import { parseDecimalInput } from '@/lib/number-format'
import { ProfessionalPanelShell } from '@/components/layouts/professional-panel-shell'
import { EmptyState } from '@/components/layouts/empty-state'

interface Cpn { id: string; code: string; type: string; value: number; validUntil: string | null; maxUses: number | null; usedCount: number; active: boolean; singleUsePerClient: boolean; professionalId?: string; professionalName?: string }
interface ProOption { id: string; name: string }

export function CouponsClient({ slug, proId, professionals, coupons, embedded = false }: { slug: string; proId?: string; professionals?: ProOption[]; coupons: Cpn[]; embedded?: boolean }) {
  const [show, setShow] = useState(false)
  const [code, setCode] = useState('')
  const [type, setType] = useState('PERCENT')
  const [value, setValue] = useState('10')
  const [singleUsePerClient, setSingleUsePerClient] = useState(true)
  const [validUntil, setValidUntil] = useState('')
  const [maxUses, setMaxUses] = useState(50)
  const [selectedProId, setSelectedProId] = useState(proId ?? professionals?.[0]?.id ?? '')
  const [creating, setCreating] = useState(false)
  const router = useRouter()

  async function create() {
    if (!code) { toast.error('Código obrigatório'); return }
    if (!proId && !selectedProId) { toast.error('Selecione um profissional'); return }
    const parsedValue = parseDecimalInput(value)
    if (
      !Number.isFinite(parsedValue) ||
      parsedValue <= 0 ||
      (type === 'PERCENT' && parsedValue > 100)
    ) {
      toast.error(type === 'PERCENT' ? 'Informe um desconto entre 0 e 100' : 'Informe um valor válido')
      return
    }
    setCreating(true)
    try {
      const res = await fetch(`/api/tenant/${slug}/coupons`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: code.toUpperCase(),
          type,
          value: parsedValue,
          singleUsePerClient,
          validUntil: validUntil || null,
          maxUses,
          professionalId: proId ?? selectedProId,
        }),
      })
      if (res.ok) { toast.success('Cupom criado!'); setShow(false); setCode(''); router.refresh() }
      else toast.error('Erro')
    } catch { toast.error('Erro') } finally { setCreating(false) }
  }

  async function toggle(coupon: Cpn) {
    try {
      const response = await fetch(`/api/tenant/${slug}/coupons/${coupon.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !coupon.active }),
      })
      if (!response.ok) { toast.error('Não foi possível alterar o cupom'); return }
      toast.success(coupon.active ? 'Cupom desativado' : 'Cupom ativado')
      router.refresh()
    } catch {
      toast.error('Não foi possível alterar o cupom')
    }
  }

  async function updateUsagePolicy(coupon: Cpn, singleUsePerClient: boolean) {
    try {
      const response = await fetch(`/api/tenant/${slug}/coupons/${coupon.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ singleUsePerClient }),
      })
      if (!response.ok) {
        const data = await response.json()
        toast.error(data?.error ?? 'Não foi possível atualizar a regra de uso')
        return
      }
      toast.success('Regra de uso atualizada')
      router.refresh()
    } catch {
      toast.error('Não foi possível atualizar a regra de uso')
    }
  }

  async function remove(coupon: Cpn) {
    try {
      const response = await fetch(`/api/tenant/${slug}/coupons/${coupon.id}`, { method: 'DELETE' })
      if (!response.ok) {
        const data = await response.json()
        toast.error(data?.error ?? 'Não foi possível excluir o cupom')
        return
      }
      toast.success('Cupom excluído')
      router.refresh()
    } catch {
      toast.error('Não foi possível excluir o cupom')
    }
  }

  const content = (
    <div className={embedded ? 'space-y-6' : undefined}>
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader title="Cupons de Desconto" description="Crie e gerencie seus cupons" actions={
          <Dialog open={show} onOpenChange={setShow}>
            <DialogTrigger asChild><Button size="sm" className="gap-1"><Plus className="h-4 w-4" /> Novo Cupom</Button></DialogTrigger>
            <DialogContent className="max-h-[90vh] overflow-y-auto">
              <DialogHeader><DialogTitle>Criar Cupom</DialogTitle></DialogHeader>
              <div className="space-y-4 pt-2">
                {!proId && (
                  <div className="space-y-2">
                    <Label>Profissional</Label>
                    <Select value={selectedProId} onValueChange={setSelectedProId}>
                      <SelectTrigger><SelectValue placeholder="Selecione um profissional" /></SelectTrigger>
                      <SelectContent>
                        {(professionals ?? []).map((professional) => (
                          <SelectItem key={professional.id} value={professional.id}>{professional.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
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
                <div className="space-y-2">
                  <Label>Regra de uso por cliente</Label>
                  <Select
                    value={singleUsePerClient ? 'single' : 'reusable'}
                    onValueChange={(selected) => setSingleUsePerClient(selected === 'single')}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="single">Uso único por cliente</SelectItem>
                      <SelectItem value="reusable">Reutilizável até o vencimento</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    {singleUsePerClient
                      ? 'Cada cliente pode utilizar este cupom apenas uma vez.'
                      : 'O cliente pode reutilizar o cupom em vários agendamentos até a expiração.'}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2"><Label>Valor</Label><Input type="text" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} /></div>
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
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-primary/10 p-2"><Tag className="h-4 w-4 text-primary" /></div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-mono font-bold">{c.code}</p>
                      <Badge variant="outline">{c.singleUsePerClient ? 'Uso único' : 'Reutilizável'}</Badge>
                      {c.professionalName && <Badge variant="secondary">{c.professionalName}</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {c.type === 'PERCENT' ? `${c.value}%` : `R$ ${c.value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} · {c.usedCount}/{c.maxUses ?? '∞'} usos
                      {c.validUntil && <> · Até <SafeDate date={c.validUntil} options={{ dateStyle: 'short' }} /></>}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="min-w-0">
                    <Select
                      value={c.singleUsePerClient ? 'single' : 'reusable'}
                      onValueChange={(selected) => updateUsagePolicy(c, selected === 'single')}
                    >
                      <SelectTrigger aria-label={`Regra de uso por cliente para ${c.code}`} className="w-full sm:w-48">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="single">Uso único por cliente</SelectItem>
                        <SelectItem value="reusable">Reutilizável até o vencimento</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {c.singleUsePerClient
                        ? 'Cada cliente pode utilizar este cupom apenas uma vez.'
                        : 'O cliente pode reutilizar o cupom em vários agendamentos até a expiração.'}
                    </p>
                  </div>
                  <Badge variant={c.active ? 'default' : 'secondary'}>{c.active ? 'Ativo' : 'Inativo'}</Badge>
                  <Button size="sm" variant="outline" onClick={() => toggle(c)}>{c.active ? 'Desativar' : 'Ativar'}</Button>
                  <Button size="sm" variant="ghost" aria-label="Excluir cupom" onClick={() => remove(c)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </CardContent>
            </Card>
          ))}
          {(coupons?.length ?? 0) === 0 && <EmptyState icon={<Tag className="h-6 w-6" />} title="Nenhum cupom cadastrado" description="Crie um cupom para oferecer descontos aos seus clientes." />}
        </div>
      </div>
    </div>
  )

  return embedded
    ? content
    : <ProfessionalPanelShell slug={slug} activeSection="coupons">{content}</ProfessionalPanelShell>
}
