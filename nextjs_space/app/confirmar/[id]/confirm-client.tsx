'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

interface AppointmentDetails {
  id: string
  date: string
  startTime: string
  endTime: string
  status: string
  notes: string | null
  finalPrice: number
  client: { name: string }
  professional: { name: string }
  service: { name: string; duration: number; price: number }
  tenant: { name: string; slug: string; phone: string | null }
}

const statusNames: Record<string, string> = {
  PENDING: 'Pendente de confirmação',
  CONFIRMED: 'Confirmado',
  IN_PROGRESS: 'Em atendimento',
  COMPLETED: 'Concluído',
  CANCELLED: 'Cancelado',
}

export function ConfirmClient({ appointmentId }: { appointmentId: string }) {
  const [appointment, setAppointment] = useState<AppointmentDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    async function loadAppointment() {
      try {
        const response = await fetch(`/api/public/appointments/${appointmentId}`)
        const data = await response.json()
        if (!response.ok) throw new Error(data?.error ?? 'Não foi possível carregar o agendamento')
        if (active) setAppointment(data as AppointmentDetails)
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Erro ao carregar o agendamento')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadAppointment()
    return () => {
      active = false
    }
  }, [appointmentId])

  async function respond(action: 'CONFIRM' | 'CANCEL') {
    setSaving(true)
    try {
      const response = await fetch(`/api/public/appointments/${appointmentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data?.error ?? 'Não foi possível atualizar o agendamento')
      setAppointment((current) => current ? { ...current, status: data.status } : current)
      toast.success(action === 'CONFIRM' ? 'Presença confirmada!' : 'Agendamento cancelado.')
    } catch (updateError) {
      toast.error(updateError instanceof Error ? updateError.message : 'Erro ao atualizar agendamento')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <Card className="w-full max-w-xl"><CardContent className="p-6 text-center text-muted-foreground">Carregando agendamento...</CardContent></Card>
  }

  if (error || !appointment) {
    return <Card className="w-full max-w-xl"><CardContent className="p-6 text-center text-destructive">{error ?? 'Agendamento não encontrado'}</CardContent></Card>
  }

  const dateOnly = appointment.date.slice(0, 10)
  const dateForDisplay = new Date(`${dateOnly}T12:00:00.000Z`)
  const formattedDate = dateForDisplay.toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'full',
  })
  const formattedPrice = appointment.finalPrice.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  const canConfirm = appointment.status === 'PENDING'
  const canCancel = appointment.status === 'PENDING' || appointment.status === 'CONFIRMED'

  return (
    <Card className="w-full max-w-xl">
      <CardHeader>
        <CardTitle>Detalhes do agendamento</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="rounded-md bg-muted p-3 text-center text-sm">
          Status atual: <Badge className="ml-1">{statusNames[appointment.status] ?? appointment.status}</Badge>
        </p>
        <dl className="space-y-3 text-sm">
          <div><dt className="font-semibold">Estabelecimento</dt><dd>{appointment.tenant.name}</dd></div>
          <div><dt className="font-semibold">Cliente</dt><dd>{appointment.client.name}</dd></div>
          <div><dt className="font-semibold">Profissional</dt><dd>{appointment.professional.name}</dd></div>
          <div>
            <dt className="font-semibold">Procedimento</dt>
            <dd>{appointment.service.name} · {appointment.service.duration} min</dd>
          </div>
          <div>
            <dt className="font-semibold">Data e horário</dt>
            <dd>{formattedDate} · {appointment.startTime}–{appointment.endTime} (horário de São Paulo)</dd>
          </div>
          <div><dt className="font-semibold">Valor final</dt><dd>R$ {formattedPrice}</dd></div>
          {appointment.notes && <div><dt className="font-semibold">Observações</dt><dd className="whitespace-pre-wrap">{appointment.notes}</dd></div>}
          {appointment.tenant.phone && (
            <div><dt className="font-semibold">Telefone do estabelecimento</dt><dd>{appointment.tenant.phone}</dd></div>
          )}
        </dl>
        {(canConfirm || canCancel) ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            {canConfirm && (
              <Button className="flex-1" onClick={() => respond('CONFIRM')} disabled={saving}>
                Confirmar Presença
              </Button>
            )}
            {canCancel && (
              <Button className="flex-1" variant="destructive" onClick={() => respond('CANCEL')} disabled={saving}>
                Cancelar Agendamento
              </Button>
            )}
          </div>
        ) : (
          <p className="text-center text-sm text-muted-foreground">Este agendamento não aceita mais alterações.</p>
        )}
      </CardContent>
    </Card>
  )
}
