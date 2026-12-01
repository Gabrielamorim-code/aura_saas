'use client'

import { useState } from 'react'
import { Copy, Link2, MessageCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export interface InviteCoupon {
  id: string
  code: string
  type: string
  value: number
  professionalId: string
}

export function InviteLinkDialog({ slug, coupons, title = 'Gerar Link de Convite' }: {
  slug: string
  coupons: InviteCoupon[]
  title?: string
}) {
  const [open, setOpen] = useState(false)
  const [couponId, setCouponId] = useState('none')
  const [link, setLink] = useState('')
  const [selectedCoupon, setSelectedCoupon] = useState<InviteCoupon | null>(null)
  const [generating, setGenerating] = useState(false)
  const [copied, setCopied] = useState(false)

  async function generate() {
    setGenerating(true)
    setCopied(false)
    try {
      const response = await fetch(`/api/tenant/${slug}/invite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ couponId: couponId === 'none' ? null : couponId }),
      })
      const data = await response.json()
      if (!response.ok) {
        toast.error(data?.error ?? 'Não foi possível gerar o convite')
        return
      }
      const chosenCoupon = coupons.find((coupon) => coupon.id === couponId) ?? null
      const inviteUrl = new URL(`/register/${data.token}`, window.location.origin)
      if (chosenCoupon) inviteUrl.searchParams.set('coupon', chosenCoupon.code)
      setSelectedCoupon(chosenCoupon)
      setLink(inviteUrl.toString())
      toast.success('Link de convite gerado!')
    } catch {
      toast.error('Erro ao gerar link de convite')
    } finally {
      setGenerating(false)
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      toast.success('Link copiado')
    } catch {
      toast.error('Não foi possível copiar o link')
    }
  }

  function sendWhatsApp() {
    const discount = selectedCoupon
      ? selectedCoupon.type === 'PERCENT'
        ? `${selectedCoupon.value}% de desconto`
        : `R$ ${selectedCoupon.value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} de desconto`
      : ''
    const couponText = selectedCoupon ? ` Use o cupom ${selectedCoupon.code} e ganhe ${discount}.` : ''
    const message = `Olá! Você está convidado(a) para se cadastrar e agendar conosco.\nLink: ${link}${couponText ? `\n${couponText.trim()}` : ''}`
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <>
      <Button onClick={() => setOpen(true)} className="gap-2"><Link2 className="h-4 w-4" />{title}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Convite para novos clientes</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Incluir Cupom de Desconto no Convite</Label>
              <Select value={couponId} onValueChange={(value) => { setCouponId(value); setLink('') }}>
                <SelectTrigger><SelectValue placeholder="Selecione um cupom" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sem cupom</SelectItem>
                  {coupons.map((coupon) => (
                    <SelectItem key={coupon.id} value={coupon.id}>
                      {coupon.code} — {coupon.type === 'PERCENT' ? `${coupon.value}%` : `R$ ${coupon.value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button className="w-full" onClick={generate} disabled={generating}>{generating ? 'Gerando...' : 'Gerar Link de Convite'}</Button>
            {link && (
              <div className="space-y-3">
                <Input readOnly value={link} aria-label="Link de cadastro do convite" />
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button variant="outline" className="flex-1" onClick={copyLink}><Copy className="mr-2 h-4 w-4" />{copied ? 'Link Copiado' : 'Copiar Link'}</Button>
                  <Button className="flex-1" onClick={sendWhatsApp}><MessageCircle className="mr-2 h-4 w-4" />Enviar pelo WhatsApp</Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
