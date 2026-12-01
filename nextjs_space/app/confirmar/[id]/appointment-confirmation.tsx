'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

interface ConfirmationDetails {
  id: string
  tenantName: string
  professionalName: string
  serviceName: string
  date: string
  startTime: string
  endTime: string
  price: number
  couponCode: string | null
  discount: number
  status: string
}

const statusNames: Record<string, string> = {
  PENDING: 'Pendente de confirmação',
  CONFIRMED: 'Confirmado',
  IN_PROGRESS: 'Em atendimento',
  COMPLETED: 'Concluído',
  CANCELLED: 'Cancelado',
}

export function AppointmentConfirmation({ appointment }: { appointment: ConfirmationDetails }) {
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState(appointment.status)
  const router = useRouter()

  async function updateStatus(nextStatus: 'CONFIRMED' | 'CANCELLED') {
    setSaving(true)
    try {
      const response = await fetch(`/api/appointments/${appointment.id}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      })
      const result = await response.json()
      if (!response.ok) {
        toast.error(result?.error ?? 'Não foi possível atualizar o agendamento')
        router.refresh()
        return
      }
      setStatus(result.status)
      toast.success(nextStatus === 'CONFIRMED' ? 'Agendamento confirmado!' : 'Agendamento cancelado.')
    } catch {
      toast.error('Erro ao atualizar agendamento')
    } finally {
      setSaving(false)
    }
  }

  const canRespond = status === 'PENDING'
  const total = Math.max(0, appointment.price - appointment.discount)

  return (
    <Card>
      <CardHeader><CardTitle>Detalhes do agendamento</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2 text-sm">
          <p><strong>Estabelecimento:</strong> {appointment.tenantName}</p>
          <p><strong>Profissional:</strong> {appointment.professionalName}</p>
          <p><strong>Procedimento:</strong> {appointment.serviceName}</p>
          <p><strong>Data:</strong> {new Date(appointment.date).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</p>
          <p><strong>Horário:</strong> {appointment.startTime} - {appointment.endTime}</p>
          <p><strong>Valor:</strong> R$ {total.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
          {appointment.couponCode && <p><strong>Cupom:</strong> {appointment.couponCode}</p>}
          {appointment.discount > 0 && <p><strong>Desconto:</strong> R$ {appointment.discount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>}
          <p className="flex items-center gap-2"><strong>Status:</strong> <Badge>{statusNames[status] ?? status}</Badge></p>
        </div>
        {canRespond ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button className="flex-1" onClick={() => updateStatus('CONFIRMED')} disabled={saving}>Confirmar Agendamento</Button>
            <Button className="flex-1" variant="destructive" onClick={() => updateStatus('CANCELLED')} disabled={saving}>Cancelar Agendamento</Button>
          </div>
        ) : <p className="text-sm text-muted-foreground">Este agendamento já foi respondido.</p>}
      </CardContent>
    </Card>
  )
}
