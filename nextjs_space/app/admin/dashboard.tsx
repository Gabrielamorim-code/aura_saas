'use client'

import { useState } from 'react'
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
  Building2,
  Users,
  Calendar,
  Plus,
  Sparkles,
  LogOut,
  Search,
  ToggleLeft,
  ToggleRight,
  ExternalLink,
  Edit,
  Eye,
  Scissors,
  Clock,
  UserCheck,
  ShieldAlert,
  ArrowRight,
  MessageSquare,
} from 'lucide-react'
import { signOut } from 'next-auth/react'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { SafeDate } from '@/components/safe-format'
import Link from 'next/link'

export interface TenantRow {
  id: string
  slug: string
  name: string
  phone: string
  address: string
  inactivityDays: number
  active: boolean
  createdAt: string
  users: number
  professionals: number
  appointments: number
  services: number
}

export interface UserRow {
  id: string
  name: string
  email: string
  phone: string
  role: string
  createdAt: string
  tenantName: string
  tenantSlug: string
}

export interface AppointmentRow {
  id: string
  tenantName: string
  clientName: string
  clientPhone: string
  proName: string
  serviceName: string
  price: number
  date: string
  startTime: string
  endTime: string
  status: string
}

export function SuperAdminDashboard({
  tenants,
  allUsers,
  allAppointments,
}: {
  tenants: TenantRow[]
  allUsers: UserRow[]
  allAppointments: AppointmentRow[]
}) {
  const [activeTab, setActiveTab] = useState<'overview' | 'saloes' | 'usuarios' | 'agendamentos' | 'simulador'>('overview')
  const [signingOut, setSigningOut] = useState(false)
  const [search, setSearch] = useState('')
  const [userSearch, setUserSearch] = useState('')
  const [apptSearch, setApptSearch] = useState('')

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

  // Modal Novo Salão
  const [showCreate, setShowCreate] = useState(false)
  const [newName, setNewName] = useState('')
  const [newSlug, setNewSlug] = useState('')
  const [newPhone, setNewPhone] = useState('')
  const [newAddress, setNewAddress] = useState('')
  const [creating, setCreating] = useState(false)

  // Modal / Edição de Salão
  const [editingTenant, setEditingTenant] = useState<TenantRow | null>(null)
  const [editName, setEditName] = useState('')
  const [editSlug, setEditSlug] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [editAddress, setEditAddress] = useState('')
  const [editInactivityDays, setEditInactivityDays] = useState(30)
  const [savingEdit, setSavingEdit] = useState(false)

  // Seleção de Salão para o SuperAdmin navegar nas telas de menor privilégio
  const [selectedTenantSlug, setSelectedTenantSlug] = useState(tenants[0]?.slug ?? '')

  const router = useRouter()

  const filteredTenants = tenants.filter(
    (t) =>
      t.name?.toLowerCase()?.includes(search?.toLowerCase() ?? '') ||
      t.slug?.toLowerCase()?.includes(search?.toLowerCase() ?? '')
  )

  const filteredUsers = allUsers.filter(
    (u) =>
      u.name?.toLowerCase()?.includes(userSearch?.toLowerCase() ?? '') ||
      u.email?.toLowerCase()?.includes(userSearch?.toLowerCase() ?? '') ||
      u.tenantName?.toLowerCase()?.includes(userSearch?.toLowerCase() ?? '') ||
      u.role?.toLowerCase()?.includes(userSearch?.toLowerCase() ?? '')
  )

  const filteredAppts = allAppointments.filter(
    (a) =>
      a.clientName?.toLowerCase()?.includes(apptSearch?.toLowerCase() ?? '') ||
      a.tenantName?.toLowerCase()?.includes(apptSearch?.toLowerCase() ?? '') ||
      a.proName?.toLowerCase()?.includes(apptSearch?.toLowerCase() ?? '') ||
      a.serviceName?.toLowerCase()?.includes(apptSearch?.toLowerCase() ?? '')
  )

  async function createTenant() {
    if (!newName || !newSlug) {
      toast.error('Preencha nome e slug')
      return
    }
    setCreating(true)
    try {
      const res = await fetch('/api/admin/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName, slug: newSlug }),
      })
      if (!res.ok) {
        const d = await res.json()
        toast.error(d?.error ?? 'Erro ao criar salão')
        return
      }
      toast.success('Salão criado com sucesso!')
      setShowCreate(false)
      setNewName('')
      setNewSlug('')
      setActiveTab('overview')
      router.refresh()
    } catch {
      toast.error('Erro ao criar')
    } finally {
      setCreating(false)
    }
  }

  function openEditModal(tenant: TenantRow) {
    setEditingTenant(tenant)
    setEditName(tenant.name)
    setEditSlug(tenant.slug)
    setEditPhone(tenant.phone || '')
    setEditAddress(tenant.address || '')
    setEditInactivityDays(tenant.inactivityDays || 30)
  }

  async function handleSaveTenant() {
    if (!editingTenant) return
    setSavingEdit(true)
    try {
      const res = await fetch(`/api/admin/tenants/${editingTenant.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName,
          slug: editSlug,
          phone: editPhone,
          address: editAddress,
          inactivityDays: editInactivityDays,
        }),
      })
      if (!res.ok) {
        const err = await res.json()
        toast.error(err?.error ?? 'Erro ao atualizar dados do salão')
        return
      }
      toast.success('Dados do salão atualizados com sucesso!')
      setEditingTenant(null)
      setActiveTab('overview')
      router.refresh()
    } catch {
      toast.error('Erro ao atualizar salão')
    } finally {
      setSavingEdit(false)
    }
  }

  async function toggleTenant(id: string, active: boolean) {
    try {
      await fetch(`/api/admin/tenants/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !active }),
      })
      router.refresh()
      toast.success(active ? 'Salão desativado' : 'Salão ativado')
    } catch {
      toast.error('Erro ao alterar status')
    }
  }

  const roleBadgeColor: Record<string, 'default' | 'secondary' | 'outline' | 'destructive'> = {
    SUPER_ADMIN: 'destructive',
    ADMIN: 'default',
    PROFESSIONAL: 'secondary',
    CLIENT: 'outline',
  }

  const statusLabel: Record<string, string> = {
    PENDING: 'Pendente',
    CONFIRMED: 'Confirmado',
    COMPLETED: 'Concluído',
    CANCELLED: 'Cancelado',
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div data-sidebar-header className="flex items-center gap-2 px-4 py-6">
        <Sparkles className="h-6 w-6 text-primary" />
        <span className="font-display text-lg font-bold">Aura Admin</span>
      </div>
      <nav data-sidebar-nav className="flex-1 space-y-1 px-3">
        <Button
          variant={activeTab === 'overview' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('overview')}
        >
          <Building2 className="h-4 w-4" /> Visão Geral
        </Button>
        <Button
          variant={activeTab === 'saloes' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('saloes')}
        >
          <Building2 className="h-4 w-4" /> Salões ({tenants.length})
        </Button>
        <Button
          variant={activeTab === 'usuarios' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('usuarios')}
        >
          <Users className="h-4 w-4" /> Usuários ({allUsers.length})
        </Button>
        <Button
          variant={activeTab === 'agendamentos' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2"
          onClick={() => setActiveTab('agendamentos')}
        >
          <Calendar className="h-4 w-4" /> Agendamentos ({allAppointments.length})
        </Button>
        <Button
          variant={activeTab === 'simulador' ? 'secondary' : 'ghost'}
          className="w-full justify-start gap-2 text-primary font-medium"
          onClick={() => setActiveTab('simulador')}
        >
          <Eye className="h-4 w-4" /> Acessar Telas do Salão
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
      <div className="p-4 md:p-6 lg:p-8 space-y-6">
        <PageHeader
          title="Painel Super Admin"
          description="Gestão global, métricas analíticas e controle de todos os salões"
        />

        {/* INDICADORES / CARDS CLICÁVEIS */}
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              id: 'saloes',
              label: 'Salões',
              value: tenants.length,
              sub: 'Clique para ver dados analíticos',
              icon: Building2,
              tab: 'saloes' as const,
            },
            {
              id: 'usuarios',
              label: 'Usuários Cadastrados',
              value: allUsers.length,
              sub: 'Clique para ver dados analíticos',
              icon: Users,
              tab: 'usuarios' as const,
            },
            {
              id: 'agendamentos',
              label: 'Agendamentos',
              value: allAppointments.length,
              sub: 'Clique para ver dados analíticos',
              icon: Calendar,
              tab: 'agendamentos' as const,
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
                <CardContent className="flex items-center justify-between p-5">
                  <div className="flex items-center gap-4">
                    <div className="rounded-lg bg-primary/10 p-3">
                      <kpi.icon className="h-6 w-6 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">{kpi.label}</p>
                      <p className="text-3xl font-bold">{kpi.value}</p>
                      <p className="text-xs text-primary font-medium mt-0.5">{kpi.sub}</p>
                    </div>
                  </div>
                  <ArrowRight className="h-5 w-5 text-muted-foreground/50" />
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* ABAS ANALÍTICAS E TELAS */}
        <Tabs value={activeTab} onValueChange={(val: any) => setActiveTab(val)}>
          <TabsList className="grid grid-cols-5 w-full max-w-2xl">
            <TabsTrigger value="overview">Visão Geral</TabsTrigger>
            <TabsTrigger value="saloes">Salões</TabsTrigger>
            <TabsTrigger value="usuarios">Usuários</TabsTrigger>
            <TabsTrigger value="agendamentos">Agendamentos</TabsTrigger>
            <TabsTrigger value="simulador">Acessar Telas</TabsTrigger>
          </TabsList>

          {/* ABA 1: VISÃO GERAL / SALÕES RÁPIDOS */}
          <TabsContent value="overview" className="space-y-4 pt-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Salões Ativos & Recentes</CardTitle>
                  <CardDescription>Clique no salão para editar detalhes ou gerenciar seus módulos</CardDescription>
                </div>
                <Dialog open={showCreate} onOpenChange={setShowCreate}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="gap-1">
                      <Plus className="h-4 w-4" /> Novo Salão
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Criar Novo Salão</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 pt-2">
                      <div className="space-y-2">
                        <Label>Nome do Salão</Label>
                        <Input
                          placeholder="Ex: Studio Elegance"
                          value={newName}
                          onChange={(e) => setNewName(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Slug da URL (identificador)</Label>
                        <Input
                          placeholder="Ex: studio-elegance"
                          value={newSlug}
                          onChange={(e) => setNewSlug(e.target.value)}
                        />
                      </div>
                      <Button className="w-full" onClick={createTenant} disabled={creating}>
                        {creating ? 'Criando...' : 'Criar Salão'}
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </CardHeader>
              <CardContent className="space-y-3">
                {tenants.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-4 rounded-lg bg-muted/40 border hover:bg-muted/70 transition-colors gap-3"
                  >
                    <div
                      className="cursor-pointer flex-1"
                      onClick={() => openEditModal(t)}
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-base hover:text-primary transition-colors flex items-center gap-1.5">
                          {t.name} <Edit className="h-3.5 w-3.5 text-muted-foreground" />
                        </span>
                        <Badge variant={t.active ? 'default' : 'secondary'}>
                          {t.active ? 'Ativo' : 'Inativo'}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Slug: /{t.slug} {t.phone ? `· Tel: ${t.phone}` : ''}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {t.users} usuários · {t.professionals} profissionais · {t.services} serviços · {t.appointments} agendamentos
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditModal(t)}
                        className="gap-1"
                      >
                        <Edit className="h-3.5 w-3.5" /> Editar Cadastro
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleTenant(t.id, t.active)}
                        className="gap-1"
                      >
                        {t.active ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
                        {t.active ? 'Desativar' : 'Ativar'}
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA 2: TELA ANALÍTICA DE SALÕES */}
          <TabsContent value="saloes" className="space-y-4 pt-4">
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <CardTitle>Painel Analítico de Salões</CardTitle>
                  <CardDescription>
                    Exibição detalhada de métricas por unidade de atendimento
                  </CardDescription>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Filtrar salão por nome ou slug..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b bg-muted/50 text-muted-foreground">
                      <tr>
                        <th className="p-3">Salão / Slug</th>
                        <th className="p-3">Telefone / Endereço</th>
                        <th className="p-3 text-center">Profissionais</th>
                        <th className="p-3 text-center">Serviços</th>
                        <th className="p-3 text-center">Usuários</th>
                        <th className="p-3 text-center">Agendamentos</th>
                        <th className="p-3 text-center">Status</th>
                        <th className="p-3 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredTenants.map((t) => (
                        <tr key={t.id} className="hover:bg-muted/30 transition-colors">
                          <td className="p-3">
                            <span
                              onClick={() => openEditModal(t)}
                              className="font-medium text-foreground hover:underline cursor-pointer block"
                            >
                              {t.name}
                            </span>
                            <span className="text-xs text-muted-foreground">/{t.slug}</span>
                          </td>
                          <td className="p-3">
                            <span className="block">{t.phone || 'Sem telefone'}</span>
                            <span className="text-xs text-muted-foreground">{t.address || 'Sem endereço'}</span>
                          </td>
                          <td className="p-3 text-center font-semibold">{t.professionals}</td>
                          <td className="p-3 text-center font-semibold">{t.services}</td>
                          <td className="p-3 text-center font-semibold">{t.users}</td>
                          <td className="p-3 text-center font-semibold">{t.appointments}</td>
                          <td className="p-3 text-center">
                            <Badge variant={t.active ? 'default' : 'secondary'}>
                              {t.active ? 'Ativo' : 'Inativo'}
                            </Badge>
                          </td>
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openEditModal(t)}
                                title="Editar dados do salão"
                              >
                                <Edit className="h-3.5 w-3.5 mr-1" /> Editar
                              </Button>
                              <Link href={`/${t.slug}/admin`} target="_blank">
                                <Button size="sm" variant="ghost" title="Abrir painel administrativo deste salão">
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </Button>
                              </Link>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA 3: TELA ANALÍTICA DE USUÁRIOS */}
          <TabsContent value="usuarios" className="space-y-4 pt-4">
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <CardTitle>Painel Analítico de Usuários</CardTitle>
                  <CardDescription>
                    Todos os {allUsers.length} usuários cadastrados em qualquer salão ou no sistema central
                  </CardDescription>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Buscar por nome, email ou cargo..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    className="pl-9"
                  />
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
                        <th className="p-3">Perfil / Cargo</th>
                        <th className="p-3">Salão Vinculado</th>
                        <th className="p-3">Criado em</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredUsers.map((u) => (
                        <tr key={u.id} className="hover:bg-muted/30 transition-colors">
                          <td className="p-3 font-medium">{u.name}</td>
                          <td className="p-3">{u.email}</td>
                          <td className="p-3 text-muted-foreground">{u.phone || '—'}</td>
                          <td className="p-3">
                            <Badge variant={roleBadgeColor[u.role] || 'outline'}>
                              {u.role}
                            </Badge>
                          </td>
                          <td className="p-3">
                            {u.tenantSlug ? (
                              <span className="font-medium text-foreground">{u.tenantName}</span>
                            ) : (
                              <span className="text-muted-foreground text-xs">Geral (Super Admin)</span>
                            )}
                          </td>
                          <td className="p-3 text-muted-foreground text-xs">
                            <SafeDate date={u.createdAt} options={{ dateStyle: 'short' }} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA 4: TELA ANALÍTICA DE AGENDAMENTOS */}
          <TabsContent value="agendamentos" className="space-y-4 pt-4">
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <CardTitle>Painel Analítico de Agendamentos</CardTitle>
                  <CardDescription>
                    Histórico consolidado de agendamentos de todos os salões da rede
                  </CardDescription>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Buscar cliente, salão ou serviço..."
                    value={apptSearch}
                    onChange={(e) => setApptSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </CardHeader>
              <CardContent>
                {filteredAppts.length === 0 ? (
                  <p className="text-center py-8 text-muted-foreground">Nenhum agendamento encontrado.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b bg-muted/50 text-muted-foreground">
                        <tr>
                          <th className="p-3">Salão</th>
                          <th className="p-3">Cliente</th>
                          <th className="p-3">Profissional</th>
                          <th className="p-3">Serviço</th>
                          <th className="p-3">Data e Horário</th>
                          <th className="p-3">Valor</th>
                          <th className="p-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {filteredAppts.map((a) => (
                          <tr key={a.id} className="hover:bg-muted/30 transition-colors">
                            <td className="p-3 font-semibold">{a.tenantName}</td>
                            <td className="p-3">
                              <span className="font-medium block">{a.clientName}</span>
                              <span className="text-xs text-muted-foreground">{a.clientPhone}</span>
                            </td>
                            <td className="p-3">{a.proName}</td>
                            <td className="p-3">{a.serviceName}</td>
                            <td className="p-3">
                              <SafeDate date={a.date} options={{ dateStyle: 'short' }} /> às {a.startTime}
                            </td>
                            <td className="p-3 font-medium">R$ {a.price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                            <td className="p-3">
                              <Badge variant="secondary">
                                {statusLabel[a.status] || a.status}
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

          {/* ABA 5: NAVEGADOR DE MENOR PRIVILÉGIO COM SELEÇÃO OBRIGATÓRIA DE SALÃO */}
          <TabsContent value="simulador" className="space-y-6 pt-4">
            <Card className="border-primary/40 bg-gradient-to-r from-primary/5 via-card to-card">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-5 w-5 text-primary" />
                  <CardTitle>Navegação por Menor Privilégio com Seleção de Salão</CardTitle>
                </div>
                <CardDescription>
                  Como Super Admin, selecione o salão desejado abaixo para abrir diretamente qualquer tela operacional (Admin do Salão, Profissional, Agendamentos, Serviços, Horários ou Área do Cliente).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-2 max-w-md">
                  <Label className="font-semibold text-foreground">
                    1. Selecione Obrigatoriamente o Salão de Trabalho:
                  </Label>
                  <Select value={selectedTenantSlug} onValueChange={setSelectedTenantSlug}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Selecione um salão..." />
                    </SelectTrigger>
                    <SelectContent>
                      {tenants.map((t) => (
                        <SelectItem key={t.id} value={t.slug}>
                          {t.name} (/{t.slug})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {selectedTenantSlug ? (
                  <div className="space-y-4">
                    <p className="text-sm font-semibold text-muted-foreground">
                      2. Telas disponíveis para o salão selecionado (/{selectedTenantSlug}):
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {/* Admin do Salão */}
                      <Card className="p-4 border bg-card hover:border-primary/50 transition-colors">
                        <div className="flex items-start justify-between">
                          <div>
                            <h4 className="font-semibold text-base flex items-center gap-1.5">
                              <Building2 className="h-4 w-4 text-primary" /> Painel Admin do Salão
                            </h4>
                            <p className="text-xs text-muted-foreground mt-1">
                              Gerenciar equipe, métricas e convites de clientes
                            </p>
                          </div>
                        </div>
                        <div className="mt-4">
                          <Link href={`/${selectedTenantSlug}/admin`} target="_blank">
                            <Button size="sm" className="w-full gap-1">
                              Acessar Tela <ExternalLink className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </div>
                      </Card>

                      {/* Configurações do Salão */}
                      <Card className="p-4 border bg-card hover:border-primary/50 transition-colors">
                        <div className="flex items-start justify-between">
                          <div>
                            <h4 className="font-semibold text-base flex items-center gap-1.5">
                              <Edit className="h-4 w-4 text-primary" /> Configurações do Salão
                            </h4>
                            <p className="text-xs text-muted-foreground mt-1">
                              Alterar nome, endereço, telefone e regras de inatividade
                            </p>
                          </div>
                        </div>
                        <div className="mt-4">
                          <Link href={`/${selectedTenantSlug}/admin/settings`} target="_blank">
                            <Button size="sm" variant="outline" className="w-full gap-1">
                              Acessar Configurações <ExternalLink className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </div>
                      </Card>

                      {/* Painel do Profissional */}
                      <Card className="p-4 border bg-card hover:border-primary/50 transition-colors">
                        <div className="flex items-start justify-between">
                          <div>
                            <h4 className="font-semibold text-base flex items-center gap-1.5">
                              <UserCheck className="h-4 w-4 text-primary" /> Painel Profissional (Pro)
                            </h4>
                            <p className="text-xs text-muted-foreground mt-1">
                              Visão geral de atendimentos e compromissos
                            </p>
                          </div>
                        </div>
                        <div className="mt-4">
                          <Link href={`/${selectedTenantSlug}/pro`} target="_blank">
                            <Button size="sm" variant="outline" className="w-full gap-1">
                              Acessar Tela Pro <ExternalLink className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </div>
                      </Card>

                      {/* Mensagens personalizadas */}
                      <Card className="p-4 border bg-card hover:border-primary/50 transition-colors">
                        <div className="flex items-start justify-between">
                          <div>
                            <h4 className="font-semibold text-base flex items-center gap-1.5">
                              <MessageSquare className="h-4 w-4 text-primary" /> Mensagens
                            </h4>
                            <p className="text-xs text-muted-foreground mt-1">
                              Cadastrar e gerenciar mensagens dos profissionais
                            </p>
                          </div>
                        </div>
                        <div className="mt-4">
                          <Link href={`/${selectedTenantSlug}/pro/messages`} target="_blank">
                            <Button size="sm" variant="outline" className="w-full gap-1">
                              Acessar Mensagens <ExternalLink className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </div>
                      </Card>

                      {/* Procedimentos / Serviços */}
                      <Card className="p-4 border bg-card hover:border-primary/50 transition-colors">
                        <div className="flex items-start justify-between">
                          <div>
                            <h4 className="font-semibold text-base flex items-center gap-1.5">
                              <Scissors className="h-4 w-4 text-primary" /> Procedimentos / Serviços
                            </h4>
                            <p className="text-xs text-muted-foreground mt-1">
                              Cadastrar e alterar serviços, preços e durações
                            </p>
                          </div>
                        </div>
                        <div className="mt-4">
                          <Link href={`/${selectedTenantSlug}/pro/services`} target="_blank">
                            <Button size="sm" variant="outline" className="w-full gap-1">
                              Acessar Serviços <ExternalLink className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </div>
                      </Card>

                      {/* Horários / Agenda */}
                      <Card className="p-4 border bg-card hover:border-primary/50 transition-colors">
                        <div className="flex items-start justify-between">
                          <div>
                            <h4 className="font-semibold text-base flex items-center gap-1.5">
                              <Clock className="h-4 w-4 text-primary" /> Horários & Agenda
                            </h4>
                            <p className="text-xs text-muted-foreground mt-1">
                              Grade semanal e visualização de horários
                            </p>
                          </div>
                        </div>
                        <div className="mt-4">
                          <Link href={`/${selectedTenantSlug}/pro/agenda`} target="_blank">
                            <Button size="sm" variant="outline" className="w-full gap-1">
                              Acessar Agenda <ExternalLink className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </div>
                      </Card>

                      {/* Área do Cliente */}
                      <Card className="p-4 border bg-card hover:border-primary/50 transition-colors">
                        <div className="flex items-start justify-between">
                          <div>
                            <h4 className="font-semibold text-base flex items-center gap-1.5">
                              <Users className="h-4 w-4 text-primary" /> Portal de Agendamento do Cliente
                            </h4>
                            <p className="text-xs text-muted-foreground mt-1">
                              Interface que os clientes usam para marcar horário
                            </p>
                          </div>
                        </div>
                        <div className="mt-4">
                          <Link href={`/${selectedTenantSlug}/cliente`} target="_blank">
                            <Button size="sm" variant="secondary" className="w-full gap-1">
                              Abrir como Cliente <ExternalLink className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </div>
                      </Card>
                    </div>
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    Selecione um salão para carregar as telas vinculadas.
                  </p>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* MODAL DE EDIÇÃO DO SALÃO */}
        <Dialog open={!!editingTenant} onOpenChange={(open) => !open && setEditingTenant(null)}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Edit className="h-5 w-5 text-primary" /> Editar Cadastro do Salão
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="space-y-2">
                <Label>Nome do Salão</Label>
                <Input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Nome comercial do salão"
                />
              </div>

              <div className="space-y-2">
                <Label>Slug da URL (Identificador)</Label>
                <Input
                  value={editSlug}
                  onChange={(e) => setEditSlug(e.target.value)}
                  placeholder="slug-do-salao"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Telefone / WhatsApp</Label>
                  <Input
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="(11) 99999-9999"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Inatividade (dias)</Label>
                  <Input
                    type="number"
                    value={editInactivityDays}
                    onChange={(e) => setEditInactivityDays(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Endereço Completo</Label>
                <Input
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  placeholder="Rua, número, bairro, cidade"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <Button variant="outline" onClick={() => setEditingTenant(null)}>
                  Cancelar
                </Button>
                <Button onClick={handleSaveTenant} disabled={savingEdit}>
                  {savingEdit ? 'Salvando...' : 'Salvar Alterações'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </AppShell>
  )
}
