'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'

export interface ScheduleDay {
  dayOfWeek: number
  startTime: string
  endTime: string
}

const dayNames = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado']

function createWeek(schedules: ScheduleDay[]) {
  return dayNames.map((_, dayOfWeek) => {
    const saved = schedules.find((schedule) => schedule.dayOfWeek === dayOfWeek)
    return {
      dayOfWeek,
      enabled: Boolean(saved),
      startTime: saved?.startTime ?? '09:00',
      endTime: saved?.endTime ?? '18:00',
    }
  })
}

export function ScheduleGrid({
  slug,
  professionalId,
  schedules,
}: {
  slug: string
  professionalId: string
  schedules: ScheduleDay[]
}) {
  const [week, setWeek] = useState(() => createWeek(schedules))
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setWeek(createWeek(schedules))
  }, [schedules, professionalId])

  function setDays(days: number[]) {
    setWeek((current) => current.map((day) => ({ ...day, enabled: days.includes(day.dayOfWeek) })))
  }

  function updateDay(dayOfWeek: number, patch: Partial<(typeof week)[number]>) {
    setWeek((current) => current.map((day) => day.dayOfWeek === dayOfWeek ? { ...day, ...patch } : day))
  }

  async function save() {
    if (!professionalId) {
      toast.error('Selecione um profissional')
      return
    }
    const enabledDays = week.filter((day) => day.enabled)
    if (enabledDays.some((day) => !day.startTime || !day.endTime || day.endTime <= day.startTime)) {
      toast.error('Confira os horários de início e término de cada dia selecionado')
      return
    }

    setSaving(true)
    try {
      const response = await fetch(`/api/tenant/${slug}/schedules`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          professionalId,
          schedules: enabledDays.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime })),
        }),
      })
      if (!response.ok) {
        const data = await response.json()
        toast.error(data?.error ?? 'Erro ao salvar grade de horários')
        return
      }
      toast.success('Grade de horários salva!')
    } catch {
      toast.error('Erro ao salvar grade de horários')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setDays([0, 1, 2, 3, 4, 5, 6])}>Selecionar Todos os Dias</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => setDays([1, 2, 3, 4, 5])}>Dias da Semana (Seg a Sex)</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setDays([])}>Limpar Seleção</Button>
      </div>
      <div className="space-y-2">
        {week.map((day) => (
          <div key={day.dayOfWeek} className="grid grid-cols-[minmax(130px,1fr)_1fr_1fr] items-center gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(180px,1fr)_1fr_1fr]">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={day.enabled}
                onChange={(event) => updateDay(day.dayOfWeek, { enabled: event.target.checked })}
                aria-label={`Atender ${dayNames[day.dayOfWeek]}`}
              />
              {dayNames[day.dayOfWeek]}
            </label>
            <Input
              aria-label={`Início ${dayNames[day.dayOfWeek]}`}
              type="time"
              value={day.startTime}
              disabled={!day.enabled}
              onChange={(event) => updateDay(day.dayOfWeek, { startTime: event.target.value })}
            />
            <Input
              aria-label={`Término ${dayNames[day.dayOfWeek]}`}
              type="time"
              value={day.endTime}
              min={day.startTime}
              disabled={!day.enabled}
              onChange={(event) => updateDay(day.dayOfWeek, { endTime: event.target.value })}
            />
          </div>
        ))}
      </div>
      <Button className="w-full sm:w-auto" onClick={save} disabled={saving}>
        {saving ? 'Salvando...' : 'Salvar Grade de Horários'}
      </Button>
    </div>
  )
}
