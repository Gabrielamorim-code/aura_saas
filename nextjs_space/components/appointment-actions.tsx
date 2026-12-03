'use client'

import { useState } from 'react'
import Link from 'next/link'
import { FileText, MessageCircle, Play, CheckCircle2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { DEFAULT_APPOINTMENT_CONFIRMATION_MESSAGE, buildAppointmentConfirmationMessage } from '@/lib/appointment-confirmation'
import { formatProfessionalMessage } from '@/lib/professional-message-format'

interface RecordItem {
  id: string
  procedure: string
  notes: string | null
  createdAt: string
  professionalName: string
}

interface AppointmentActionData {
  id: string
  clientId: string
  clientName: string
  clientPhone: string
  serviceName: string
  couponCode?: string | null
  date: string
  startTime: string
  status: string
  notes: string | null
}

interface ProfessionalMessageOption {
  id: string
  name: string
  content: string
}

const defaultMessageId = '__default_confirmation__'

export function AppointmentActions({ slug, professionalId, professionalName, appointment, confirmationMessage }: {
  slug: string
  professionalId: string
  professionalName: string
  appointment: AppointmentActionData
  confirmationMessage?: string | null
}) {
  const [recordDialog, setRecordDialog] = useState(false)
  const [completeDialog, setCompleteDialog] = useState(false)
  const [whatsAppDialog, setWhatsAppDialog] = useState(false)
  const [messageOptions, setMessageOptions] = useState<ProfessionalMessageOption[]>([])
  const [selectedMessageId, setSelectedMessageId] = useState(defaultMessageId)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [messageLoadError, setMessageLoadError] = useState('')
  const [records, setRecords] = useState<RecordItem[]>([])
  const [procedure, setProcedure] = useState(appointment.serviceName)
  const [notes, setNotes] = useState(appointment.notes ?? '')
  const [loading, setLoading] = useState(false)

  async function changeStatus(status: 'IN_PROGRESS' | 'COMPLETED', notesValue?: string) {
    const response = await fetch(`/api/tenant/${slug}/appointments/${appointment.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, ...(notesValue !== undefined ? { notes: notesValue } : {}) }),
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data?.error ?? 'Não foi possível atualizar o agendamento')
  }

  async function startAppointment() {
    try {
      await changeStatus('IN_PROGRESS')
      toast.success('Atendimento iniciado')
      window.location.reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao iniciar atendimento')
    }
  }

  async function completeAppointment() {
    setLoading(true)
    try {
      await changeStatus('COMPLETED', notes)
      toast.success('Atendimento encerrado')
      setCompleteDialog(false)
      window.location.reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao encerrar atendimento')
    } finally {
      setLoading(false)
    }
  }

  async function openRecords() {
    setRecordDialog(true)
    try {
      const response = await fetch(`/api/tenant/${slug}/clients/${appointment.clientId}/records`)
      const data = await response.json()
      if (!response.ok) throw new Error(data?.error ?? 'Não foi possível carregar o prontuário')
      setRecords(data)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao carregar prontuário')
    }
  }

  async function saveRecord() {
    if (!procedure.trim()) {
      toast.error('Informe o procedimento ou evolução')
      return
    }
    setLoading(true)
    try {
      const response = await fetch(`/api/tenant/${slug}/clients/${appointment.clientId}/records`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ procedure, notes, professionalId }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data?.error ?? 'Não foi possível salvar o prontuário')
      setRecords((current) => [data, ...current])
      setProcedure('')
      setNotes('')
      toast.success('Registro adicionado ao prontuário')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao salvar prontuário')
    } finally {
      setLoading(false)
    }
  }

  async function openWhatsAppDialog() {
    setWhatsAppDialog(true)
    setLoadingMessages(true)
    setMessageLoadError('')
    try {
      const query = new URLSearchParams({ professionalId })
      const response = await fetch(`/api/tenant/${slug}/professional-messages?${query}`)
      const data = await response.json()
      if (!response.ok) throw new Error(data?.error ?? 'Não foi possível carregar as mensagens')
      if (!Array.isArray(data)) throw new Error('A resposta das mensagens é inválida')
      setMessageOptions(data as ProfessionalMessageOption[])
      setSelectedMessageId(data[0]?.id ?? defaultMessageId)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erro ao carregar as mensagens'
      setMessageLoadError(message)
      toast.error(message)
    } finally {
      setLoadingMessages(false)
    }
  }

  function getSelectedMessage(confirmationLink: string) {
    const values = {
      clientName: appointment.clientName,
      serviceName: appointment.serviceName,
      couponCode: appointment.couponCode ?? null,
      date: appointment.date,
      startTime: appointment.startTime,
      confirmationLink,
    }
    if (selectedMessageId === defaultMessageId) {
      return buildAppointmentConfirmationMessage(
        confirmationMessage || DEFAULT_APPOINTMENT_CONFIRMATION_MESSAGE,
        values,
      )
    }
    const selected = messageOptions.find((message) => message.id === selectedMessageId)
    return selected
      ? formatProfessionalMessage(selected.content, {
          clientName: appointment.clientName,
          professionalName,
          serviceName: appointment.serviceName,
          date: appointment.date,
          startTime: appointment.startTime,
        })
      : ''
  }

  function whatsapp() {
    const message = getSelectedMessage(`${window.location.origin}/confirmar/${appointment.id}`)
    if (!message) {
      toast.error('Selecione uma mensagem para continuar.')
      return
    }
    const digits = (appointment.clientPhone || '').replace(/\D/g, '')
    const phoneWithDdi = digits.length === 10 || digits.length === 11
      ? `55${digits}`
      : digits.startsWith('55') && (digits.length === 12 || digits.length === 13)
        ? digits
        : ''
    const encodedMessage = encodeURIComponent(message)
    const url = phoneWithDdi
      ? `https://wa.me/${phoneWithDdi}?text=${encodedMessage}`
      : `https://api.whatsapp.com/send?text=${encodedMessage}`
    window.open(url, '_blank', 'noopener,noreferrer')
    setWhatsAppDialog(false)
    if (!phoneWithDdi) {
      toast.info('O WhatsApp foi aberto para você selecionar o contato manualmente.')
    }
  }

  const canStart = appointment.status === 'PENDING' || appointment.status === 'CONFIRMED'
  const canFinish = appointment.status === 'IN_PROGRESS'

  return (
    <div className="flex flex-wrap gap-1">
      <Button size="sm" variant="outline" title="WhatsApp" aria-label="Selecionar mensagem para enviar pelo WhatsApp" className="gap-1.5" onClick={openWhatsAppDialog}>
        <MessageCircle className="h-4 w-4" />
        <span>WhatsApp</span>
      </Button>
      {canStart && <Button size="sm" variant="outline" onClick={startAppointment}><Play className="mr-1 h-4 w-4" />Iniciar Atendimento</Button>}
      {canFinish && <Button size="sm" onClick={() => setCompleteDialog(true)}><CheckCircle2 className="mr-1 h-4 w-4" />Encerrar Atendimento</Button>}
      <Button size="sm" variant="ghost" aria-label="Abrir prontuário" onClick={openRecords}><FileText className="h-4 w-4" /></Button>

      <Dialog open={whatsAppDialog} onOpenChange={setWhatsAppDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enviar mensagem pelo WhatsApp</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {loadingMessages ? (
              <p className="text-sm text-muted-foreground">Carregando mensagens cadastradas...</p>
            ) : messageLoadError ? (
              <p className="text-sm text-destructive">{messageLoadError}</p>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor={`whatsapp-template-${appointment.id}`}>Mensagem</Label>
                  <Select value={selectedMessageId} onValueChange={setSelectedMessageId}>
                    <SelectTrigger id={`whatsapp-template-${appointment.id}`}>
                      <SelectValue placeholder="Selecione uma mensagem" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={defaultMessageId}>Padrão de confirmação</SelectItem>
                      {messageOptions.map((option) => (
                        <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`whatsapp-preview-${appointment.id}`}>Prévia preenchida</Label>
                  <Textarea
                    id={`whatsapp-preview-${appointment.id}`}
                    value={getSelectedMessage(`/confirmar/${appointment.id}`)}
                    readOnly
                    rows={6}
                  />
                </div>
                {!messageOptions.length && (
                  <p className="text-sm text-muted-foreground">
                    Nenhuma mensagem personalizada cadastrada. Você ainda pode usar a mensagem padrão ou{' '}
                    <Link className="text-primary underline" href={`/${slug}/pro/messages`} onClick={() => setWhatsAppDialog(false)}>
                      cadastrar uma mensagem
                    </Link>.
                  </p>
                )}
              </>
            )}
            <Button className="w-full" onClick={whatsapp} disabled={loadingMessages || !!messageLoadError}>
              Abrir WhatsApp
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={completeDialog} onOpenChange={setCompleteDialog}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Encerrar atendimento</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2"><Label>Observações do atendimento</Label><textarea className="min-h-24 w-full rounded-md border bg-background px-3 py-2 text-sm" value={notes} onChange={(event) => setNotes(event.target.value)} /></div>
            <Button className="w-full" onClick={completeAppointment} disabled={loading}>{loading ? 'Salvando...' : 'Concluir atendimento'}</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={recordDialog} onOpenChange={setRecordDialog}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Prontuário de {appointment.clientName}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2"><Label>Procedimento / evolução</Label><Input value={procedure} onChange={(event) => setProcedure(event.target.value)} /></div>
            <div className="space-y-2"><Label>Observações</Label><textarea className="min-h-20 w-full rounded-md border bg-background px-3 py-2 text-sm" value={notes} onChange={(event) => setNotes(event.target.value)} /></div>
            <Button className="w-full" onClick={saveRecord} disabled={loading}>{loading ? 'Salvando...' : 'Adicionar registro'}</Button>
            <div className="space-y-3 border-t pt-3">
              {records.map((record) => (
                <div key={record.id} className="rounded-md bg-muted/50 p-3 text-sm">
                  <p className="font-medium">{record.procedure}</p>
                  {record.notes && <p className="mt-1 text-muted-foreground">{record.notes}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">{record.professionalName} · {new Date(record.createdAt).toLocaleDateString('pt-BR')}</p>
                </div>
              ))}
              {!records.length && <p className="text-sm text-muted-foreground">Nenhum registro anterior.</p>}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
