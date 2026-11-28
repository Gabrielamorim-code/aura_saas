'use client'

import { useState, useMemo } from 'react'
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
import {
  CalendarDays,
  Users,
  UserPlus,
  Settings,
  Sparkles,
  LogOut,
  Link2,
  Copy,
  Scissors,
  Clock,
  Plus,
  Search,
  BarChart3,
  Calendar,
  Edit,
  ArrowRight,
  UserCheck,
  UserPlus2,
  Trash2,
  Check
} from 'lucide-react'
import { signOut } from 'next-auth/react'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { SafeDate } from '@/components/safe-format'
import { CalendarTimePicker } from '@/components/calendar-time-picker'

interface ProRow {
  id: string
  name: string
  email: string
  phone: string
  active: boolean
  specialties: string
  bio: string
  appointmentsCount: number
  servicesCount: number
}

interface ClientRow {
  id: string
  name: string
  email: string
  phone: string
  createdAt: string
  primaryProId?: string | null
  primaryProName?: string | null
}

interface ApptRow {
  id: string
  clientName: string
  clientPhone: string
  clientEmail: string
  proId: string
  proName: string
  serviceName: string
  duration: number
  price: number
  date: string
  startTime: string
  endTime: string
  status: string
}

interface SvcRow {
  id: string
  name: string
  description: string
  duration: number
  price: number
  active: boolean
  professionalId: string
  professionalName: string
}

interface ScheduleRow {
  id: string
  professionalId: string
  professionalName: string
  dayOfWeek: number
  startTime: string
  endTime: string
}

const dayNames = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado']

