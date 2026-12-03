'use client'

import { useState, useMemo } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { PageHeader } from '@/components/layouts/page-header'
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react'
import { ClientOnly } from '@/components/client-only'
import { AppointmentActions } from '@/components/appointment-actions'
import { ProfessionalPanelShell } from '@/components/layouts/professional-panel-shell'
import { Skeleton } from '@/components/ui/skeleton'

interface Appt { id: string; clientId: string; clientName: string; clientPhone: string; serviceName: string; couponCode: string | null; startTime: string; endTime: string; status: string; date: string; notes: string | null }
interface Sched { id: string; dayOfWeek: number; startTime: string; endTime: string }

const dayNames = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const statusLabel: Record<string, string> = { PENDING: 'Pendente', CONFIRMED: 'Confirmado', IN_PROGRESS: 'Em atendimento', COMPLETED: 'Concluído', CANCELLED: 'Cancelado' }
const statusColor: Record<string, string> = { PENDING: 'secondary', CONFIRMED: 'default', COMPLETED: 'outline', CANCELLED: 'destructive' }

function AgendaContent({ slug, professionalId, professionalName, appointments, schedules }: { slug: string; professionalId: string; professionalName: string; appointments: Appt[]; schedules: Sched[] }) {
  const [weekOffset, setWeekOffset] = useState(0)
  const today = new Date()
  const weekStart = useMemo(() => {
    const d = new Date(today)
    d.setDate(d.getDate() - d.getDay() + weekOffset * 7)
    return d
  }, [weekOffset])

  const days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(weekStart)
      d.setDate(d.getDate() + i)
      return d
    })
  }, [weekStart])

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Agenda" description="Visualize e gerencie seus horários" />

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Calendar className="h-5 w-5 text-primary" /> Semana</CardTitle>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" onClick={() => setWeekOffset(weekOffset - 1)}><ChevronLeft className="h-4 w-4" /></Button>
              <Button variant="outline" size="sm" onClick={() => setWeekOffset(0)}>Hoje</Button>
              <Button variant="outline" size="icon" onClick={() => setWeekOffset(weekOffset + 1)}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <div className="grid min-w-[700px] grid-cols-7 gap-2">
              {days.map((day: Date) => {
                const dateStr = day.toISOString().split('T')[0]
                const dayAppts = (appointments ?? []).filter((a: Appt) => a.date?.startsWith?.(dateStr ?? ''))
                const isToday = dateStr === today.toISOString().split('T')[0]
                return (
                  <div key={dateStr} className={`min-h-[120px] rounded-lg border p-2 ${isToday ? 'border-primary bg-primary/5' : 'border-border'}`}>
                    <div className="mb-1 text-center">
                      <p className="text-xs text-muted-foreground">{dayNames[day.getDay()]}</p>
                      <p className={`text-sm font-semibold ${isToday ? 'text-primary' : ''}`}>{day.getDate()}</p>
                    </div>
                    <div className="space-y-1">
                      {dayAppts.map((a: Appt) => (
                        <div key={a.id} className="rounded bg-primary/10 p-1 text-xs">
                          <p className="font-medium truncate">{a.startTime} {a.clientName}</p>
                          <AppointmentActions slug={slug} professionalId={professionalId} professionalName={professionalName} appointment={a} />
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Working hours */}
        <Card>
          <CardHeader><CardTitle>Horário de Trabalho</CardTitle></CardHeader>
          <CardContent>
            <div className="grid gap-2 sm:grid-cols-2">
              {(schedules ?? []).map((s: Sched) => (
                <div key={s.id} className="flex items-center justify-between rounded-lg bg-muted/50 p-3">
                  <span className="font-medium">{dayNames[s.dayOfWeek]}</span>
                  <span className="text-sm text-muted-foreground">{s.startTime} - {s.endTime}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
    </div>
  )
}

export function AgendaView(props: { slug: string; professionalId: string; professionalName: string; appointments: Appt[]; schedules: Sched[] }) {
  return (
    <ProfessionalPanelShell slug={props.slug} activeSection="agenda">
      <ClientOnly fallback={
        <div className="mx-auto max-w-4xl space-y-4">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-64 w-full rounded-lg" />
          <Skeleton className="h-40 w-full rounded-lg" />
        </div>
      }>
        <AgendaContent {...props} />
      </ClientOnly>
    </ProfessionalPanelShell>
  )
}
