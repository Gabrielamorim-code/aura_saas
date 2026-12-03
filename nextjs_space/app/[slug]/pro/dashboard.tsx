'use client'

import { useState, useMemo, useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { AppShell } from '@/components/layouts/app-shell'
import { PageHeader } from '@/components/layouts/page-header'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ThemeToggle } from '@/components/theme-toggle'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import {
  CalendarDays,
  Users,
  Sparkles,
  LogOut,
  Scissors,
  Clock,
  Plus,
  Search,
  BarChart3,
  Calendar,
  Edit,
  ArrowRight,
  UserCheck,
  Ban,
  CheckCircle2,
  Trash2,
  Tag,
  MessageSquare,
} from 'lucide-react'
import { signOut } from 'next-auth/react'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { SafeDate } from '@/components/safe-format'
import { CalendarTimePicker } from '@/components/calendar-time-picker'
import { ScheduleGrid } from '@/components/schedule-grid'
import { AppointmentActions } from '@/components/appointment-actions'
import { CouponsClient } from './coupons/coupons-client'
import { InviteLinkDialog } from '@/components/invite-link-dialog'
import { parseDecimalInput } from '@/lib/number-format'
import {
  DEFAULT_APPOINTMENT_CONFIRMATION_MESSAGE,
} from '@/lib/appointment-confirmation'

interface ApptRow {
  id: string
  clientId: string
  clientName: string
  clientPhone: string
  clientEmail: string
  serviceName: string
  couponCode: string | null
  duration: number
  price: number
  date: string
  startTime: string
  endTime: string
  status: string
  notes: string | null
}

interface SvcRow {
  id: string
  name: string
  description: string
  duration: number
  price: number
  active: boolean
}

interface ScheduleRow {
  id: string
  dayOfWeek: number
  startTime: string
  endTime: string
}

interface BlockRow {
  id: string
  startDate: string
  endDate: string
  reason: string
}

interface ClientRow {
  id: string
  name: string
  email: string
  phone: string
  createdAt: string
  isPrimary: boolean
}

interface CouponRow {
  id: string
  code: string
  type: string
  value: number
  validUntil: string | null
  maxUses: number | null
  usedCount: number
  active: boolean
  singleUsePerClient: boolean
}

const appointmentStatusLabel: Record<string, string> = {
  PENDING: 'Pendente',
  CONFIRMED: 'Confirmado',
  IN_PROGRESS: 'Em atendimento',
  COMPLETED: 'Concluído',
  CANCELLED: 'Cancelado',
}

const confirmationMessageVariables = [
  { label: 'Cliente', token: '{{cliente}}' },
  { label: 'Procedimento', token: '{{procedimento}}' },
  { label: 'Cupom', token: '{{cupom}}' },
  { label: 'Data', token: '{{data}}' },
  { label: 'Hora', token: '{{hora}}' },
  { label: 'Link de confirmação', token: '{{link}}' },
]

