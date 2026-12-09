'use client'

import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PageHeader } from '@/components/layouts/page-header'
import { CalendarTimePicker } from '@/components/calendar-time-picker'
import {
  AllProfessionalsTimePicker,
  type ServiceProfessionalOffer,
} from '@/components/all-professionals-time-picker'
import { CalendarDays, LogOut, Scissors, Clock, Star, User } from 'lucide-react'
import { BrandLogo } from '@/components/brand-logo'
import { signOut } from 'next-auth/react'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { SafeDate } from '@/components/safe-format'
import Link from 'next/link'
import { getSaoPauloDateTime } from '@/lib/sao-paulo-time'

interface Appt { id: string; proName: string; serviceName: string; date: string; startTime: string; status?: string }
interface Svc { id: string; name: string; duration: number; price: number }
interface Pro { id: string; name: string; services: Svc[] }
interface AppliedCoupon { id: string; code: string; type: 'PERCENT' | 'FIXED'; value: number }

interface GroupedServiceOption {
  key: string
  name: string
  offers: ServiceProfessionalOffer[]
  minDuration: number
  maxDuration: number
  minPrice: number
  maxPrice: number
}

type BookingStep = 'idle' | 'pro' | 'service' | 'date' | 'by-time-service' | 'by-time-date' | 'confirm'

