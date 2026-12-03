'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { PageHeader } from '@/components/layouts/page-header'
import { Plus, Scissors, Clock, DollarSign } from 'lucide-react'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { parseDecimalInput } from '@/lib/number-format'
import { ProfessionalPanelShell } from '@/components/layouts/professional-panel-shell'
import { EmptyState } from '@/components/layouts/empty-state'

interface Svc { id: string; name: string; description: string; duration: number; price: number; active: boolean }

export function ServicesPage({ slug, proId, services }: { slug: string; proId: string; services: Svc[] }) {
  const [show, setShow] = useState(false)
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [dur, setDur] = useState('60')
  const [price, setPrice] = useState('100,00')
  const [creating, setCreating] = useState(false)
  const router = useRouter()

  async function create() {
    if (!name) { toast.error('Nome obrigatório'); return }
    const parsedPrice = parseDecimalInput(price)
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      toast.error('Informe um preço válido')
      return
    }
    setCreating(true)
    try {
      const res = await fetch(`/api/tenant/${slug}/services`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          description: desc,
          duration: Number(dur),
          price: parsedPrice,
          professionalId: proId,
        }),
      })
      if (res.ok) { toast.success('Serviço criado!'); setShow(false); setName(''); setDesc(''); router.refresh() }
      else toast.error('Erro')
    } catch { toast.error('Erro') } finally { setCreating(false) }
  }

  async function toggle(id: string, active: boolean) {
    try {
      const response = await fetch(`/api/tenant/${slug}/services/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !active }),
      })
      if (!response.ok) {
        toast.error('Não foi possível atualizar o serviço')
        return
      }
      toast.success(active ? 'Serviço desativado' : 'Serviço ativado')
      router.refresh()
    } catch {
      toast.error('Não foi possível atualizar o serviço')
    }
  }

  return (
    <ProfessionalPanelShell slug={slug} activeSection="services">
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader title="Meus Serviços" description="Gerencie os serviços que você oferece" actions={
          <Dialog open={show} onOpenChange={setShow}>
            <DialogTrigger asChild><Button size="sm" className="gap-1"><Plus className="h-4 w-4" /> Novo</Button></DialogTrigger>
            <DialogContent className="max-h-[90vh] overflow-y-auto">
              <DialogHeader><DialogTitle>Novo Serviço</DialogTitle></DialogHeader>
              <div className="space-y-4 pt-2">
                <div className="space-y-2"><Label>Nome</Label><Input value={name} onChange={(e: any) => setName(e.target.value)} /></div>
                <div className="space-y-2"><Label>Descrição</Label><Input value={desc} onChange={(e: any) => setDesc(e.target.value)} /></div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2"><Label>Duração (min)</Label><Input type="text" inputMode="numeric" value={dur} onChange={(e) => setDur(e.target.value)} /></div>
                  <div className="space-y-2"><Label>Preço (R$)</Label><Input type="text" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></div>
                </div>
                <Button className="w-full" onClick={create} loading={creating}>Criar Serviço</Button>
              </div>
            </DialogContent>
          </Dialog>
        } />
        <div className="space-y-3">
          {(services ?? []).map((s: Svc, i: number) => (
            <motion.div key={s.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
              <Card>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-primary/10 p-2"><Scissors className="h-4 w-4 text-primary" /></div>
                    <div>
                      <p className="font-medium">{s.name}</p>
                      <p className="text-xs text-muted-foreground flex items-center gap-2">
                        <Clock className="h-3 w-3" /> {s.duration}min · <DollarSign className="h-3 w-3" /> R$ {s.price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={s.active ? 'default' : 'secondary'}>{s.active ? 'Ativo' : 'Inativo'}</Badge>
                    <Button variant="ghost" size="sm" onClick={() => toggle(s.id, s.active)}>{s.active ? 'Desativar' : 'Ativar'}</Button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
          {(services?.length ?? 0) === 0 && <EmptyState icon={<Scissors className="h-6 w-6" />} title="Nenhum serviço cadastrado" description="Cadastre um procedimento para disponibilizá-lo aos clientes." />}
        </div>
      </div>
    </ProfessionalPanelShell>
  )
}
