'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ThemeToggle } from '@/components/theme-toggle'
import { PageHeader } from '@/components/layouts/page-header'
import { CalendarTimePicker } from '@/components/calendar-time-picker'
import { CalendarDays, Sparkles, LogOut, Scissors, Clock, Star, Zap, User } from 'lucide-react'
import { signOut } from 'next-auth/react'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { SafeDate } from '@/components/safe-format'
import Link from 'next/link'

interface Appt { id: string; proName: string; serviceName: string; date: string; startTime: string; status?: string }
interface Svc { id: string; name: string; duration: number; price: number }
interface Pro { id: string; name: string; services: Svc[] }

export function ClientHome({ slug, tenantName, upcoming, past, lastProId, lastProName, professionals }: {
  slug: string; tenantName: string; upcoming: Appt[]; past: Appt[]; lastProId: string | null; lastProName: string | null; professionals: Pro[]
}) {
  const [step, setStep] = useState<'idle' | 'pro' | 'service' | 'date' | 'confirm'>('idle')
  const [selPro, setSelPro] = useState<string>(lastProId ?? '')
  const [selService, setSelService] = useState('')
  const [selDate, setSelDate] = useState('')
  const [selTime, setSelTime] = useState('')
  const [booking, setBooking] = useState(false)
  const router = useRouter()

  const selectedPro = professionals?.find((p: Pro) => p.id === selPro)
  const selectedService = selectedPro?.services?.find((s: Svc) => s.id === selService)

  const statusLabel: Record<string, string> = { PENDING: 'Pendente', CONFIRMED: 'Confirmado' }

  function startBooking(proId?: string) {
    if (proId) { setSelPro(proId); setStep('service') }
    else setStep('pro')
  }

  async function confirmBooking() {
    if (!selPro || !selService || !selDate || !selTime) { toast.error('Preencha todos os campos'); return }
    setBooking(true)
    try {
      const res = await fetch(`/api/tenant/${slug}/appointments`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ professionalId: selPro, serviceId: selService, date: selDate, startTime: selTime }),
      })
      if (res.ok) { toast.success('Agendamento realizado!'); setStep('idle'); router.refresh() }
      else { const d = await res.json(); toast.error(d?.error ?? 'Erro') }
    } catch { toast.error('Erro ao agendar') } finally { setBooking(false) }
  }

  async function cancelAppt(id: string) {
    try {
      await fetch(`/api/tenant/${slug}/appointments/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'CANCELLED' }),
      })
      toast.success('Agendamento cancelado')
      router.refresh()
    } catch { toast.error('Erro') }
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            <span className="font-display text-lg font-bold">{tenantName}</span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link href={`/${slug}/cliente/perfil`}><Button variant="ghost" size="icon"><User className="h-4 w-4" /></Button></Link>
            <Button variant="ghost" size="sm" onClick={() => signOut({ redirectTo: '/' })}><LogOut className="h-4 w-4" /></Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-3xl p-4 space-y-6">
        <PageHeader title={`Bem-vindo(a) ao ${tenantName}`} description="Agende seus horários de forma rápida e fácil" />

        {/* Booking section */}
        {step === 'idle' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <Card className="border-primary/30 bg-gradient-to-br from-primary/5 to-transparent">
              <CardContent className="p-6 space-y-4">
                <h3 className="font-display text-xl font-bold">Agendar Horário</h3>
                <div className="flex flex-wrap gap-3">
                  {lastProId && lastProName && (
                    <Button onClick={() => startBooking(lastProId)} className="gap-2">
                      <Star className="h-4 w-4" /> Agendar com {lastProName}
                    </Button>
                  )}
                  <Button variant="outline" onClick={() => startBooking()} className="gap-2">
                    <Scissors className="h-4 w-4" /> Escolher profissional
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Step: Choose pro */}
        {step === 'pro' && (
          <Card>
            <CardHeader><CardTitle>Escolha o Profissional</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {(professionals ?? []).map((p: Pro) => (
                <Button key={p.id} variant={selPro === p.id ? 'default' : 'outline'} className="w-full justify-start gap-2" onClick={() => { setSelPro(p.id); setStep('service') }}>
                  <Scissors className="h-4 w-4" /> {p.name}
                  {p.id === lastProId && <Badge variant="secondary" className="ml-auto">Recomendado</Badge>}
                </Button>
              ))}
              <Button variant="ghost" onClick={() => setStep('idle')}>Cancelar</Button>
            </CardContent>
          </Card>
        )}

        {/* Step: Choose service */}
        {step === 'service' && selectedPro && (
          <Card>
            <CardHeader><CardTitle>Escolha o Serviço com {selectedPro.name}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {(selectedPro.services ?? []).map((s: Svc) => (
                <Button key={s.id} variant={selService === s.id ? 'default' : 'outline'} className="w-full justify-between" onClick={() => { setSelService(s.id); setStep('date') }}>
                  <span className="flex items-center gap-2"><Scissors className="h-4 w-4" /> {s.name}</span>
                  <span className="text-xs"><Clock className="mr-1 inline h-3 w-3" />{s.duration}min · R$ {s.price?.toFixed?.(2)}</span>
                </Button>
              ))}
              <Button variant="ghost" onClick={() => setStep('pro')}>Voltar</Button>
            </CardContent>
          </Card>
        )}

        {/* Step: Choose date/time */}
        {step === 'date' && selectedPro && selectedService && (
          <Card>
            <CardHeader>
              <CardTitle>Escolha a Data e o Horário</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <Label>1. Selecione a Data do Atendimento</Label>
                <Input
                  type="date"
                  value={selDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={(e: any) => setSelDate(e.target.value)}
                />
              </div>

              {selDate && (
                <div className="pt-2">
                  <CalendarTimePicker
                    slug={slug}
                    professionalId={selectedPro.id}
                    durationMinutes={selectedService.duration || 60}
                    selectedDate={selDate}
                    selectedTime={selTime}
                    onSelectTime={setSelTime}
                  />
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <Button onClick={() => setStep('confirm')} disabled={!selDate || !selTime}>
                  Continuar
                </Button>
                <Button variant="ghost" onClick={() => setStep('service')}>
                  Voltar
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Step: Confirm */}
        {step === 'confirm' && (
          <Card className="border-primary/30">
            <CardHeader><CardTitle>Confirmar Agendamento</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p><strong>Profissional:</strong> {selectedPro?.name}</p>
              <p><strong>Serviço:</strong> {selectedService?.name} ({selectedService?.duration}min)</p>
              <p><strong>Data:</strong> {selDate}</p>
              <p><strong>Horário:</strong> {selTime}</p>
              <p><strong>Valor:</strong> R$ {selectedService?.price?.toFixed?.(2)}</p>
              <div className="flex gap-2 pt-2">
                <Button onClick={confirmBooking} loading={booking} className="gap-2"><CalendarDays className="h-4 w-4" /> Confirmar Agendamento</Button>
                <Button variant="ghost" onClick={() => setStep('date')}>Voltar</Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Upcoming */}
        <Card>
          <CardHeader><CardTitle>Próximos Agendamentos</CardTitle></CardHeader>
          <CardContent>
            {(upcoming?.length ?? 0) === 0 ? <p className="text-sm text-muted-foreground">Nenhum agendamento próximo</p> : (
              <div className="space-y-3">
                {(upcoming ?? []).map((a: Appt) => (
                  <div key={a.id} className="flex items-center justify-between rounded-lg bg-muted/50 p-3">
                    <div>
                      <p className="font-medium">{a.serviceName}</p>
                      <p className="text-xs text-muted-foreground">{a.proName} · <SafeDate date={a.date} options={{ dateStyle: 'short' }} /> {a.startTime}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">{statusLabel[a.status ?? ''] ?? a.status}</Badge>
                      <Button variant="ghost" size="sm" className="text-destructive" onClick={() => cancelAppt(a.id)}>Cancelar</Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* History */}
        <Card>
          <CardHeader><CardTitle>Histórico</CardTitle></CardHeader>
          <CardContent>
            {(past?.length ?? 0) === 0 ? <p className="text-sm text-muted-foreground">Nenhum histórico</p> : (
              <div className="space-y-3">
                {(past ?? []).map((a: Appt) => (
                  <div key={a.id} className="rounded-lg bg-muted/50 p-3">
                    <p className="font-medium">{a.serviceName}</p>
                    <p className="text-xs text-muted-foreground">{a.proName} · <SafeDate date={a.date} options={{ dateStyle: 'short' }} /> {a.startTime}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