export function ClientHome({ slug, clientId, demoPreview = false, tenantName, upcoming, past, lastProId, lastProName, professionals }: {
  slug: string; clientId: string; demoPreview?: boolean; tenantName: string; upcoming: Appt[]; past: Appt[]; lastProId: string | null; lastProName: string | null; professionals: Pro[]
}) {
  const [upcomingAppointments, setUpcomingAppointments] = useState(upcoming)
  const [bookingMode, setBookingMode] = useState<'by-pro' | 'by-time'>('by-pro')
  const [step, setStep] = useState<BookingStep>('idle')
  const [selPro, setSelPro] = useState<string>(() => {
    const remembered = professionals.find((professional) => professional.id === lastProId && professional.services.length > 0)
    return remembered?.id ?? professionals.find((professional) => professional.services.length > 0)?.id ?? ''
  })
  const [selService, setSelService] = useState('')
  const [selectedServiceKey, setSelectedServiceKey] = useState('')
  const [selDate, setSelDate] = useState('')
  const [selTime, setSelTime] = useState('')
  const [booking, setBooking] = useState(false)
  const [couponCode, setCouponCode] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null)
  const [couponLoading, setCouponLoading] = useState(false)
  const [couponError, setCouponError] = useState<string | null>(null)
  const [notes, setNotes] = useState('')
  const [today, setToday] = useState(() => getSaoPauloDateTime().date)
  const [signingOut, setSigningOut] = useState(false)
  const router = useRouter()

  const groupedServices = useMemo<GroupedServiceOption[]>(() => {
    const map = new Map<string, GroupedServiceOption>()

    for (const pro of professionals ?? []) {
      for (const svc of pro.services ?? []) {
        const key = svc.name.trim().toLowerCase()
        const offer: ServiceProfessionalOffer = {
          proId: pro.id,
          proName: pro.name,
          serviceId: svc.id,
          serviceName: svc.name,
          duration: svc.duration,
          price: svc.price,
        }

        const existing = map.get(key)
        if (existing) {
          existing.offers.push(offer)
          existing.minDuration = Math.min(existing.minDuration, svc.duration)
          existing.maxDuration = Math.max(existing.maxDuration, svc.duration)
          existing.minPrice = Math.min(existing.minPrice, svc.price)
          existing.maxPrice = Math.max(existing.maxPrice, svc.price)
        } else {
          map.set(key, {
            key,
            name: svc.name.trim(),
            offers: [offer],
            minDuration: svc.duration,
            maxDuration: svc.duration,
            minPrice: svc.price,
            maxPrice: svc.price,
          })
        }
      }
    }

    return Array.from(map.values())
  }, [professionals])

  const selectedServiceGroup = useMemo(
    () => groupedServices.find((group) => group.key === selectedServiceKey) ?? null,
    [groupedServices, selectedServiceKey],
  )

  const hasActiveServices = groupedServices.length > 0
  const selectedPro = professionals?.find((p: Pro) => p.id === selPro)
  const selectedService = selectedPro?.services?.find((s: Svc) => s.id === selService)
  const discount = selectedService && appliedCoupon
    ? Math.min(selectedService.price, appliedCoupon.type === 'PERCENT' ? selectedService.price * appliedCoupon.value / 100 : appliedCoupon.value)
    : 0
  const finalPrice = Math.max(0, (selectedService?.price ?? 0) - discount)

  useEffect(() => {
    if (bookingMode !== 'by-pro') return
    if (!selectedPro || selectedPro.services.length === 0) {
      const firstWithServices = professionals.find((professional) => professional.services.length > 0)
      setSelPro(firstWithServices?.id ?? '')
      setSelService('')
    }
  }, [bookingMode, professionals, selectedPro])

  useEffect(() => {
    const updateToday = () => setToday(getSaoPauloDateTime().date)
    const intervalId = window.setInterval(updateToday, 60_000)
    return () => window.clearInterval(intervalId)
  }, [])

  useEffect(() => {
    if (selDate && selDate < today) {
      setSelDate('')
      setSelTime('')
    }
  }, [selDate, today])

  const statusLabel: Record<string, string> = { PENDING: 'Pendente de confirmação', CONFIRMED: 'Confirmado', IN_PROGRESS: 'Em atendimento', COMPLETED: 'Concluído', CANCELLED: 'Cancelado' }

  async function handleSignOut() {
    if (signingOut) return
    setSigningOut(true)
    try {
      await signOut({ redirect: false })
      window.location.replace('/login')
    } catch (error) {
      console.error('Sign out error:', error)
      toast.error('Não foi possível encerrar a sessão. Tente novamente.')
      setSigningOut(false)
    }
  }

  useEffect(() => {
    setUpcomingAppointments(upcoming)
  }, [upcoming])

  function startBookingWithPro(proId: string) {
    setBookingMode('by-pro')
    setAppliedCoupon(null)
    setCouponCode('')
    setCouponError(null)
    setSelService('')
    setSelectedServiceKey('')
    setSelDate('')
    setSelTime('')

    if (professionals.some((professional) => professional.id === proId && professional.services.length > 0)) {
      setSelPro(proId)
      setStep('service')
    } else {
      setStep('pro')
    }
  }

  function startBookingByTime() {
    setBookingMode('by-time')
    setSelPro('')
    setSelService('')
    setSelectedServiceKey('')
    setSelDate('')
    setSelTime('')
    setAppliedCoupon(null)
    setCouponCode('')
    setCouponError(null)
    setStep('by-time-service')
  }

  async function applyCoupon() {
    if (!couponCode.trim() || !selectedPro) {
      setCouponError('Informe um código de cupom')
      toast.error('Informe um código de cupom')
      return
    }
    setCouponError(null)
    setCouponLoading(true)
    try {
      const response = await fetch(`/api/tenant/${slug}/coupons?code=${encodeURIComponent(couponCode.trim())}&professionalId=${selectedPro.id}`)
      const data = await response.json()
      if (!response.ok) {
        setAppliedCoupon(null)
        const message = data?.error ?? 'Cupom inválido ou expirado'
        setCouponError(message)
        toast.error(message)
        return
      }
      setAppliedCoupon(data)
      setCouponError(null)
      toast.success(`Cupom ${data.code} aplicado!`)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Não foi possível validar o cupom'
      setCouponError(message)
      toast.error(message)
    } finally {
      setCouponLoading(false)
    }
  }

  async function confirmBooking() {
    if (!selPro || !selService || !selDate || !selTime) { toast.error('Preencha todos os campos'); return }
    setBooking(true)
    try {
      const res = await fetch(`/api/tenant/${slug}/appointments`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          professionalId: selPro,
          serviceId: selService,
          clientId,
          date: selDate,
          startTime: selTime,
          couponId: appliedCoupon?.id,
          notes: notes.trim() || undefined,
        }),
      })
      if (res.ok) {
        const created = await res.json()
        const nextAppointment: Appt = {
          id: created.id,
          proName: created.professional?.name ?? selectedPro?.name ?? '',
          serviceName: created.service?.name ?? selectedService?.name ?? '',
          date: created.date,
          startTime: created.startTime,
          status: created.status,
        }
        setUpcomingAppointments((current) => [...current, nextAppointment].sort(
          (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
        ))
        toast.success('Agendamento enviado! Aguarde a confirmação do profissional.')
        setStep('idle')
        setCouponCode('')
        setAppliedCoupon(null)
        setNotes('')
        router.refresh()
      }
      else {
        const d = await res.json()
        const message = d?.error ?? 'Erro'
        if (typeof message === 'string' && message.toLowerCase().includes('cupom')) setCouponError(message)
        toast.error(message)
      }
    } catch { toast.error('Erro ao agendar') } finally { setBooking(false) }
  }

  async function cancelAppt(id: string) {
    try {
      const response = await fetch(`/api/tenant/${slug}/appointments/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'CANCELLED' }),
      })
      if (!response.ok) {
        const data = await response.json()
        toast.error(data?.error ?? 'Não foi possível cancelar o agendamento')
        return
      }
      setUpcomingAppointments((current) => current.filter((appointment) => appointment.id !== id))
      toast.success('Agendamento cancelado')
      router.refresh()
    } catch { toast.error('Erro') }
  }

  async function confirmAppt(id: string) {
    try {
      const response = await fetch(`/api/tenant/${slug}/appointments/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'CONFIRMED' }),
      })
      if (!response.ok) {
        const data = await response.json()
        toast.error(data?.error ?? 'Não foi possível confirmar o agendamento')
        return
      }
      setUpcomingAppointments((current) => current.map((appointment) => (
        appointment.id === id ? { ...appointment, status: 'CONFIRMED' } : appointment
      )))
      toast.success('Agendamento confirmado')
      router.refresh()
    } catch { toast.error('Erro ao confirmar o agendamento') }
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-border/50 bg-background/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <BrandLogo size="sm" />
            <span className="font-display text-lg font-bold">{tenantName}</span>
          </div>
          <div className="flex items-center gap-2">
            {!demoPreview && <Link href={`/${slug}/cliente/perfil`}><Button variant="ghost" size="icon"><User className="h-4 w-4" /></Button></Link>}
            <Button variant="ghost" size="sm" onClick={handleSignOut} disabled={signingOut} aria-label="Sair">
              <LogOut className="h-4 w-4" />
            </Button>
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
                  {lastProId && lastProName && professionals.some((professional) => professional.id === lastProId && professional.services.length > 0) && (
                    <Button onClick={() => startBookingWithPro(lastProId)} className="gap-2">
                      <Star className="h-4 w-4" /> Agendar com {lastProName}
                    </Button>
                  )}
                  <Button variant="outline" onClick={startBookingByTime} className="gap-2" disabled={!hasActiveServices}>
                    <Clock className="h-4 w-4" /> Escolher horário
                  </Button>
                </div>
                {!hasActiveServices && (
                  <p className="text-sm text-muted-foreground">Ainda não há profissionais com serviços ativos para agendar.</p>
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Fluxo "Escolher horário" — Passo 1: Escolher o Serviço */}
        {step === 'by-time-service' && (
          <Card>
            <CardHeader>
              <CardTitle>Escolha o Serviço</CardTitle>
              <p className="text-xs text-muted-foreground">
                Selecione o procedimento para consultarmos os horários livres conforme a duração dele.
              </p>
            </CardHeader>
            <CardContent className="space-y-3">
              {groupedServices.map((group) => {
                const durationLabel =
                  group.minDuration === group.maxDuration
                    ? `${group.minDuration}min`
                    : `${group.minDuration}–${group.maxDuration}min`
                const priceLabel =
                  group.minPrice === group.maxPrice
                    ? `R$ ${group.minPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                    : `a partir de R$ ${group.minPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

                return (
                  <Button
                    key={group.key}
                    variant={selectedServiceKey === group.key ? 'default' : 'outline'}
                    className="w-full justify-between"
                    onClick={() => {
                      setSelectedServiceKey(group.key)
                      setSelDate('')
                      setSelTime('')
                      setSelPro('')
                      setSelService('')
                      setAppliedCoupon(null)
                      setCouponCode('')
                      setCouponError(null)
                      setStep('by-time-date')
                    }}
                  >
                    <span className="flex items-center gap-2">
                      <Scissors className="h-4 w-4" /> {group.name}
                    </span>
                    <span className="text-xs">
                      <Clock className="mr-1 inline h-3 w-3" />
                      {durationLabel} · {priceLabel}
                    </span>
                  </Button>
                )
              })}
              <Button variant="ghost" onClick={() => setStep('idle')}>
                Cancelar
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Fluxo "Escolher horário" — Passo 2: Data e Horário entre todos os profissionais que realizam o serviço */}
        {step === 'by-time-date' && selectedServiceGroup && (
          <Card>
            <CardHeader>
              <CardTitle>Escolha a Data e o Horário</CardTitle>
              <p className="text-xs text-muted-foreground">
                Serviço selecionado: <strong>{selectedServiceGroup.name}</strong>
              </p>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <Label>1. Selecione a Data do Atendimento</Label>
                <Input
                  type="date"
                  value={selDate}
                  min={today}
                  onChange={(e) => {
                    setSelDate(e.target.value)
                    setSelTime('')
                    setSelPro('')
                    setSelService('')
                    setAppliedCoupon(null)
                    setCouponCode('')
                    setCouponError(null)
                  }}
                />
              </div>

              {selDate && (
                <div className="pt-2">
                  <AllProfessionalsTimePicker
                    slug={slug}
                    offers={selectedServiceGroup.offers}
                    selectedDate={selDate}
                    selectedTime={selTime}
                    selectedProId={selPro}
                    onSelectSlot={(time, offer) => {
                      setSelTime(time)
                      setSelPro(offer?.proId ?? '')
                      setSelService(offer?.serviceId ?? '')
                      setAppliedCoupon(null)
                      setCouponCode('')
                      setCouponError(null)
                    }}
                  />
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <Button
                  onClick={() => setStep('confirm')}
                  disabled={!selDate || !selTime || !selPro || !selService}
                >
                  Continuar
                </Button>
                <Button variant="ghost" onClick={() => setStep('by-time-service')}>
                  Voltar
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Step: Choose pro */}
        {step === 'pro' && (
          <Card>
            <CardHeader><CardTitle>Escolha o Profissional</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {(professionals ?? []).map((p: Pro) => (
                <Button key={p.id} variant={selPro === p.id ? 'default' : 'outline'} className="w-full justify-start gap-2" disabled={!p.services.length} onClick={() => { setSelPro(p.id); setSelService(''); setStep('service') }}>
                  <Scissors className="h-4 w-4" /> {p.name}
                  {!p.services.length && <span className="ml-auto text-xs">Sem serviços ativos</span>}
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
              <div className="space-y-2">
                <Label>Trocar profissional</Label>
                <Select value={selPro} onValueChange={(id) => { setSelPro(id); setSelService(''); setAppliedCoupon(null); setCouponCode(''); setCouponError(null) }}>
                  <SelectTrigger><SelectValue placeholder="Selecione um profissional" /></SelectTrigger>
                  <SelectContent>
                    {professionals.map((professional) => <SelectItem key={professional.id} value={professional.id}>{professional.name}{professional.services.length ? '' : ' (sem serviços ativos)'}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              {!selectedPro.services.length && <p className="text-sm text-amber-600">Este profissional ainda não possui serviços ativos. Escolha outro profissional acima.</p>}
              {(selectedPro.services ?? []).map((s: Svc) => (
                <Button key={s.id} variant={selService === s.id ? 'default' : 'outline'} className="w-full justify-between" onClick={() => { setSelService(s.id); setStep('date') }}>
                  <span className="flex items-center gap-2"><Scissors className="h-4 w-4" /> {s.name}</span>
                  <span className="text-xs"><Clock className="mr-1 inline h-3 w-3" />{s.duration}min · R$ {s.price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </Button>
              ))}
              {!selectedPro.services.length && <Button variant="outline" onClick={() => setStep('pro')}>Escolher outro profissional</Button>}
              <Button variant="ghost" onClick={() => setStep('idle')}>Voltar</Button>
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
                  min={today}
                  onChange={(e) => { setSelDate(e.target.value); setSelTime('') }}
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
              <p><strong>Valor:</strong> R$ {finalPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{discount > 0 && <span className="ml-2 text-sm text-muted-foreground line-through">R$ {selectedService?.price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>}</p>
              <div className="space-y-2">
                <Label htmlFor="booking-coupon">Código do Cupom</Label>
                <div className="flex gap-2">
                  <Input id="booking-coupon" value={couponCode} onChange={(event) => { setCouponCode(event.target.value); setAppliedCoupon(null); setCouponError(null) }} placeholder="Ex.: BEMVINDA10" />
                  <Button type="button" variant="outline" onClick={applyCoupon} disabled={couponLoading}>{couponLoading ? 'Validando...' : 'Aplicar'}</Button>
                </div>
                {couponError && <p className="text-sm text-destructive" role="alert">{couponError}</p>}
                {appliedCoupon && <p className="text-sm text-green-700">Cupom {appliedCoupon.code} aplicado: desconto de R$ {discount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="booking-notes">Observações / Notas</Label>
                <textarea id="booking-notes" className="min-h-24 w-full rounded-md border bg-background px-3 py-2 text-sm" value={notes} onChange={(event) => setNotes(event.target.value)} />
              </div>
              <div className="flex gap-2 pt-2">
                <Button onClick={confirmBooking} loading={booking} className="gap-2"><CalendarDays className="h-4 w-4" /> Confirmar Agendamento</Button>
                <Button variant="ghost" onClick={() => setStep(bookingMode === 'by-time' ? 'by-time-date' : 'date')}>Voltar</Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Upcoming */}
        <Card>
          <CardHeader><CardTitle>Próximos Agendamentos</CardTitle></CardHeader>
          <CardContent>
            {(upcomingAppointments?.length ?? 0) === 0 ? <p className="text-sm text-muted-foreground">Nenhum agendamento próximo</p> : (
              <div className="space-y-3">
                {(upcomingAppointments ?? []).map((a: Appt) => (
                  <div key={a.id} className="flex flex-col gap-3 rounded-lg bg-muted/50 p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-medium">{a.serviceName}</p>
                      <p className="text-xs text-muted-foreground">{a.proName} · <SafeDate date={a.date} options={{ dateStyle: 'short' }} /> {a.startTime}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={a.status === 'PENDING' ? 'outline' : 'secondary'}
                        className={a.status === 'PENDING' ? 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300' : ''}
                      >
                        {statusLabel[a.status ?? ''] ?? a.status}
                      </Badge>
                      {a.status === 'PENDING' && (
                        <Button variant="outline" size="sm" onClick={() => confirmAppt(a.id)}>Confirmar</Button>
                      )}
                      {['PENDING', 'CONFIRMED'].includes(a.status ?? '') && (
                        <Button variant="ghost" size="sm" className="text-destructive" onClick={() => cancelAppt(a.id)}>Cancelar</Button>
                      )}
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