export function TenantAdminDashboard({
  slug,
  tenantName,
  tenantPhone,
  tenantAddress,
  todayApptsCount,
  weekApptsCount,
  totalClientsCount,
  inactivityDays,
  professionals,
  clients,
  appointments,
  services,
  schedules,
}: {
  slug: string
  tenantName: string
  tenantPhone: string
  tenantAddress: string
  todayApptsCount: number
  weekApptsCount: number
  totalClientsCount: number
  inactivityDays: number
  professionals: ProRow[]
  clients: ClientRow[]
  appointments: ApptRow[]
  services: SvcRow[]
  schedules: ScheduleRow[]
}) {
  const [activeTab, setActiveTab] = useState<'overview' | 'appts_today' | 'appts_week' | 'clients' | 'pros' | 'services' | 'schedules' | 'new_booking'>('overview')
  const [inviteLink, setInviteLink] = useState('')
  const [generating, setGenerating] = useState(false)
  const router = useRouter()

  // Filtros de busca
  const [apptSearch, setApptSearch] = useState('')
  const [clientSearch, setClientSearch] = useState('')
  const [serviceSearch, setServiceSearch] = useState('')

  // Filtro de Período do Gráfico (dia, semana, mês)
  const [chartPeriod, setChartPeriod] = useState<'day' | 'week' | 'month'>('month')
  const [chartProFilter, setChartProFilter] = useState<string>('all')

  // Modais de Criação
  const [showProForm, setShowProForm] = useState(false)
  const [proName, setProName] = useState('')
  const [proEmail, setProEmail] = useState('')
  const [proPass, setProPass] = useState('')
  const [proSpecialties, setProSpecialties] = useState('')
  const [creatingPro, setCreatingPro] = useState(false)

  const [showServiceForm, setShowServiceForm] = useState(false)
  const [serviceName, setServiceName] = useState('')
  const [serviceDesc, setServiceDesc] = useState('')
  const [serviceDuration, setServiceDuration] = useState(45)
  const [servicePrice, setServicePrice] = useState(60)
  const [serviceProId, setServiceProId] = useState(professionals[0]?.id || '')
  const [creatingService, setCreatingService] = useState(false)

  const [showClientForm, setShowClientForm] = useState(false)
  const [clientNameInput, setClientNameInput] = useState('')
  const [clientEmailInput, setClientEmailInput] = useState('')
  const [clientPhoneInput, setClientPhoneInput] = useState('')
  const [clientPrimaryProId, setClientPrimaryProId] = useState<string>('none')
  const [creatingClient, setCreatingClient] = useState(false)

  const [showScheduleForm, setShowScheduleForm] = useState(false)
  const [scheduleProId, setScheduleProId] = useState(professionals[0]?.id || '')
  const [scheduleDay, setScheduleDay] = useState(1)
  const [scheduleStart, setScheduleStart] = useState('09:00')
  const [scheduleEnd, setScheduleEnd] = useState('18:00')
  const [creatingSchedule, setCreatingSchedule] = useState(false)

  // Modais de Edição de Registros
  const [editingClient, setEditingClient] = useState<ClientRow | null>(null)
  const [editClientName, setEditClientName] = useState('')
  const [editClientEmail, setEditClientEmail] = useState('')
  const [editClientPhone, setEditClientPhone] = useState('')
  const [editClientProId, setEditClientProId] = useState<string>('none')
  const [savingClient, setSavingClient] = useState(false)

  const [editingPro, setEditingPro] = useState<ProRow | null>(null)
  const [editProName, setEditProName] = useState('')
  const [editProEmail, setEditProEmail] = useState('')
  const [editProSpecialties, setEditProSpecialties] = useState('')
  const [editProActive, setEditProActive] = useState(true)
  const [savingPro, setSavingPro] = useState(false)

  const [editingService, setEditingService] = useState<SvcRow | null>(null)
  const [editServiceName, setEditServiceName] = useState('')
  const [editServiceDesc, setEditServiceDesc] = useState('')
  const [editServiceDuration, setEditServiceDuration] = useState(45)
  const [editServicePrice, setEditServicePrice] = useState(60)
  const [editServiceProId, setEditServiceProId] = useState('')
  const [savingService, setSavingService] = useState(false)

  // Novo Agendamento pelo Admin
  const [bookClientId, setBookClientId] = useState(clients[0]?.id || '')
  const [bookProId, setBookProId] = useState(professionals[0]?.id || '')
  const [bookServiceId, setBookServiceId] = useState(services[0]?.id || '')
  const [bookDate, setBookDate] = useState(new Date().toISOString().split('T')[0])
  const [bookTime, setBookTime] = useState('10:00')
  const [bookingLoading, setBookingLoading] = useState(false)

  // Dados calculados para hoje e esta semana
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

  // Filtragem dos Agendamentos para o Gráfico
  const chartData = useMemo(() => {
    const now = new Date()
    let filtered = appointments

    if (chartProFilter !== 'all') {
      filtered = filtered.filter((a) => a.proId === chartProFilter)
    }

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

    const byPro: Record<string, number> = {}
    professionals.forEach((p) => {
      byPro[p.name] = filtered.filter((a) => a.proId === p.id).length
    })

    return {
      total: filtered.length,
      confirmed,
      pending,
      completed,
      cancelled,
      byPro,
    }
  }, [appointments, chartPeriod, chartProFilter, todayStr, professionals])

  async function generateInvite() {
    setGenerating(true)
    try {
      const res = await fetch(`/api/tenant/${slug}/invite`, { method: 'POST' })
      const data = await res.json()
      const link = `${window.location.origin}/register/${data?.token ?? ''}`
      setInviteLink(link)
      toast.success('Link gerado!')
    } catch {
      toast.error('Erro ao gerar link')
    } finally {
      setGenerating(false)
    }
  }

  // --- Handlers de Ações de Clientes ---
  function openEditClientModal(client: ClientRow) {
    setEditingClient(client)
    setEditClientName(client.name)
    setEditClientEmail(client.email)
    setEditClientPhone(client.phone || '')
    setEditClientProId(client.primaryProId || 'none')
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
          primaryProId: editClientProId === 'none' ? null : editClientProId,
        }),
      })
      if (!res.ok) {
        toast.error('Erro ao atualizar dados do cliente')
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
          primaryProId: clientPrimaryProId === 'none' ? null : clientPrimaryProId,
        }),
      })
      if (!res.ok) {
        const d = await res.json()
        toast.error(d?.error ?? 'Erro ao cadastrar cliente')
        return
      }
      toast.success('Cliente cadastrado com sucesso!')
      setShowClientForm(false)
      setClientNameInput('')
      setClientEmailInput('')
      setClientPhoneInput('')
      setClientPrimaryProId('none')
      router.refresh()
    } catch {
      toast.error('Erro')
    } finally {
      setCreatingClient(false)
    }
  }

  // --- Handlers de Ações de Profissionais ---
  function openEditProModal(pro: ProRow) {
    setEditingPro(pro)
    setEditProName(pro.name)
    setEditProEmail(pro.email)
    setEditProSpecialties(pro.specialties || '')
    setEditProActive(pro.active)
  }

  async function handleSavePro() {
    if (!editingPro) return
    setSavingPro(true)
    try {
      const res = await fetch(`/api/tenant/${slug}/professionals/${editingPro.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editProName,
          email: editProEmail,
          specialties: editProSpecialties,
          active: editProActive,
        }),
      })
      if (!res.ok) {
        toast.error('Erro ao salvar alterações do profissional')
        return
      }
      toast.success('Profissional atualizado com sucesso!')
      setEditingPro(null)
      router.refresh()
    } catch {
      toast.error('Erro')
    } finally {
      setSavingPro(false)
    }
  }

  async function createPro() {
    if (!proName || !proEmail || !proPass) {
      toast.error('Preencha nome, email e senha')
      return
    }
    setCreatingPro(true)
    try {
      const res = await fetch(`/api/tenant/${slug}/professionals`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: proName,
          email: proEmail,
          password: proPass,
          specialties: proSpecialties,
        }),
      })
      if (!res.ok) {
        const d = await res.json()
        toast.error(d?.error ?? 'Erro ao criar profissional')
        return
      }
      toast.success('Profissional cadastrado com sucesso!')
      setShowProForm(false)
      setProName('')
      setProEmail('')
      setProPass('')
      setProSpecialties('')
      router.refresh()
    } catch {
      toast.error('Erro ao criar')
    } finally {
      setCreatingPro(false)
    }
  }

  // --- Handlers de Ações de Procedimentos / Serviços ---
  function openEditServiceModal(svc: SvcRow) {
    setEditingService(svc)
    setEditServiceName(svc.name)
    setEditServiceDesc(svc.description || '')
    setEditServiceDuration(svc.duration || 45)
    setEditServicePrice(svc.price || 0)
    setEditServiceProId(svc.professionalId)
  }

  async function handleSaveService() {
    if (!editingService) return
    setSavingService(true)
    try {
      const res = await fetch(`/api/tenant/${slug}/services/${editingService.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editServiceName,
          description: editServiceDesc,
          duration: Number(editServiceDuration),
          price: Number(editServicePrice),
          professionalId: editServiceProId,
        }),
      })
      if (!res.ok) {
        toast.error('Erro ao salvar alterações do serviço')
        return
      }
      toast.success('Procedimento atualizado com sucesso!')
      setEditingService(null)
      router.refresh()
    } catch {
      toast.error('Erro')
    } finally {
      setSavingService(false)
    }
  }

  async function createService() {
    if (!serviceName || !serviceProId) {
      toast.error('Preencha o nome do procedimento e selecione o profissional')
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
          price: Number(servicePrice),
          professionalId: serviceProId,
        }),
      })
      if (!res.ok) {
        const d = await res.json()
        toast.error(d?.error ?? 'Erro ao cadastrar serviço')
        return
      }
      toast.success('Procedimento cadastrado com sucesso!')
      setShowServiceForm(false)
      setServiceName('')
      setServiceDesc('')
      router.refresh()
    } catch {
      toast.error('Erro ao cadastrar')
    } finally {
      setCreatingService(false)
    }
  }

  async function saveSchedule() {
    if (!scheduleProId || !scheduleStart || !scheduleEnd) {
      toast.error('Preencha todos os campos do horário')
      return
    }
    setCreatingSchedule(true)
    try {
      const res = await fetch(`/api/tenant/${slug}/schedules`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          professionalId: scheduleProId,
          dayOfWeek: Number(scheduleDay),
          startTime: scheduleStart,
          endTime: scheduleEnd,
        }),
      })
      if (!res.ok) {
        const d = await res.json()
        toast.error(d?.error ?? 'Erro ao salvar horário')
        return
      }
      toast.success('Horário de funcionamento atualizado!')
      setShowScheduleForm(false)
      router.refresh()
    } catch {
      toast.error('Erro ao salvar')
    } finally {
      setCreatingSchedule(false)
    }
  }

  async function handleCreateBooking() {
    if (!bookProId || !bookServiceId || !bookDate || !bookTime) {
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
          professionalId: bookProId,
          serviceId: bookServiceId,
          date: bookDate,
          startTime: bookTime,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data?.error ?? 'Erro ao realizar agendamento')
        return
      }
      toast.success('Agendamento realizado e horário reservado na agenda!')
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
      <div className="flex items-center gap-2 px-4 py-6">
        <Sparkles className="h-6 w-6 text-primary" />
        <span className="font-display text-lg font-bold truncate">{tenantName}</span>
      </div>
      <nav className="flex-1 space-y-1 px-3">
        <Button
          variant={activeTab === 'overview' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('overview')}
        >
          <CalendarDays className="h-4 w-4" /> Visão Geral & Gráficos
        </Button>
        <Button
          variant={activeTab === 'appts_today' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('appts_today')}
        >
          <Clock className="h-4 w-4" /> Agendamentos Hoje ({todayAppts.length})
        </Button>
        <Button
          variant={activeTab === 'appts_week' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('appts_week')}
        >
          <Calendar className="h-4 w-4" /> Todos Agendamentos ({appointments.length})
        </Button>
        <Button
          variant={activeTab === 'clients' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('clients')}
        >
          <Users className="h-4 w-4" /> Clientes ({clients.length})
        </Button>
        <Button
          variant={activeTab === 'pros' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('pros')}
        >
          <UserCheck className="h-4 w-4" /> Profissionais ({professionals.length})
        </Button>
        <Button
          variant={activeTab === 'services' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('services')}
        >
          <Scissors className="h-4 w-4" /> Procedimentos ({services.length})
        </Button>
        <Button
          variant={activeTab === 'schedules' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('schedules')}
        >
          <Clock className="h-4 w-4" /> Horários de Funcionamento
        </Button>
        <Link href={`/${slug}/admin/settings`}>
          <Button variant="ghost" className="w-full justify-start gap-2">
            <Settings className="h-4 w-4" /> Dados do Salão
          </Button>
        </Link>
      </nav>
      <div className="border-t p-3 space-y-2">
        <ThemeToggle />
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start gap-2"
          onClick={() => signOut({ redirectTo: '/' })}
        >
          <LogOut className="h-4 w-4" /> Sair
        </Button>
      </div>
    </div>
  )

  return (
    <AppShell sidebar={sidebar}>
      <div className="space-y-6 min-w-0 max-w-full">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <PageHeader
            title={`Painel Administrativo - ${tenantName}`}
            description="Controle total de procedimentos, profissionais, horários e clientes"
          />
          <div className="flex items-center gap-2">
            <Button size="sm" className="gap-1.5" onClick={() => setActiveTab('new_booking')}>
              <Plus className="h-4 w-4" /> Novo Agendamento
            </Button>
          </div>
        </div>

        {/* CARDS INDICADORES CLICÁVEIS */}
        <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              id: 'today',
              label: 'Agendamentos Hoje',
              value: todayAppts.length,
              sub: 'Clique para ver a lista de hoje',
              icon: Clock,
              tab: 'appts_today' as const,
            },
            {
              id: 'week',
              label: 'Esta Semana',
              value: weekAppts.length,
              sub: 'Clique para ver a lista semanal',
              icon: CalendarDays,
              tab: 'appts_week' as const,
            },
            {
              id: 'clients',
              label: 'Clientes Cadastrados',
              value: clients.length,
              sub: 'Clique para gerenciar clientes',
              icon: Users,
              tab: 'clients' as const,
            },
            {
              id: 'pros',
              label: 'Equipe de Profissionais',
              value: professionals.length,
              sub: 'Clique para gerenciar a equipe',
              icon: UserCheck,
              tab: 'pros' as const,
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
                <SelectItem value="appts_week">Agendamentos</SelectItem>
                <SelectItem value="clients">Clientes</SelectItem>
                <SelectItem value="pros">Profissionais</SelectItem>
                <SelectItem value="services">Procedimentos</SelectItem>
                <SelectItem value="schedules">Horários</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Desktop (>= 768px): Barra de abas horizontal */}
          <TabsList className="hidden md:grid grid-cols-4 sm:grid-cols-7 w-full max-w-4xl">
            <TabsTrigger value="overview">Visão Geral</TabsTrigger>
            <TabsTrigger value="appts_today">Hoje ({todayAppts.length})</TabsTrigger>
            <TabsTrigger value="appts_week">Agendamentos</TabsTrigger>
            <TabsTrigger value="clients">Clientes</TabsTrigger>
            <TabsTrigger value="pros">Profissionais</TabsTrigger>
            <TabsTrigger value="services">Procedimentos</TabsTrigger>
            <TabsTrigger value="schedules">Horários</TabsTrigger>
          </TabsList>

          {/* ABA 1: VISÃO GERAL + GRÁFICO DINÂMICO DE AGENDAMENTOS */}
          <TabsContent value="overview" className="space-y-6 pt-4">
            <Card className="border-border shadow-sm">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="h-5 w-5 text-primary" /> Análise e Gráfico de Agendamentos
                  </CardTitle>
                  <CardDescription>
                    Distribuição por período e produtividade por profissional
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Select value={chartPeriod} onValueChange={(v: any) => setChartPeriod(v)}>
                    <SelectTrigger className="w-32 h-8 text-xs">
                      <SelectValue placeholder="Período" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="day">Hoje (Dia)</SelectItem>
                      <SelectItem value="week">Esta Semana</SelectItem>
                      <SelectItem value="month">Este Mês</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={chartProFilter} onValueChange={setChartProFilter}>
                    <SelectTrigger className="w-40 h-8 text-xs">
                      <SelectValue placeholder="Profissional" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos Profissionais</SelectItem>
                      {professionals.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </CardHeader>

              <CardContent className="space-y-6 pt-2">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-lg bg-muted/30 border">
                  <div>
                    <span className="text-xs text-muted-foreground">Total no Período</span>
                    <p className="text-2xl font-bold">{chartData.total}</p>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">Confirmados</span>
                    <p className="text-2xl font-bold text-green-600">{chartData.confirmed}</p>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">Pendentes</span>
                    <p className="text-2xl font-bold text-amber-500">{chartData.pending}</p>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">Cancelados</span>
                    <p className="text-2xl font-bold text-red-500">{chartData.cancelled}</p>
                  </div>
                </div>

                <div className="space-y-3">
                  <h4 className="text-sm font-semibold">Agendamentos por Profissional</h4>
                  <div className="space-y-2">
                    {Object.entries(chartData.byPro).map(([proName, count]) => {
                      const pct = chartData.total > 0 ? Math.round((count / chartData.total) * 100) : 0
                      return (
                        <div key={proName} className="space-y-1">
                          <div className="flex justify-between text-xs font-medium">
                            <span>{proName}</span>
                            <span>{count} agendamentos ({pct}%)</span>
                          </div>
                          <div className="w-full bg-muted rounded-full h-3 overflow-hidden">
                            <div
                              className="bg-primary h-full transition-all duration-500 rounded-full"
                              style={{ width: `${Math.max(pct, count > 0 ? 5 : 0)}%` }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Link2 className="h-5 w-5 text-primary" /> Link de Convite de Clientes
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Envie este link para novos clientes se cadastrarem diretamente na sua unidade.
                  </p>
                  <div className="flex gap-2">
                    <Button onClick={generateInvite} disabled={generating} size="sm">
                      {generating ? 'Gerando...' : 'Gerar Link'}
                    </Button>
                    {inviteLink && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          navigator?.clipboard?.writeText?.(inviteLink)
                          toast.success('Link copiado com sucesso!')
                        }}
                      >
                        <Copy className="mr-1 h-3 w-3" /> Copiar
                      </Button>
                    )}
                  </div>
                  {inviteLink && <Input readOnly value={inviteLink} className="text-xs" />}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-primary" /> Procedimentos Mais Populares
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {services.slice(0, 4).map((s) => (
                    <div key={s.id} className="flex justify-between items-center text-sm p-2 rounded bg-muted/40">
                      <div>
                        <span className="font-medium">{s.name}</span>
                        <span className="text-xs text-muted-foreground block">{s.duration} min · {s.professionalName}</span>
                      </div>
                      <span className="font-semibold text-primary">R$ {s.price.toFixed(2)}</span>
                    </div>
                  ))}
                  {services.length === 0 && <p className="text-sm text-muted-foreground">Nenhum procedimento cadastrado.</p>}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* ABA 2: AGENDAMENTOS DE HOJE */}
          <TabsContent value="appts_today" className="space-y-4 pt-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Agendamentos de Hoje ({todayAppts.length})</CardTitle>
                  <CardDescription>Atendimentos marcados para a data de hoje</CardDescription>
                </div>
                <Button size="sm" onClick={() => setActiveTab('new_booking')} className="gap-1">
                  <Plus className="h-4 w-4" /> Novo Agendamento
                </Button>
              </CardHeader>
              <CardContent>
                {todayAppts.length === 0 ? (
                  <p className="text-center py-8 text-muted-foreground">Nenhum atendimento agendado para hoje.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b bg-muted/50 text-muted-foreground">
                        <tr>
                          <th className="p-3">Horário Reservado</th>
                          <th className="p-3">Cliente</th>
                          <th className="p-3">Profissional</th>
                          <th className="p-3">Procedimento</th>
                          <th className="p-3">Duração</th>
                          <th className="p-3">Valor</th>
                          <th className="p-3">Status</th>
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
                            <td className="p-3">{a.proName}</td>
                            <td className="p-3">{a.serviceName}</td>
                            <td className="p-3">{a.duration} min</td>
                            <td className="p-3 font-medium">R$ {a.price.toFixed(2)}</td>
                            <td className="p-3">
                              <Badge variant={a.status === 'CONFIRMED' ? 'default' : 'secondary'}>
                                {a.status}
                              </Badge>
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

          {/* ABA 3: TODOS OS AGENDAMENTOS (ANALÍTICO) */}
          <TabsContent value="appts_week" className="space-y-4 pt-4">
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <CardTitle>Painel Geral de Agendamentos ({appointments.length})</CardTitle>
                  <CardDescription>Histórico e próximos agendamentos do salão</CardDescription>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Buscar cliente, profissional ou serviço..."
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
                        <th className="p-3">Profissional</th>
                        <th className="p-3">Procedimento</th>
                        <th className="p-3">Duração</th>
                        <th className="p-3">Valor</th>
                        <th className="p-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {appointments
                        .filter(
                          (a) =>
                            a.clientName.toLowerCase().includes(apptSearch.toLowerCase()) ||
                            a.proName.toLowerCase().includes(apptSearch.toLowerCase()) ||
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
                            <td className="p-3">{a.proName}</td>
                            <td className="p-3">{a.serviceName}</td>
                            <td className="p-3">{a.duration} min</td>
                            <td className="p-3 font-medium">R$ {a.price.toFixed(2)}</td>
                            <td className="p-3">
                              <Badge variant={a.status === 'CONFIRMED' ? 'default' : 'secondary'}>
                                {a.status}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA 4: CLIENTES (COM ATALHO DE EDIÇÃO E VÍNCULO AO PROFISSIONAL) */}
          <TabsContent value="clients" className="space-y-4 pt-4">
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <CardTitle>Clientes Cadastrados ({clients.length})</CardTitle>
                  <CardDescription>Base de clientes e seus profissionais de referência</CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative w-64">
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
                      <Button size="sm" className="gap-1">
                        <Plus className="h-4 w-4" /> Novo Cliente
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Cadastrar Novo Cliente</DialogTitle>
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
                        <div className="space-y-2">
                          <Label className="text-primary font-medium">Vincular a um Profissional de Referência</Label>
                          <Select value={clientPrimaryProId} onValueChange={setClientPrimaryProId}>
                            <SelectTrigger>
                              <SelectValue placeholder="Selecione o profissional de referência" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Nenhum (Livre / Geral)</SelectItem>
                              {professionals.map((p) => (
                                <SelectItem key={p.id} value={p.id}>
                                  {p.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <Button className="w-full" onClick={createClient} disabled={creatingClient}>
                          {creatingClient ? 'Salvando...' : 'Salvar Cliente'}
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
                        <th className="p-3 font-semibold text-primary">Profissional Vinculado</th>
                        <th className="p-3">Cadastrado em</th>
                        <th className="p-3 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {clients
                        .filter(
                          (c) =>
                            c.name.toLowerCase().includes(clientSearch.toLowerCase()) ||
                            c.email.toLowerCase().includes(clientSearch.toLowerCase()) ||
                            (c.primaryProName && c.primaryProName.toLowerCase().includes(clientSearch.toLowerCase()))
                        )
                        .map((c) => (
                          <tr key={c.id} className="hover:bg-muted/30">
                            <td className="p-3 font-medium">{c.name}</td>
                            <td className="p-3">{c.email}</td>
                            <td className="p-3 text-muted-foreground">{c.phone || '—'}</td>
                            <td className="p-3">
                              {c.primaryProName ? (
                                <Badge variant="secondary" className="gap-1">
                                  <UserCheck className="h-3 w-3 text-primary" /> {c.primaryProName}
                                </Badge>
                              ) : (
                                <span className="text-xs text-muted-foreground">Nenhum vinculado</span>
                              )}
                            </td>
                            <td className="p-3 text-xs text-muted-foreground">
                              <SafeDate date={c.createdAt} options={{ dateStyle: 'short' }} />
                            </td>
                            <td className="p-3 text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openEditClientModal(c)}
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

          {/* ABA 5: PROFISSIONAIS (COM ATALHO DE EDIÇÃO) */}
          <TabsContent value="pros" className="space-y-4 pt-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Equipe de Profissionais ({professionals.length})</CardTitle>
                  <CardDescription>Gerencie o cadastro, status e especialidades da equipe</CardDescription>
                </div>
                <Dialog open={showProForm} onOpenChange={setShowProForm}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="gap-1">
                      <UserPlus className="h-4 w-4" /> Novo Profissional
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Adicionar Profissional à Equipe</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 pt-2">
                      <div className="space-y-2">
                        <Label>Nome Completo</Label>
                        <Input value={proName} onChange={(e) => setProName(e.target.value)} />
                      </div>
                      <div className="space-y-2">
                        <Label>E-mail de Acesso</Label>
                        <Input type="email" value={proEmail} onChange={(e) => setProEmail(e.target.value)} />
                      </div>
                      <div className="space-y-2">
                        <Label>Senha Inicial</Label>
                        <Input type="password" value={proPass} onChange={(e) => setProPass(e.target.value)} />
                      </div>
                      <div className="space-y-2">
                        <Label>Especialidades (separadas por vírgula)</Label>
                        <Input
                          placeholder="Ex: Cabeleireiro, Manicure, Barba"
                          value={proSpecialties}
                          onChange={(e) => setProSpecialties(e.target.value)}
                        />
                      </div>
                      <Button className="w-full" onClick={createPro} disabled={creatingPro}>
                        {creatingPro ? 'Cadastrando...' : 'Cadastrar Profissional'}
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </CardHeader>
              <CardContent className="space-y-3">
                {professionals.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-4 rounded-lg bg-muted/40 border gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-base">{p.name}</span>
                        <Badge variant={p.active ? 'default' : 'secondary'}>
                          {p.active ? 'Ativo' : 'Inativo'}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">{p.email}</p>
                      <p className="text-xs text-primary font-medium mt-1">
                        Especialidades: {p.specialties || 'Geral'}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {p.servicesCount} procedimentos cadastrados · {p.appointmentsCount} atendimentos
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEditProModal(p)}
                        className="gap-1"
                      >
                        <Edit className="h-3.5 w-3.5" /> Editar Cadastro
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA 6: CADASTRO DE PROCEDIMENTOS / SERVIÇOS (COM ATALHO DE EDIÇÃO) */}
          <TabsContent value="services" className="space-y-4 pt-4">
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <CardTitle>Cadastro de Procedimentos & Serviços</CardTitle>
                  <CardDescription>
                    Configure os serviços oferecidos e o tempo de duração de cada um para evitar conflitos na agenda
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative w-64">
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
                      <Button size="sm" className="gap-1">
                        <Plus className="h-4 w-4" /> Novo Procedimento
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Cadastrar Procedimento / Serviço</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-4 pt-2">
                        <div className="space-y-2">
                          <Label>Profissional Responsável</Label>
                          <Select value={serviceProId} onValueChange={setServiceProId}>
                            <SelectTrigger>
                              <SelectValue placeholder="Selecione o profissional" />
                            </SelectTrigger>
                            <SelectContent>
                              {professionals.map((p) => (
                                <SelectItem key={p.id} value={p.id}>
                                  {p.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-2">
                          <Label>Nome do Procedimento</Label>
                          <Input
                            placeholder="Ex: Corte Masculino, Mechas, Escova"
                            value={serviceName}
                            onChange={(e) => setServiceName(e.target.value)}
                          />
                        </div>

                        <div className="space-y-2">
                          <Label>Descrição / Detalhes</Label>
                          <Input
                            placeholder="Breve descrição do que está incluso"
                            value={serviceDesc}
                            onChange={(e) => setServiceDesc(e.target.value)}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label className="text-primary font-semibold">
                              ⏱️ Duração / Tempo de Reserva (minutos)
                            </Label>
                            <Input
                              type="number"
                              min={5}
                              step={5}
                              value={serviceDuration}
                              onChange={(e) => setServiceDuration(Number(e.target.value))}
                            />
                            <span className="text-[11px] text-muted-foreground block">
                              Bloqueia este tempo na agenda do profissional ao agendar
                            </span>
                          </div>
                          <div className="space-y-2">
                            <Label>Preço (R$)</Label>
                            <Input
                              type="number"
                              step="0.01"
                              value={servicePrice}
                              onChange={(e) => setServicePrice(Number(e.target.value))}
                            />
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
                        <th className="p-3">Profissional</th>
                        <th className="p-3 font-semibold text-primary">Duração Reservada</th>
                        <th className="p-3">Valor</th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {services
                        .filter(
                          (s) =>
                            s.name.toLowerCase().includes(serviceSearch.toLowerCase()) ||
                            s.professionalName.toLowerCase().includes(serviceSearch.toLowerCase())
                        )
                        .map((s) => (
                          <tr key={s.id} className="hover:bg-muted/30">
                            <td className="p-3">
                              <span className="font-semibold block">{s.name}</span>
                              <span className="text-xs text-muted-foreground">{s.description || 'Sem descrição'}</span>
                            </td>
                            <td className="p-3">{s.professionalName}</td>
                            <td className="p-3 font-semibold text-primary">
                              ⏱️ {s.duration} minutos
                            </td>
                            <td className="p-3 font-medium">R$ {s.price.toFixed(2)}</td>
                            <td className="p-3">
                              <Badge variant={s.active ? 'default' : 'secondary'}>
                                {s.active ? 'Ativo' : 'Inativo'}
                              </Badge>
                            </td>
                            <td className="p-3 text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openEditServiceModal(s)}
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

          {/* ABA 7: HORÁRIOS DE FUNCIONAMENTO */}
          <TabsContent value="schedules" className="space-y-4 pt-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Horários de Funcionamento por Profissional</CardTitle>
                  <CardDescription>
                    Defina os horários de início e término dos atendimentos para cada dia da semana
                  </CardDescription>
                </div>
                <Dialog open={showScheduleForm} onOpenChange={setShowScheduleForm}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="gap-1">
                      <Plus className="h-4 w-4" /> Configurar Horário
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Definir Horário de Atendimento</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 pt-2">
                      <div className="space-y-2">
                        <Label>Profissional</Label>
                        <Select value={scheduleProId} onValueChange={setScheduleProId}>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione o profissional" />
                          </SelectTrigger>
                          <SelectContent>
                            {professionals.map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <Label>Dia da Semana</Label>
                        <Select value={String(scheduleDay)} onValueChange={(v) => setScheduleDay(Number(v))}>
                          <SelectTrigger>
                            <SelectValue placeholder="Dia da semana" />
                          </SelectTrigger>
                          <SelectContent>
                            {dayNames.map((name, idx) => (
                              <SelectItem key={idx} value={String(idx)}>
                                {name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Início (Abertura)</Label>
                          <Input
                            type="time"
                            value={scheduleStart}
                            onChange={(e) => setScheduleStart(e.target.value)}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Término (Fechamento)</Label>
                          <Input
                            type="time"
                            value={scheduleEnd}
                            onChange={(e) => setScheduleEnd(e.target.value)}
                          />
                        </div>
                      </div>

                      <Button className="w-full" onClick={saveSchedule} disabled={creatingSchedule}>
                        {creatingSchedule ? 'Salvando...' : 'Salvar Horário'}
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b bg-muted/50 text-muted-foreground">
                      <tr>
                        <th className="p-3">Profissional</th>
                        <th className="p-3">Dia da Semana</th>
                        <th className="p-3">Horário de Início</th>
                        <th className="p-3">Horário de Término</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {schedules.map((s) => (
                        <tr key={s.id} className="hover:bg-muted/30">
                          <td className="p-3 font-medium">{s.professionalName}</td>
                          <td className="p-3 font-semibold text-primary">{dayNames[s.dayOfWeek]}</td>
                          <td className="p-3">{s.startTime}</td>
                          <td className="p-3">{s.endTime}</td>
                        </tr>
                      ))}
                      {schedules.length === 0 && (
                        <tr>
                          <td colSpan={4} className="p-4 text-center text-muted-foreground">
                            Nenhum horário cadastrado. Clique em &quot;Configurar Horário&quot; acima.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA EXTRA: NOVO AGENDAMENTO RÁPIDO PELO ADMIN */}
          <TabsContent value="new_booking" className="space-y-4 pt-4">
            <Card className="max-w-xl mx-auto border-primary/30">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CalendarDays className="h-5 w-5 text-primary" /> Realizar Agendamento pelo Salão
                </CardTitle>
                <CardDescription>
                  Selecione o cliente, profissional e procedimento para reservar na grade sem conflitos de horário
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
                  <Label>Profissional</Label>
                  <Select value={bookProId} onValueChange={setBookProId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o profissional" />
                    </SelectTrigger>
                    <SelectContent>
                      {professionals.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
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
                      {services
                        .filter((s) => !bookProId || s.professionalId === bookProId)
                        .map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.name} ({s.duration} min - R$ {s.price.toFixed(2)})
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

                {bookProId && bookServiceId && bookDate && (
                  <div className="pt-2">
                    <CalendarTimePicker
                      slug={slug}
                      professionalId={bookProId}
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

        {/* MODAL 1: EDITAR CLIENTE (COM VÍNCULO AO PROFISSIONAL) */}
        <Dialog open={!!editingClient} onOpenChange={(open) => !open && setEditingClient(null)}>
          <DialogContent>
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
              <div className="space-y-2">
                <Label className="text-primary font-semibold">Profissional de Referência (Vinculado)</Label>
                <Select value={editClientProId} onValueChange={setEditClientProId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o profissional" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nenhum (Livre / Geral)</SelectItem>
                    {professionals.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <span className="text-[11px] text-muted-foreground block">
                  Define o profissional preferencial do cliente ao agendar serviços
                </span>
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

        {/* MODAL 2: EDITAR PROFISSIONAL */}
        <Dialog open={!!editingPro} onOpenChange={(open) => !open && setEditingPro(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Edit className="h-5 w-5 text-primary" /> Editar Cadastro do Profissional
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="space-y-2">
                <Label>Nome Completo</Label>
                <Input value={editProName} onChange={(e) => setEditProName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>E-mail</Label>
                <Input type="email" value={editProEmail} onChange={(e) => setEditProEmail(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Especialidades (separadas por vírgula)</Label>
                <Input value={editProSpecialties} onChange={(e) => setEditProSpecialties(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={editProActive ? 'active' : 'inactive'} onValueChange={(v) => setEditProActive(v === 'active')}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Ativo</SelectItem>
                    <SelectItem value="inactive">Inativo</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <Button variant="outline" onClick={() => setEditingPro(null)}>Cancelar</Button>
                <Button onClick={handleSavePro} disabled={savingPro}>
                  {savingPro ? 'Salvando...' : 'Salvar Alterações'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* MODAL 3: EDITAR PROCEDIMENTO / SERVIÇO */}
        <Dialog open={!!editingService} onOpenChange={(open) => !open && setEditingService(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Edit className="h-5 w-5 text-primary" /> Editar Procedimento
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="space-y-2">
                <Label>Profissional Responsável</Label>
                <Select value={editServiceProId} onValueChange={setEditServiceProId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o profissional" />
                  </SelectTrigger>
                  <SelectContent>
                    {professionals.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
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
                  <Input
                    type="number"
                    min={5}
                    step={5}
                    value={editServiceDuration}
                    onChange={(e) => setEditServiceDuration(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Preço (R$)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={editServicePrice}
                    onChange={(e) => setEditServicePrice(Number(e.target.value))}
                  />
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