export function ProDashboard({
  slug,
  tenantName,
  proId,
  proName,
  proEmail,
  specialties,
  appointments,
  services,
  schedules,
  blocks,
  clients,
  coupons,
  confirmationMessage,
}: {
  slug: string
  tenantName: string
  proId: string
  proName: string
  proEmail: string
  specialties: string
  appointments: ApptRow[]
  services: SvcRow[]
  schedules: ScheduleRow[]
  blocks: BlockRow[]
  clients: ClientRow[]
  coupons: CouponRow[]
  confirmationMessage: string | null
}) {
  const [activeTab, setActiveTab] = useState<'overview' | 'appts_today' | 'appts_all' | 'clients' | 'services' | 'schedules' | 'blocks' | 'coupons' | 'confirmation_message' | 'new_booking'>('overview')
  const router = useRouter()
  const [signingOut, setSigningOut] = useState(false)
  const [useDefaultConfirmationMessage, setUseDefaultConfirmationMessage] = useState(
    !confirmationMessage || confirmationMessage === DEFAULT_APPOINTMENT_CONFIRMATION_MESSAGE,
  )
  const [confirmationMessageDraft, setConfirmationMessageDraft] = useState(
    confirmationMessage ?? DEFAULT_APPOINTMENT_CONFIRMATION_MESSAGE,
  )
  const [savingConfirmationMessage, setSavingConfirmationMessage] = useState(false)
  const confirmationMessageInputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    setUseDefaultConfirmationMessage(
      !confirmationMessage || confirmationMessage === DEFAULT_APPOINTMENT_CONFIRMATION_MESSAGE,
    )
    setConfirmationMessageDraft(confirmationMessage ?? DEFAULT_APPOINTMENT_CONFIRMATION_MESSAGE)
  }, [confirmationMessage])

  async function saveConfirmationMessage() {
    setSavingConfirmationMessage(true)
    try {
      const response = await fetch(`/api/tenant/${slug}/message-templates/confirmation`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          professionalId: proId,
          useDefault: useDefaultConfirmationMessage,
          content: confirmationMessageDraft,
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data?.error ?? 'Não foi possível salvar a mensagem')
      setConfirmationMessageDraft(data.content)
      setUseDefaultConfirmationMessage(data.useDefault)
      toast.success('Mensagem de confirmação salva')
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao salvar a mensagem')
    } finally {
      setSavingConfirmationMessage(false)
    }
  }

  function insertConfirmationMessageVariable(token: string) {
    const input = confirmationMessageInputRef.current
    const start = input?.selectionStart ?? confirmationMessageDraft.length
    const end = input?.selectionEnd ?? start
    const nextMessage =
      confirmationMessageDraft.slice(0, start) +
      token +
      confirmationMessageDraft.slice(end)

    setConfirmationMessageDraft(nextMessage)
    requestAnimationFrame(() => {
      input?.focus()
      input?.setSelectionRange(start + token.length, start + token.length)
    })
  }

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

  // Filtros
  const [apptSearch, setApptSearch] = useState('')
  const [clientSearch, setClientSearch] = useState('')
  const [serviceSearch, setServiceSearch] = useState('')
  const [chartPeriod, setChartPeriod] = useState<'day' | 'week' | 'month'>('month')

  // Modais de Criação
  const [showServiceForm, setShowServiceForm] = useState(false)
  const [serviceName, setServiceName] = useState('')
  const [serviceDesc, setServiceDesc] = useState('')
  const [serviceDuration, setServiceDuration] = useState('45')
  const [servicePrice, setServicePrice] = useState('60,00')
  const [creatingService, setCreatingService] = useState(false)

  const [showBlockForm, setShowBlockForm] = useState(false)
  const [blockStartDate, setBlockStartDate] = useState(new Date().toISOString().split('T')[0])
  const [blockStartTime, setBlockStartTime] = useState('12:00')
  const [blockEndDate, setBlockEndDate] = useState(new Date().toISOString().split('T')[0])
  const [blockEndTime, setBlockEndTime] = useState('13:30')
  const [blockReason, setBlockReason] = useState('Horário de Almoço / Intervalo')
  const [creatingBlock, setCreatingBlock] = useState(false)
  const isBlockRangeInvalid =
    !blockStartDate ||
    !blockStartTime ||
    !blockEndDate ||
    !blockEndTime ||
    `${blockEndDate}T${blockEndTime}` <= `${blockStartDate}T${blockStartTime}`

  const [showClientForm, setShowClientForm] = useState(false)
  const [clientNameInput, setClientNameInput] = useState('')
  const [clientEmailInput, setClientEmailInput] = useState('')
  const [clientPhoneInput, setClientPhoneInput] = useState('')
  const [creatingClient, setCreatingClient] = useState(false)

  // Modais de Edição
  const [editingClient, setEditingClient] = useState<ClientRow | null>(null)
  const [editClientName, setEditClientName] = useState('')
  const [editClientEmail, setEditClientEmail] = useState('')
  const [editClientPhone, setEditClientPhone] = useState('')
  const [savingClient, setSavingClient] = useState(false)

  const [editingService, setEditingService] = useState<SvcRow | null>(null)
  const [editServiceName, setEditServiceName] = useState('')
  const [editServiceDesc, setEditServiceDesc] = useState('')
  const [editServiceDuration, setEditServiceDuration] = useState('45')
  const [editServicePrice, setEditServicePrice] = useState('60,00')
  const [savingService, setSavingService] = useState(false)

  // Agendamento manual pelo profissional
  const [bookClientId, setBookClientId] = useState(clients[0]?.id || '')
  const [bookServiceId, setBookServiceId] = useState(services[0]?.id || '')
  const [bookDate, setBookDate] = useState(new Date().toISOString().split('T')[0])
  const [bookTime, setBookTime] = useState('10:00')
  const [bookingLoading, setBookingLoading] = useState(false)

  const todayStr = new Date().toISOString().split('T')[0]

  const todayAppts = useMemo(() => {
    return appointments.filter((a) => a.date.startsWith(todayStr))
  }, [appointments, todayStr])

  const weekAppts = useMemo(() => {
    const now = new Date()
    const weekStart = new Date(now)
    weekStart.setDate(weekStart.getDate() - weekStart.getDay())
    weekStart.setHours(0, 0, 0, 0)
    return appointments.filter((a) => new Date(a.date) >= weekStart)
  }, [appointments])

  // Gráfico do Profissional
  const chartData = useMemo(() => {
    const now = new Date()
    let filtered = appointments

    if (chartPeriod === 'day') {
      filtered = filtered.filter((a) => a.date.startsWith(todayStr))
    } else if (chartPeriod === 'week') {
      const weekStart = new Date(now)
      weekStart.setDate(weekStart.getDate() - weekStart.getDay())
      weekStart.setHours(0, 0, 0, 0)
      filtered = filtered.filter((a) => new Date(a.date) >= weekStart)
    } else if (chartPeriod === 'month') {
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
      filtered = filtered.filter((a) => new Date(a.date) >= monthStart)
    }

    const confirmed = filtered.filter((a) => a.status === 'CONFIRMED').length
    const pending = filtered.filter((a) => a.status === 'PENDING').length
    const completed = filtered.filter((a) => a.status === 'COMPLETED').length
    const cancelled = filtered.filter((a) => a.status === 'CANCELLED').length

    // Receita estimada
    const revenue = filtered
      .filter((a) => a.status !== 'CANCELLED')
      .reduce((acc, curr) => acc + curr.price, 0)

    return {
      total: filtered.length,
      confirmed,
      pending,
      completed,
      cancelled,
      revenue,
    }
  }, [appointments, chartPeriod, todayStr])

  // Handlers de Serviços
  async function createService() {
    if (!serviceName) {
      toast.error('Informe o nome do procedimento')
      return
    }
    const parsedPrice = parseDecimalInput(servicePrice)
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      toast.error('Informe um preço válido')
      return
    }
    setCreatingService(true)
    try {
      const res = await fetch(`/api/tenant/${slug}/services`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: serviceName,
          description: serviceDesc,
          duration: Number(serviceDuration),
          price: parsedPrice,
          professionalId: proId,
        }),
      })
      if (!res.ok) {
        toast.error('Erro ao cadastrar serviço')
        return
      }
      toast.success('Procedimento cadastrado com sucesso!')
      setShowServiceForm(false)
      setServiceName('')
      setServiceDesc('')
      router.refresh()
    } catch {
      toast.error('Erro')
    } finally {
      setCreatingService(false)
    }
  }

  function openEditService(s: SvcRow) {
    setEditingService(s)
    setEditServiceName(s.name)
    setEditServiceDesc(s.description || '')
    setEditServiceDuration(String(s.duration))
    setEditServicePrice(s.price.toFixed(2).replace('.', ','))
  }

  async function handleSaveService() {
    if (!editingService) return
    const parsedPrice = parseDecimalInput(editServicePrice)
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      toast.error('Informe um preço válido')
      return
    }
    setSavingService(true)
    try {
      const res = await fetch(`/api/tenant/${slug}/services/${editingService.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editServiceName,
          description: editServiceDesc,
          duration: Number(editServiceDuration),
          price: parsedPrice,
        }),
      })
      if (!res.ok) {
        toast.error('Erro ao salvar alterações')
        return
      }
      toast.success('Procedimento atualizado!')
      setEditingService(null)
      router.refresh()
    } catch {
      toast.error('Erro')
    } finally {
      setSavingService(false)
    }
  }

  // Handlers de Clientes
  function openEditClient(c: ClientRow) {
    setEditingClient(c)
    setEditClientName(c.name)
    setEditClientEmail(c.email)
    setEditClientPhone(c.phone || '')
  }

  async function handleSaveClient() {
    if (!editingClient) return
    setSavingClient(true)
    try {
      const res = await fetch(`/api/tenant/${slug}/clients/${editingClient.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editClientName,
          email: editClientEmail,
          phone: editClientPhone,
          primaryProId: proId,
        }),
      })
      if (!res.ok) {
        toast.error('Erro ao atualizar cliente')
        return
      }
      toast.success('Cliente atualizado com sucesso!')
      setEditingClient(null)
      router.refresh()
    } catch {
      toast.error('Erro')
    } finally {
      setSavingClient(false)
    }
  }

  async function createClient() {
    if (!clientNameInput || !clientEmailInput) {
      toast.error('Preencha nome e e-mail')
      return
    }
    setCreatingClient(true)
    try {
      const res = await fetch(`/api/tenant/${slug}/clients`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: clientNameInput,
          email: clientEmailInput,
          phone: clientPhoneInput,
          primaryProId: proId,
        }),
      })
      if (!res.ok) {
        toast.error('Erro ao cadastrar cliente')
        return
      }
      toast.success('Cliente vinculado e cadastrado!')
      setShowClientForm(false)
      setClientNameInput('')
      setClientEmailInput('')
      setClientPhoneInput('')
      router.refresh()
    } catch {
      toast.error('Erro')
    } finally {
      setCreatingClient(false)
    }
  }

  function nextTime(time: string) {
    const nextMinute = time.split(':').reduce((total, part) => total * 60 + Number(part), 0) + 1
    return nextMinute < 24 * 60
      ? `${String(Math.floor(nextMinute / 60)).padStart(2, '0')}:${String(nextMinute % 60).padStart(2, '0')}`
      : null
  }

  // Bloqueio de Horários (Novo)
  async function createBlock() {
    if (!blockStartDate || !blockStartTime || !blockEndDate || !blockEndTime) {
      toast.error('Preencha as datas e horários do bloqueio')
      return
    }
    const startIso = `${blockStartDate}T${blockStartTime}:00`
    const endIso = `${blockEndDate}T${blockEndTime}:00`
    if (new Date(endIso) <= new Date(startIso)) {
      toast.error('O horário de término deve ser após o de início')
      return
    }

    setCreatingBlock(true)
    try {
      const res = await fetch(`/api/tenant/${slug}/blocks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          professionalId: proId,
          startDate: startIso,
          endDate: endIso,
          reason: blockReason,
        }),
      })
      if (!res.ok) {
        toast.error('Erro ao criar bloqueio de agenda')
        return
      }
      toast.success('Horário bloqueado com sucesso na agenda!')
      setShowBlockForm(false)
      router.refresh()
    } catch {
      toast.error('Erro ao bloquear')
    } finally {
      setCreatingBlock(false)
    }
  }

  async function deleteBlock(id: string) {
    try {
      const res = await fetch(`/api/tenant/${slug}/blocks/${id}`, { method: 'DELETE' })
      if (!res.ok) {
        toast.error('Erro ao desbloquear horário')
        return
      }
      toast.success('Bloqueio removido com sucesso!')
      router.refresh()
    } catch {
      toast.error('Erro')
    }
  }

  // Agendamento pelo Profissional
  async function handleCreateBooking() {
    if (!bookServiceId || !bookDate || !bookTime) {
      toast.error('Preencha todos os campos do agendamento')
      return
    }
    setBookingLoading(true)
    try {
      const res = await fetch(`/api/tenant/${slug}/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: bookClientId || undefined,
          professionalId: proId,
          serviceId: bookServiceId,
          date: bookDate,
          startTime: bookTime,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data?.error ?? 'Erro ao agendar horário')
        return
      }
      toast.success('Atendimento agendado com sucesso!')
      setActiveTab('appts_today')
      router.refresh()
    } catch {
      toast.error('Erro ao agendar')
    } finally {
      setBookingLoading(false)
    }
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div data-sidebar-header className="flex items-center gap-2 px-4 py-6">
        <Sparkles className="h-6 w-6 text-primary" />
        <div>
          <span className="font-display text-lg font-bold block leading-tight">{proName}</span>
          <span className="text-xs text-muted-foreground">{tenantName}</span>
        </div>
      </div>
      <nav data-sidebar-nav className="flex-1 space-y-1 px-3">
        <Button
          variant={activeTab === 'overview' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('overview')}
        >
          <CalendarDays className="h-4 w-4" /> Meu Painel & Métricas
        </Button>
        <Button
          variant={activeTab === 'appts_today' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('appts_today')}
        >
          <Clock className="h-4 w-4" /> Minha Agenda Hoje ({todayAppts.length})
        </Button>
        <Button
          variant={activeTab === 'appts_all' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('appts_all')}
        >
          <Calendar className="h-4 w-4" /> Todos Meus Agendamentos ({appointments.length})
        </Button>
        <Button
          variant={activeTab === 'clients' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('clients')}
        >
          <Users className="h-4 w-4" /> Meus Clientes ({clients.length})
        </Button>
        <Button
          variant={activeTab === 'services' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('services')}
        >
          <Scissors className="h-4 w-4" /> Meus Procedimentos ({services.length})
        </Button>
        <Button
          variant={activeTab === 'coupons' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('coupons')}
        >
          <Tag className="h-4 w-4" /> Cupons ({coupons.length})
        </Button>
        <Link href={`/${slug}/pro/messages`}>
          <Button variant="ghost" className="w-full justify-start gap-2">
            <MessageSquare className="h-4 w-4" /> Mensagens
          </Button>
        </Link>
        <Button
          variant={activeTab === 'confirmation_message' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('confirmation_message')}
        >
          <MessageSquare className="h-4 w-4" /> Mensagem de Confirmação
        </Button>
        <Button
          variant={activeTab === 'schedules' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('schedules')}
        >
          <Clock className="h-4 w-4" /> Meus Horários de Atendimento
        </Button>
        <Button
          variant={activeTab === 'blocks' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2 text-destructive font-medium"
          onClick={() => setActiveTab('blocks')}
        >
          <Ban className="h-4 w-4" /> Bloqueios de Horário ({blocks.length})
        </Button>
      </nav>
      <div data-sidebar-footer className="border-t p-3 space-y-2">
        <ThemeToggle />
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start gap-2"
          onClick={handleSignOut}
          disabled={signingOut}
          title="Sair"
        >
          <LogOut className="h-4 w-4" /> {signingOut ? 'Saindo...' : 'Sair'}
        </Button>
      </div>
    </div>
  )

  return (
    <AppShell sidebar={sidebar}>
      <div className="space-y-6 min-w-0 max-w-full">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <PageHeader
            title={`Painel do Profissional - ${proName}`}
            description={`Especialidades: ${specialties || 'Geral'} · Salão: ${tenantName}`}
          />
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <InviteLinkDialog
              slug={slug}
              title="Gerar Link de Convite"
              coupons={coupons.filter((coupon) => coupon.active && (!coupon.validUntil || new Date(coupon.validUntil) >= new Date()) && (coupon.maxUses === null || coupon.usedCount < coupon.maxUses))}
            />
            <Button size="sm" variant="outline" className="gap-1.5 flex-1 sm:flex-initial text-xs sm:text-sm" onClick={() => setShowBlockForm(true)}>
              <Ban className="h-4 w-4 text-destructive shrink-0" /> Bloquear Horário
            </Button>
            <Button size="sm" className="gap-1.5 flex-1 sm:flex-initial text-xs sm:text-sm" onClick={() => setActiveTab('new_booking')}>
              <Plus className="h-4 w-4 shrink-0" /> Novo Agendamento
            </Button>
          </div>
        </div>

        {/* CARDS INDICADORES CLICÁVEIS DO PROFISSIONAL */}
        <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              id: 'today',
              label: 'Atendimentos Hoje',
              value: todayAppts.length,
              sub: 'Clique para ver a agenda de hoje',
              icon: Clock,
              tab: 'appts_today' as const,
            },
            {
              id: 'week',
              label: 'Esta Semana',
              value: weekAppts.length,
              sub: 'Clique para ver a lista semanal',
              icon: CalendarDays,
              tab: 'appts_all' as const,
            },
            {
              id: 'clients',
              label: 'Meus Clientes Vinculados',
              value: clients.length,
              sub: 'Clique para gerenciar clientes',
              icon: Users,
              tab: 'clients' as const,
            },
            {
              id: 'services',
              label: 'Meus Procedimentos',
              value: services.length,
              sub: 'Clique para ver procedimentos',
              icon: Scissors,
              tab: 'services' as const,
            },
          ].map((kpi, i) => (
            <motion.div
              key={kpi.id}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08 }}
              className="cursor-pointer"
              onClick={() => setActiveTab(kpi.tab)}
            >
              <Card className="hover:border-primary/60 transition-all hover:shadow-md">
                <CardContent className="flex items-center justify-between p-4 sm:p-5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="rounded-lg bg-primary/10 p-2.5 sm:p-3 shrink-0">
                      <kpi.icon className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground font-medium truncate">{kpi.label}</p>
                      <p className="text-xl sm:text-2xl font-bold">{kpi.value}</p>
                      <p className="text-[11px] text-primary font-medium mt-0.5 truncate">{kpi.sub}</p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground/40 shrink-0 ml-2" />
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* NAVEGAÇÃO POR ABAS */}
        <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)}>
          {/* Mobile (< 768px): Lista suspensa */}
          <div className="md:hidden w-full">
            <Select value={activeTab} onValueChange={(v: any) => setActiveTab(v)}>
              <SelectTrigger className="w-full h-11 px-3 bg-card text-foreground border-border focus:border-primary focus:ring-1 focus:ring-primary data-[state=open]:border-primary">
                <div className="flex items-center gap-2 truncate">
                  <span className="text-xs text-muted-foreground font-medium">Aba:</span>
                  <SelectValue placeholder="Selecione uma aba" />
                </div>
              </SelectTrigger>
              <SelectContent className="bg-popover text-popover-foreground border-border">
                <SelectItem value="overview">Visão Geral</SelectItem>
                <SelectItem value="appts_today">Hoje ({todayAppts.length})</SelectItem>
                <SelectItem value="appts_all">Agendamentos</SelectItem>
                <SelectItem value="clients">Clientes</SelectItem>
                <SelectItem value="services">Procedimentos</SelectItem>
                <SelectItem value="coupons">Cupons</SelectItem>
                <SelectItem value="confirmation_message">Mensagem de Confirmação</SelectItem>
                <SelectItem value="schedules">Horários</SelectItem>
                <SelectItem value="blocks">Bloqueios ({blocks.length})</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Desktop (>= 768px): Barra de abas horizontal */}
          <TabsList className="hidden md:grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 w-full max-w-5xl">
            <TabsTrigger value="overview">Visão Geral</TabsTrigger>
            <TabsTrigger value="appts_today">Hoje ({todayAppts.length})</TabsTrigger>
            <TabsTrigger value="appts_all">Agendamentos</TabsTrigger>
            <TabsTrigger value="clients">Clientes</TabsTrigger>
            <TabsTrigger value="services">Procedimentos</TabsTrigger>
            <TabsTrigger value="coupons">Cupons</TabsTrigger>
            <TabsTrigger value="confirmation_message">Mensagem</TabsTrigger>
            <TabsTrigger value="schedules">Horários</TabsTrigger>
            <TabsTrigger value="blocks">Bloqueios ({blocks.length})</TabsTrigger>
          </TabsList>

          {/* ABA 1: VISÃO GERAL + GRÁFICO DINÂMICO DE ATENDIMENTOS E RECEITA */}
          <TabsContent value="overview" className="space-y-6 pt-4">
            <Card className="border-border shadow-sm">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 sm:p-6 pb-2 sm:pb-2">
                <div className="min-w-0">
                  <CardTitle className="text-base sm:text-lg flex items-center gap-2">
                    <BarChart3 className="h-5 w-5 text-primary shrink-0" />
                    <span className="truncate">Meu Desempenho e Agendamentos</span>
                  </CardTitle>
                  <CardDescription className="text-xs sm:text-sm mt-1">
                    Produção pessoal e receita estimada de atendimentos
                  </CardDescription>
                </div>
                <Select value={chartPeriod} onValueChange={(v: any) => setChartPeriod(v)}>
                  <SelectTrigger className="w-full sm:w-36 h-9 sm:h-8 text-xs shrink-0">
                    <SelectValue placeholder="Período" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="day">Hoje (Dia)</SelectItem>
                    <SelectItem value="week">Esta Semana</SelectItem>
                    <SelectItem value="month">Este Mês</SelectItem>
                  </SelectContent>
                </Select>
              </CardHeader>

              <CardContent className="space-y-6 p-4 sm:p-6 pt-2 sm:pt-2">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 p-3 sm:p-4 rounded-lg bg-muted/30 border">
                  <div>
                    <span className="text-[11px] sm:text-xs text-muted-foreground block truncate">Total no Período</span>
                    <p className="text-xl sm:text-2xl font-bold">{chartData.total}</p>
                  </div>
                  <div>
                    <span className="text-[11px] sm:text-xs text-muted-foreground block truncate">Confirmados</span>
                    <p className="text-xl sm:text-2xl font-bold text-green-600">{chartData.confirmed}</p>
                  </div>
                  <div>
                    <span className="text-[11px] sm:text-xs text-muted-foreground block truncate">Pendentes</span>
                    <p className="text-xl sm:text-2xl font-bold text-amber-500">{chartData.pending}</p>
                  </div>
                  <div>
                    <span className="text-[11px] sm:text-xs text-muted-foreground block truncate">Cancelados</span>
                    <p className="text-xl sm:text-2xl font-bold text-red-500">{chartData.cancelled}</p>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <span className="text-[11px] sm:text-xs text-muted-foreground block truncate">Receita Estimada</span>
                    <p className="text-xl sm:text-2xl font-bold text-primary truncate">R$ {chartData.revenue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                  </div>
                </div>

                {/* Próximos clientes a atender */}
                <div className="space-y-3">
                  <h4 className="text-sm font-semibold">Próximos Atendimentos</h4>
                  {todayAppts.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhum atendimento restante para hoje.</p>
                  ) : (
                    <div className="space-y-2">
                      {todayAppts.slice(0, 5).map((a) => (
                        <div key={a.id} className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 p-3 rounded-lg bg-muted/50 border">
                          <div className="min-w-0">
                            <span className="font-semibold block truncate">{a.clientName}</span>
                            <span className="text-xs text-muted-foreground block truncate">{a.serviceName} ({a.duration} min)</span>
                          </div>
                          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                            <span className="font-semibold text-primary text-sm">{a.startTime} às {a.endTime}</span>
                            <Badge variant="outline">{a.status}</Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA 2: AGENDAMENTOS DE HOJE */}
          <TabsContent value="appts_today" className="space-y-4 pt-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Meus Atendimentos de Hoje ({todayAppts.length})</CardTitle>
                  <CardDescription>Clientes agendados exclusivamente com você</CardDescription>
                </div>
                <Button size="sm" onClick={() => setActiveTab('new_booking')} className="gap-1">
                  <Plus className="h-4 w-4" /> Novo Agendamento
                </Button>
              </CardHeader>
              <CardContent>
                {todayAppts.length === 0 ? (
                  <p className="text-center py-8 text-muted-foreground">Nenhum atendimento na sua agenda para hoje.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b bg-muted/50 text-muted-foreground">
                        <tr>
                          <th className="p-3">Horário Reservado</th>
                          <th className="p-3">Cliente</th>
                          <th className="p-3">Procedimento</th>
                          <th className="p-3">Duração</th>
                          <th className="p-3">Valor</th>
                          <th className="p-3">Status</th>
                          <th className="min-w-[320px] p-3">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {todayAppts.map((a) => (
                          <tr key={a.id} className="hover:bg-muted/30">
                            <td className="p-3 font-semibold text-primary">
                              {a.startTime} às {a.endTime}
                            </td>
                            <td className="p-3">
                              <span className="font-medium block">{a.clientName}</span>
                              <span className="text-xs text-muted-foreground">{a.clientPhone}</span>
                            </td>
                            <td className="p-3">{a.serviceName}</td>
                            <td className="p-3">{a.duration} min</td>
                            <td className="p-3 font-medium">R$ {a.price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                            <td className="p-3">
                              <Badge variant={a.status === 'CONFIRMED' ? 'default' : 'secondary'}>
                                {appointmentStatusLabel[a.status] ?? a.status}
                              </Badge>
                            </td>
                            <td className="min-w-[320px] p-3">
                              <AppointmentActions slug={slug} professionalId={proId} professionalName={proName} appointment={a} confirmationMessage={confirmationMessage} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA 3: TODOS OS AGENDAMENTOS DO PROFISSIONAL */}
          <TabsContent value="appts_all" className="space-y-4 pt-4">
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <CardTitle>Histórico de Agendamentos ({appointments.length})</CardTitle>
                  <CardDescription>Todos os seus compromissos e histórico de serviços</CardDescription>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Buscar cliente ou serviço..."
                    value={apptSearch}
                    onChange={(e) => setApptSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b bg-muted/50 text-muted-foreground">
                      <tr>
                        <th className="p-3">Data & Horário</th>
                        <th className="p-3">Cliente</th>
                        <th className="p-3">Procedimento</th>
                        <th className="p-3">Duração</th>
                        <th className="p-3">Valor</th>
                        <th className="p-3">Status</th>
                        <th className="min-w-[320px] p-3">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {appointments
                        .filter(
                          (a) =>
                            a.clientName.toLowerCase().includes(apptSearch.toLowerCase()) ||
                            a.serviceName.toLowerCase().includes(apptSearch.toLowerCase())
                        )
                        .map((a) => (
                          <tr key={a.id} className="hover:bg-muted/30">
                            <td className="p-3">
                              <span className="font-medium block">
                                <SafeDate date={a.date} options={{ dateStyle: 'short' }} />
                              </span>
                              <span className="text-xs text-primary font-semibold">
                                {a.startTime} - {a.endTime}
                              </span>
                            </td>
                            <td className="p-3">
                              <span className="font-medium block">{a.clientName}</span>
                              <span className="text-xs text-muted-foreground">{a.clientPhone || a.clientEmail}</span>
                            </td>
                            <td className="p-3">{a.serviceName}</td>
                            <td className="p-3">{a.duration} min</td>
                            <td className="p-3 font-medium">R$ {a.price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                            <td className="p-3">
                              <Badge variant={a.status === 'CONFIRMED' ? 'default' : 'secondary'}>
                                {appointmentStatusLabel[a.status] ?? a.status}
                              </Badge>
                            </td>
                            <td className="min-w-[320px] p-3">
                              <AppointmentActions slug={slug} professionalId={proId} professionalName={proName} appointment={a} confirmationMessage={confirmationMessage} />
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA 4: MEUS CLIENTES */}
          <TabsContent value="clients" className="space-y-4 pt-4">
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <CardTitle>Meus Clientes ({clients.length})</CardTitle>
                  <CardDescription>Clientes vinculados a você e clientes atendidos recentemente</CardDescription>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Buscar cliente..."
                      value={clientSearch}
                      onChange={(e) => setClientSearch(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                  <Dialog open={showClientForm} onOpenChange={setShowClientForm}>
                    <DialogTrigger asChild>
                      <Button size="sm" className="gap-1 w-full sm:w-auto justify-center">
                        <Plus className="h-4 w-4" /> Novo Cliente
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-h-[90vh] overflow-y-auto">
                      <DialogHeader>
                        <DialogTitle>Cadastrar Cliente Vinculado a Você</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-4 pt-2">
                        <div className="space-y-2">
                          <Label>Nome Completo</Label>
                          <Input value={clientNameInput} onChange={(e) => setClientNameInput(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                          <Label>E-mail</Label>
                          <Input type="email" value={clientEmailInput} onChange={(e) => setClientEmailInput(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                          <Label>Telefone / WhatsApp</Label>
                          <Input value={clientPhoneInput} onChange={(e) => setClientPhoneInput(e.target.value)} />
                        </div>
                        <Button className="w-full" onClick={createClient} disabled={creatingClient}>
                          {creatingClient ? 'Salvando...' : 'Salvar e Vincular Cliente'}
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b bg-muted/50 text-muted-foreground">
                      <tr>
                        <th className="p-3">Nome</th>
                        <th className="p-3">E-mail</th>
                        <th className="p-3">Telefone</th>
                        <th className="p-3">Vínculo</th>
                        <th className="p-3 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {clients
                        .filter(
                          (c) =>
                            c.name.toLowerCase().includes(clientSearch.toLowerCase()) ||
                            c.email.toLowerCase().includes(clientSearch.toLowerCase())
                        )
                        .map((c) => (
                          <tr key={c.id} className="hover:bg-muted/30">
                            <td className="p-3 font-medium">{c.name}</td>
                            <td className="p-3">{c.email}</td>
                            <td className="p-3 text-muted-foreground">{c.phone || '—'}</td>
                            <td className="p-3">
                              {c.isPrimary ? (
                                <Badge variant="secondary" className="gap-1">
                                  <UserCheck className="h-3 w-3 text-primary" /> Seu Cliente Fiel
                                </Badge>
                              ) : (
                                <Badge variant="outline">Atendido por você</Badge>
                              )}
                            </td>
                            <td className="p-3 text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openEditClient(c)}
                                className="gap-1 h-8 text-xs"
                              >
                                <Edit className="h-3.5 w-3.5" /> Editar
                              </Button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA 5: MEUS PROCEDIMENTOS */}
          <TabsContent value="services" className="space-y-4 pt-4">
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <CardTitle>Meus Procedimentos & Serviços</CardTitle>
                  <CardDescription>
                    Cadastre e edite os procedimentos realizados por você e sua duração exata
                  </CardDescription>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Buscar procedimento..."
                      value={serviceSearch}
                      onChange={(e) => setServiceSearch(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                  <Dialog open={showServiceForm} onOpenChange={setShowServiceForm}>
                    <DialogTrigger asChild>
                      <Button size="sm" className="gap-1 w-full sm:w-auto justify-center">
                        <Plus className="h-4 w-4" /> Novo Procedimento
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-h-[90vh] overflow-y-auto">
                      <DialogHeader>
                        <DialogTitle>Cadastrar Novo Procedimento</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-4 pt-2">
                        <div className="space-y-2">
                          <Label>Nome do Procedimento</Label>
                          <Input
                            placeholder="Ex: Designer de Sobrancelha, Corte"
                            value={serviceName}
                            onChange={(e) => setServiceName(e.target.value)}
                          />
                        </div>

                        <div className="space-y-2">
                          <Label>Descrição</Label>
                          <Input
                            placeholder="O que está incluso no atendimento"
                            value={serviceDesc}
                            onChange={(e) => setServiceDesc(e.target.value)}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label className="text-primary font-semibold">
                              ⏱️ Duração Reservada (minutos)
                            </Label>
                            <Input type="text" inputMode="numeric" value={serviceDuration} onChange={(e) => setServiceDuration(e.target.value)} />
                            <span className="text-[11px] text-muted-foreground block">
                              Bloqueia esse tempo na sua agenda
                            </span>
                          </div>
                          <div className="space-y-2">
                            <Label>Preço (R$)</Label>
                            <Input type="text" inputMode="decimal" value={servicePrice} onChange={(e) => setServicePrice(e.target.value)} />
                          </div>
                        </div>

                        <Button className="w-full" onClick={createService} disabled={creatingService}>
                          {creatingService ? 'Cadastrando...' : 'Cadastrar Procedimento'}
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b bg-muted/50 text-muted-foreground">
                      <tr>
                        <th className="p-3">Procedimento</th>
                        <th className="p-3 font-semibold text-primary">Duração Reservada</th>
                        <th className="p-3">Valor</th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {services
                        .filter((s) => s.name.toLowerCase().includes(serviceSearch.toLowerCase()))
                        .map((s) => (
                          <tr key={s.id} className="hover:bg-muted/30">
                            <td className="p-3">
                              <span className="font-semibold block">{s.name}</span>
                              <span className="text-xs text-muted-foreground">{s.description || 'Sem descrição'}</span>
                            </td>
                            <td className="p-3 font-semibold text-primary">
                              ⏱️ {s.duration} minutos
                            </td>
                            <td className="p-3 font-medium">R$ {s.price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                            <td className="p-3">
                              <Badge variant={s.active ? 'default' : 'secondary'}>
                                {s.active ? 'Ativo' : 'Inativo'}
                              </Badge>
                            </td>
                            <td className="p-3 text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openEditService(s)}
                                className="gap-1 h-8 text-xs"
                              >
                                <Edit className="h-3.5 w-3.5" /> Editar
                              </Button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="coupons" className="pt-4">
            <CouponsClient slug={slug} proId={proId} coupons={coupons} embedded />
          </TabsContent>

          <TabsContent value="confirmation_message" className="space-y-4 pt-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MessageSquare className="h-5 w-5 text-primary" />
                  Mensagem de confirmação
                </CardTitle>
                <CardDescription>
                  Configure a mensagem enviada pelo WhatsApp para os agendamentos deste profissional.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-start gap-3">
                  <Checkbox
                    id="use-default-confirmation-message"
                    checked={useDefaultConfirmationMessage}
                    onCheckedChange={(checked) => setUseDefaultConfirmationMessage(checked === true)}
                  />
                  <div className="space-y-1">
                    <Label htmlFor="use-default-confirmation-message">Usar mensagem padrão</Label>
                    <p className="text-sm text-muted-foreground">
                      Marcada, mantém a mensagem atual e bloqueia a edição. Desmarque para personalizar.
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirmation-message">Texto enviado ao cliente</Label>
                  <div className="flex flex-wrap gap-2">
                    {confirmationMessageVariables.map((variable) => (
                      <Button
                        key={variable.token}
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={useDefaultConfirmationMessage || savingConfirmationMessage}
                        onClick={() => insertConfirmationMessageVariable(variable.token)}
                      >
                        {variable.label}
                      </Button>
                    ))}
                  </div>
                  <textarea
                    id="confirmation-message"
                    ref={confirmationMessageInputRef}
                    className="min-h-32 w-full rounded-md border bg-background px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                    value={useDefaultConfirmationMessage ? DEFAULT_APPOINTMENT_CONFIRMATION_MESSAGE : confirmationMessageDraft}
                    onChange={(event) => setConfirmationMessageDraft(event.target.value)}
                    disabled={useDefaultConfirmationMessage}
                    maxLength={2000}
                  />
                  <p className="text-xs text-muted-foreground">
                    Clique em uma variável para inseri-la onde o cursor estiver na mensagem. O link é incluído automaticamente se você não adicionar a variável correspondente. Sem cupom, a variável Cupom será substituída por "Nenhum cupom".
                  </p>
                </div>
                <Button onClick={saveConfirmationMessage} disabled={savingConfirmationMessage}>
                  {savingConfirmationMessage ? 'Salvando...' : 'Salvar mensagem'}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA 6: HORÁRIOS DE ATENDIMENTO */}
          <TabsContent value="schedules" className="space-y-4 pt-4">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Meus Horários de Atendimento</CardTitle>
                  <CardDescription>
                    Ajuste diretamente os horários de cada dia da semana
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent><ScheduleGrid slug={slug} professionalId={proId} schedules={schedules} /></CardContent>
            </Card>
          </TabsContent>

          {/* ABA 7: BLOQUEIOS DE HORÁRIO (NOVO) */}
          <TabsContent value="blocks" className="space-y-4 pt-4">
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Ban className="h-5 w-5 text-destructive" /> Bloqueios de Horário na Agenda
                  </CardTitle>
                  <CardDescription>
                    Bloqueie períodos específicos (almoço, médico, folgas) para impedir novos agendamentos
                  </CardDescription>
                </div>
                <Button size="sm" variant="destructive" onClick={() => setShowBlockForm(true)} className="gap-1 w-full sm:w-auto justify-center">
                  <Plus className="h-4 w-4" /> Novo Bloqueio
                </Button>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b bg-muted/50 text-muted-foreground">
                      <tr>
                        <th className="p-3">Motivo / Descrição</th>
                        <th className="p-3">Início do Bloqueio</th>
                        <th className="p-3">Fim do Bloqueio</th>
                        <th className="p-3 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {blocks.map((b) => (
                        <tr key={b.id} className="hover:bg-muted/30">
                          <td className="p-3 font-medium text-destructive">{b.reason}</td>
                          <td className="p-3">
                            <SafeDate date={b.startDate} options={{ dateStyle: 'short', timeStyle: 'short' }} />
                          </td>
                          <td className="p-3">
                            <SafeDate date={b.endDate} options={{ dateStyle: 'short', timeStyle: 'short' }} />
                          </td>
                          <td className="p-3 text-right">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => deleteBlock(b.id)}
                              className="text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="h-4 w-4 mr-1" /> Desbloquear
                            </Button>
                          </td>
                        </tr>
                      ))}
                      {blocks.length === 0 && (
                        <tr>
                          <td colSpan={4} className="p-4 text-center text-muted-foreground">
                            Nenhum horário bloqueado no momento.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA EXTRA: NOVO AGENDAMENTO RÁPIDO */}
          <TabsContent value="new_booking" className="space-y-4 pt-4">
            <Card className="max-w-xl mx-auto border-primary/30">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CalendarDays className="h-5 w-5 text-primary" /> Marcar Atendimento na Minha Agenda
                </CardTitle>
                <CardDescription>
                  Reserve horários diretamente com seus clientes
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Cliente</Label>
                  <Select value={bookClientId} onValueChange={setBookClientId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o cliente" />
                    </SelectTrigger>
                    <SelectContent>
                      {clients.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name} {c.phone ? `(${c.phone})` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Procedimento / Serviço</Label>
                  <Select value={bookServiceId} onValueChange={setBookServiceId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o serviço" />
                    </SelectTrigger>
                    <SelectContent>
                      {services.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name} ({s.duration} min - R$ {s.price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Data do Atendimento</Label>
                  <Input
                    type="date"
                    value={bookDate}
                    min={new Date().toISOString().split('T')[0]}
                    onChange={(e) => setBookDate(e.target.value)}
                  />
                </div>

                {bookServiceId && bookDate && (
                  <div className="pt-2">
                    <CalendarTimePicker
                      slug={slug}
                      professionalId={proId}
                      durationMinutes={
                        services.find((s) => s.id === bookServiceId)?.duration || 45
                      }
                      selectedDate={bookDate}
                      selectedTime={bookTime}
                      onSelectTime={setBookTime}
                    />
                  </div>
                )}

                <Button className="w-full" onClick={handleCreateBooking} disabled={bookingLoading || !bookTime}>
                  {bookingLoading ? 'Agendando...' : 'Confirmar Agendamento'}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* MODAL BLOQUEAR HORÁRIO */}
        <Dialog open={showBlockForm} onOpenChange={setShowBlockForm}>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Ban className="h-5 w-5 text-destructive" /> Bloquear Horário na Agenda
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="space-y-2">
                <Label>Motivo do Bloqueio</Label>
                <Input
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  placeholder="Ex: Almoço, Consulta Médica, Folga"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Data de Início</Label>
                  <Input
                    type="date"
                    value={blockStartDate}
                    onChange={(e) => {
                      const nextStartDate = e.target.value
                      setBlockStartDate(nextStartDate)
                      if (blockEndDate <= nextStartDate) {
                        if (blockEndDate < nextStartDate) setBlockEndDate(nextStartDate)
                        if (blockEndTime <= blockStartTime) {
                          const suggestedTime = nextTime(blockStartTime)
                          if (suggestedTime) setBlockEndTime(suggestedTime)
                          else {
                            const tomorrow = new Date(`${nextStartDate}T00:00:00`)
                            tomorrow.setDate(tomorrow.getDate() + 1)
                            setBlockEndDate(tomorrow.toISOString().split('T')[0])
                          }
                        }
                      }
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Horário de Início</Label>
                  <Input
                    type="time"
                    value={blockStartTime}
                    onChange={(e) => {
                      const nextStartTime = e.target.value
                      setBlockStartTime(nextStartTime)
                      if (blockEndDate === blockStartDate && blockEndTime <= nextStartTime) {
                        const suggestedTime = nextTime(nextStartTime)
                        if (suggestedTime) setBlockEndTime(suggestedTime)
                        else {
                          const tomorrow = new Date(`${blockStartDate}T00:00:00`)
                          tomorrow.setDate(tomorrow.getDate() + 1)
                          setBlockEndDate(tomorrow.toISOString().split('T')[0])
                        }
                      }
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Data de Término</Label>
                  <Input
                    type="date"
                    min={blockStartDate}
                    value={blockEndDate}
                    onChange={(e) => {
                      setBlockEndDate(e.target.value)
                      if (e.target.value === blockStartDate && blockEndTime <= blockStartTime) {
                        const suggestedTime = nextTime(blockStartTime)
                        if (suggestedTime) setBlockEndTime(suggestedTime)
                        else {
                          const tomorrow = new Date(`${blockStartDate}T00:00:00`)
                          tomorrow.setDate(tomorrow.getDate() + 1)
                          setBlockEndDate(tomorrow.toISOString().split('T')[0])
                        }
                      }
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Horário de Término</Label>
                  <Input
                    type="time"
                    min={blockEndDate === blockStartDate ? blockStartTime : undefined}
                    value={blockEndTime}
                    onChange={(e) => setBlockEndTime(e.target.value)}
                  />
                </div>
              </div>

              {isBlockRangeInvalid && (
                <p className="text-sm text-destructive">
                  A data/hora de término deve ser posterior à data/hora de início.
                </p>
              )}
              <Button className="w-full" variant="destructive" onClick={createBlock} disabled={creatingBlock || isBlockRangeInvalid}>
                {creatingBlock ? 'Bloqueando...' : 'Confirmar Bloqueio de Horário'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* MODAL EDITAR CLIENTE */}
        <Dialog open={!!editingClient} onOpenChange={(open) => !open && setEditingClient(null)}>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Edit className="h-5 w-5 text-primary" /> Editar Cadastro do Cliente
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="space-y-2">
                <Label>Nome Completo</Label>
                <Input value={editClientName} onChange={(e) => setEditClientName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>E-mail</Label>
                <Input type="email" value={editClientEmail} onChange={(e) => setEditClientEmail(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Telefone / WhatsApp</Label>
                <Input value={editClientPhone} onChange={(e) => setEditClientPhone(e.target.value)} />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <Button variant="outline" onClick={() => setEditingClient(null)}>Cancelar</Button>
                <Button onClick={handleSaveClient} disabled={savingClient}>
                  {savingClient ? 'Salvando...' : 'Salvar Alterações'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* MODAL EDITAR PROCEDIMENTO */}
        <Dialog open={!!editingService} onOpenChange={(open) => !open && setEditingService(null)}>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Edit className="h-5 w-5 text-primary" /> Editar Meu Procedimento
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="space-y-2">
                <Label>Nome do Procedimento</Label>
                <Input value={editServiceName} onChange={(e) => setEditServiceName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Descrição</Label>
                <Input value={editServiceDesc} onChange={(e) => setEditServiceDesc(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-primary font-semibold">⏱️ Duração (minutos)</Label>
                  <Input type="text" inputMode="numeric" value={editServiceDuration} onChange={(e) => setEditServiceDuration(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Preço (R$)</Label>
                  <Input type="text" inputMode="decimal" value={editServicePrice} onChange={(e) => setEditServicePrice(e.target.value)} />
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <Button variant="outline" onClick={() => setEditingService(null)}>Cancelar</Button>
                <Button onClick={handleSaveService} disabled={savingService}>
                  {savingService ? 'Salvando...' : 'Salvar Alterações'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </AppShell>
  )
}
