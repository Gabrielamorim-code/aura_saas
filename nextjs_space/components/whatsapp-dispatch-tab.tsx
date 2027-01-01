'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from 'sonner'

export interface WhatsAppConfig {
  senderNumber: string | null
  provider: 'MANUAL' | 'EVOLUTION' | 'ZAPI'
  instanceName: string | null
  gatewayUrl: string | null
  hasGatewayToken: boolean
  isDemoMode: boolean
}

export interface DispatchLogRow {
  id: string
  appointmentId: string | null
  senderNumber: string | null
  recipientName: string
  recipientPhone: string
  renderedContent: string
  status: 'PENDING' | 'SENT' | 'FAILED'
  errorMessage: string | null
  scheduledAt: string
  sentAt: string | null
  createdAt: string
  whatsappLink: string
}

interface AppointmentRow {
  id: string
  clientName: string
  clientPhone: string
  proName: string
  serviceName: string
  date: string
  startTime: string
}

interface MessageRow {
  id: string
  name: string
  content: string
  professionalName: string
}

export function WhatsAppDispatchTab({
  slug,
  tenantPhone,
  appointments,
  messages,
  whatsappConfig,
  dispatchLogs,
}: {
  slug: string
  tenantPhone: string
  appointments: AppointmentRow[]
  messages: MessageRow[]
  whatsappConfig: WhatsAppConfig
  dispatchLogs: DispatchLogRow[]
}) {
  const [senderNumber, setSenderNumber] = useState(whatsappConfig.senderNumber ?? '')
  const [provider, setProvider] = useState<'MANUAL' | 'EVOLUTION' | 'ZAPI'>(whatsappConfig.provider)
  const [instanceName, setInstanceName] = useState(whatsappConfig.instanceName ?? '')
  const [gatewayUrl, setGatewayUrl] = useState(whatsappConfig.gatewayUrl ?? '')
  const [gatewayToken, setGatewayToken] = useState('')
  const [clearGatewayToken, setClearGatewayToken] = useState(false)
  const [hasGatewayToken, setHasGatewayToken] = useState(whatsappConfig.hasGatewayToken)
  const [savingConfig, setSavingConfig] = useState(false)

  const [templateId, setTemplateId] = useState('')
  const [quickFilter, setQuickFilter] = useState<'TODAY' | 'ALL'>('TODAY')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [expandedIds, setExpandedIds] = useState<string[]>([])
  const [logs, setLogs] = useState<DispatchLogRow[]>(dispatchLogs)
  const [generating, setGenerating] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [paused, setPaused] = useState(false)
  const [countdown, setCountdown] = useState(0)
  const pausedRef = useRef(false)

  useEffect(() => {
    pausedRef.current = paused
  }, [paused])

  const filteredAppointments = useMemo(() => {
    if (quickFilter === 'ALL') return appointments
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())
    return appointments.filter((appointment) => appointment.date.slice(0, 10) === today)
  }, [appointments, quickFilter])

  const template = messages.find((message) => message.id === templateId)
  const firstSelected = appointments.find((appointment) => selectedIds.includes(appointment.id))

  function renderPreview() {
    if (!template || !firstSelected) return 'Selecione um modelo e pelo menos um agendamento.'
    const date = new Date(firstSelected.date).toLocaleDateString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
    })
    return template.content
      .replaceAll('{cliente}', firstSelected.clientName)
      .replaceAll('{profissional}', firstSelected.proName)
      .replaceAll('{servico}', firstSelected.serviceName)
      .replaceAll('{data}', date)
      .replaceAll('{horario}', firstSelected.startTime)
  }

  async function saveConfig() {
    setSavingConfig(true)
    try {
      const response = await fetch(`/api/tenant/${slug}/whatsapp`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderNumber,
          provider,
          instanceName,
          gatewayUrl,
          ...(clearGatewayToken ? { clearGatewayToken: true } : gatewayToken ? { gatewayToken } : {}),
        }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error ?? 'Não foi possível salvar o WhatsApp.')
      setProvider(data.provider)
      setSenderNumber(data.senderNumber ?? '')
      setInstanceName(data.instanceName ?? '')
      setGatewayUrl(data.gatewayUrl ?? '')
      setHasGatewayToken(Boolean(data.hasGatewayToken))
      setGatewayToken('')
      setClearGatewayToken(false)
      toast.success('Configuração do WhatsApp salva!')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao salvar o WhatsApp.')
    } finally {
      setSavingConfig(false)
    }
  }

  async function refreshLogs() {
    const response = await fetch(`/api/tenant/${slug}/dispatch`)
    const data = await response.json().catch(() => null)
    if (response.ok) setLogs(data.dispatches)
  }

  async function generateQueue() {
    if (!templateId) {
      toast.error('Selecione um modelo de mensagem.')
      return
    }
    if (selectedIds.length === 0) {
      toast.error('Selecione pelo menos um agendamento.')
      return
    }
    setGenerating(true)
    try {
      const response = await fetch(`/api/tenant/${slug}/dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appointmentIds: selectedIds, templateId }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error ?? 'Não foi possível gerar a fila.')
      await refreshLogs()
      toast.success(
        `Fila gerada: ${data.queued} disparo(s), ${data.skippedWithoutPhone} ignorado(s).`,
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao gerar a fila.')
    } finally {
      setGenerating(false)
    }
  }

  async function dispatchAction(id: string, action: 'mark_sent' | 'mark_failed' | 'send_now') {
    const response = await fetch(`/api/tenant/${slug}/dispatch/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) throw new Error(data?.error ?? 'Não foi possível atualizar o disparo.')
    await refreshLogs()
  }

  async function removeDispatch(id: string) {
    const response = await fetch(`/api/tenant/${slug}/dispatch/${id}`, {
      method: 'DELETE',
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) throw new Error(data?.error ?? 'Não foi possível remover o disparo.')
    await refreshLogs()
  }

  async function processQueue() {
    if (processing) return
    setProcessing(true)
    setPaused(false)
    pausedRef.current = false
    try {
      const pending = logs
        .filter((log) => log.status === 'PENDING')
        .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
      for (const log of pending) {
        while (pausedRef.current) {
          await new Promise((resolve) => setTimeout(resolve, 300))
        }
        const waitMs = Math.max(0, new Date(log.scheduledAt).getTime() - Date.now())
        const seconds = Math.ceil(waitMs / 1000)
        setCountdown(seconds)
        if (waitMs > 0) {
          await new Promise<void>((resolve) => {
            const started = Date.now()
            const timer = window.setInterval(() => {
              if (pausedRef.current) return
              const remaining = Math.max(0, new Date(log.scheduledAt).getTime() - Date.now())
              setCountdown(Math.ceil(remaining / 1000))
              if (remaining <= 0 || Date.now() - started >= waitMs) {
                window.clearInterval(timer)
                resolve()
              }
            }, 300)
          })
        }
        if (pausedRef.current) continue
        try {
          await dispatchAction(log.id, 'send_now')
        } catch (error) {
          toast.error(error instanceof Error ? error.message : 'Falha ao processar disparo.')
        }
      }
    } finally {
      setProcessing(false)
      setPaused(false)
      setCountdown(0)
    }
  }

  function statusBadge(status: DispatchLogRow['status']) {
    if (status === 'SENT') return <Badge className="bg-green-600 text-white">SENT</Badge>
    if (status === 'FAILED') return <Badge variant="destructive">FAILED</Badge>
    return <Badge variant="secondary">PENDING</Badge>
  }

  const selectableAppointments = filteredAppointments.filter((appointment) => appointment.clientPhone)
  const allSelectableSelected =
    selectableAppointments.length > 0 &&
    selectableAppointments.every((appointment) => selectedIds.includes(appointment.id))

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Configuração de envio do salão</CardTitle>
          <CardDescription>Configure o número e o provedor usado para os disparos.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {whatsappConfig.isDemoMode && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
              Envio externo fica desativado em ambiente de demonstração.
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="sender-number">Número de envio (WhatsApp)</Label>
            <div className="flex gap-2">
              <Input
                id="sender-number"
                value={senderNumber}
                onChange={(event) => setSenderNumber(event.target.value)}
                placeholder="5511999999999"
              />
              {tenantPhone && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSenderNumber(tenantPhone)}
                >
                  Usar telefone do salão
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">Formato: 5511999999999</p>
          </div>

          <div className="space-y-2">
            <Label>Modo de envio</Label>
            <Select
              value={provider}
              onValueChange={(value: 'MANUAL' | 'EVOLUTION' | 'ZAPI') =>
                setProvider(whatsappConfig.isDemoMode ? 'MANUAL' : value)
              }
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="MANUAL">Manual assistido (wa.me)</SelectItem>
                {!whatsappConfig.isDemoMode && (
                  <>
                    <SelectItem value="EVOLUTION">Evolution API</SelectItem>
                    <SelectItem value="ZAPI">Z-API</SelectItem>
                  </>
                )}
              </SelectContent>
            </Select>
          </div>

          {provider !== 'MANUAL' && !whatsappConfig.isDemoMode && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="gateway-url">URL do gateway (https://)</Label>
                <Input
                  id="gateway-url"
                  value={gatewayUrl}
                  onChange={(event) => setGatewayUrl(event.target.value)}
                  placeholder="https://api.exemplo.com/messages"
                />
              </div>
              {provider === 'EVOLUTION' && (
                <div className="space-y-2">
                  <Label htmlFor="instance-name">Nome da instância</Label>
                  <Input
                    id="instance-name"
                    value={instanceName}
                    onChange={(event) => setInstanceName(event.target.value)}
                  />
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="gateway-token">Token da API</Label>
                <Input
                  id="gateway-token"
                  type="password"
                  value={gatewayToken}
                  onChange={(event) => {
                    setGatewayToken(event.target.value)
                    setClearGatewayToken(false)
                  }}
                  placeholder={hasGatewayToken ? 'Token salvo - mantenha em branco para preservar' : ''}
                />
                {hasGatewayToken && (
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">Token salvo</Badge>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setClearGatewayToken(true)
                        setGatewayToken('')
                      }}
                    >
                      Limpar token
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

          <Button type="button" onClick={saveConfig} loading={savingConfig}>
            Salvar configuração
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Gerar fila de disparo (teste no app)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Modelo de mensagem</Label>
              <Select value={templateId} onValueChange={setTemplateId}>
                <SelectTrigger><SelectValue placeholder="Selecione um modelo" /></SelectTrigger>
                <SelectContent>
                  {messages.map((message) => (
                    <SelectItem key={message.id} value={message.id}>{message.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Agendamentos</Label>
              <Select value={quickFilter} onValueChange={(value: 'TODAY' | 'ALL') => setQuickFilter(value)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="TODAY">Hoje</SelectItem>
                  <SelectItem value="ALL">Todos</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <Label>Agendamentos disponíveis</Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={selectableAppointments.length === 0}
              onClick={() =>
                setSelectedIds(
                  allSelectableSelected
                    ? selectedIds.filter((id) => !selectableAppointments.some((appointment) => appointment.id === id))
                    : Array.from(new Set([
                        ...selectedIds,
                        ...selectableAppointments.map((appointment) => appointment.id),
                      ])),
                )
              }
            >
              Selecionar todos
            </Button>
          </div>

          <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg border p-3">
            {filteredAppointments.map((appointment) => {
              const validPhone = Boolean(appointment.clientPhone)
              return (
                <label
                  key={appointment.id}
                  className={`flex items-start gap-3 rounded-md p-2 ${validPhone ? '' : 'opacity-60'}`}
                >
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(appointment.id)}
                    disabled={!validPhone}
                    onChange={(event) =>
                      setSelectedIds((current) =>
                        event.target.checked
                          ? [...current, appointment.id]
                          : current.filter((id) => id !== appointment.id),
                      )
                    }
                    className="mt-1"
                  />
                  <span className="text-sm">
                    <span className="block font-medium">{appointment.clientName}</span>
                    <span className="block text-muted-foreground">
                      {appointment.startTime} - {appointment.serviceName}
                      {!validPhone ? ' - telefone inválido ou ausente' : ` - ${appointment.clientPhone}`}
                    </span>
                  </span>
                </label>
              )
            })}
          </div>

          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="mb-2 text-sm font-medium">Pré-visualização</p>
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">{renderPreview()}</p>
          </div>

          <Button type="button" onClick={generateQueue} loading={generating}>
            Gerar fila de disparo
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Fila e histórico de disparos</CardTitle>
            {provider !== 'MANUAL' && !whatsappConfig.isDemoMode &&
              logs.some((log) => log.status === 'PENDING') && (
                <div className="flex gap-2">
                  {processing && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setPaused((current) => !current)}
                    >
                      {paused ? 'Retomar' : 'Pausar'}
                    </Button>
                  )}
                  <Button type="button" variant="outline" onClick={processQueue} disabled={processing}>
                    {processing ? `Processando${countdown > 0 ? ` em ${countdown}s` : ''}` : 'Processar fila com pausa'}
                  </Button>
                </div>
              )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="p-2">Cliente</th>
                  <th className="p-2">Telefone</th>
                  <th className="p-2">Mensagem</th>
                  <th className="p-2">Horário sugerido</th>
                  <th className="p-2">Status</th>
                  <th className="p-2">Ações</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} className="border-b align-top">
                    <td className="p-2">{log.recipientName}</td>
                    <td className="p-2">{log.recipientPhone}</td>
                    <td className="max-w-xs p-2">
                      <button
                        type="button"
                        className="text-left text-primary underline"
                        onClick={() =>
                          setExpandedIds((current) =>
                            current.includes(log.id)
                              ? current.filter((id) => id !== log.id)
                              : [...current, log.id],
                          )
                        }
                      >
                        {expandedIds.includes(log.id) ? 'Recolher' : 'Prévia'}
                      </button>
                      {expandedIds.includes(log.id) && (
                        <p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">
                          {log.renderedContent}
                        </p>
                      )}
                    </td>
                    <td className="p-2">
                      {new Date(log.scheduledAt).toLocaleString('pt-BR', {
                        timeZone: 'America/Sao_Paulo',
                      })}
                    </td>
                    <td className="p-2">
                      {statusBadge(log.status)}
                      {log.errorMessage && (
                        <p className="mt-1 max-w-xs text-xs text-destructive">{log.errorMessage}</p>
                      )}
                    </td>
                    <td className="p-2">
                      {log.status === 'PENDING' && (
                        <div className="flex flex-wrap gap-1">
                          <a
                            href={log.whatsappLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 items-center rounded-md border px-2"
                          >
                            Abrir WhatsApp
                          </a>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              dispatchAction(log.id, 'mark_sent').catch((error) =>
                                toast.error(error instanceof Error ? error.message : 'Erro ao marcar enviado.')
                              )
                            }
                          >
                            Marcar enviado
                          </Button>
                          {provider !== 'MANUAL' && !whatsappConfig.isDemoMode && (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() =>
                                dispatchAction(log.id, 'send_now').catch((error) =>
                                  toast.error(error instanceof Error ? error.message : 'Erro ao enviar.')
                                )
                              }
                            >
                              Enviar agora
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            onClick={() =>
                              removeDispatch(log.id).catch((error) =>
                                toast.error(error instanceof Error ? error.message : 'Erro ao remover.')
                              )
                            }
                          >
                            Remover
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
