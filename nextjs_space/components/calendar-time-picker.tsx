'use client'

import { useState, useEffect } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Clock, Calendar, Check, AlertCircle } from 'lucide-react'
import { getSaoPauloDateTime } from '@/lib/sao-paulo-time'

interface SchedulePickerProps {
  slug: string
  professionalId: string
  durationMinutes: number
  selectedDate: string
  selectedTime: string
  onSelectTime: (time: string) => void
}

interface AvailableSlot {
  time: string
}

interface AvailableSlotsResponse {
  availableSlots?: unknown
  openTime?: string
  closeTime?: string
}

export function CalendarTimePicker({
  slug,
  professionalId,
  durationMinutes,
  selectedDate,
  selectedTime,
  onSelectTime,
}: SchedulePickerProps) {
  const [loading, setLoading] = useState(false)
  const [availableSlots, setAvailableSlots] = useState<{ time: string }[]>([])
  const [openTime, setOpenTime] = useState('08:00')
  const [closeTime, setCloseTime] = useState('19:00')
  const [saoPauloNow, setSaoPauloNow] = useState(() => getSaoPauloDateTime())

  useEffect(() => {
    const updateTime = () => setSaoPauloNow(getSaoPauloDateTime())
    const intervalId = window.setInterval(updateTime, 1_000)
    return () => window.clearInterval(intervalId)
  }, [])

  useEffect(() => {
    if (!professionalId || !selectedDate) {
      setAvailableSlots([])
      return
    }

    let isMounted = true
    setLoading(true)

    fetch(
      `/api/tenant/${slug}/available-slots?professionalId=${professionalId}&date=${selectedDate}&duration=${durationMinutes}`
    )
      .then((res) => res.json())
      .then((data: unknown) => {
        if (!isMounted) return
        if (Array.isArray(data)) {
          setAvailableSlots([])
          onSelectTime('')
          return
        }
        if (!data || typeof data !== 'object') {
          setAvailableSlots([])
          return
        }

        const response = data as AvailableSlotsResponse
        if (!Array.isArray(response.availableSlots)) {
          setAvailableSlots([])
          return
        }

        const slots = response.availableSlots.filter(
          (slot): slot is AvailableSlot =>
            typeof slot === 'object' &&
            slot !== null &&
            'time' in slot &&
            typeof slot.time === 'string',
        )
        setAvailableSlots(slots)
        if (typeof response.openTime === 'string') setOpenTime(response.openTime)
        if (typeof response.closeTime === 'string') setCloseTime(response.closeTime)
      })
      .catch((err) => {
        console.error('Erro ao buscar horários disponíveis:', err)
        if (isMounted) setAvailableSlots([])
      })
      .finally(() => {
        if (isMounted) setLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [slug, professionalId, selectedDate, durationMinutes, onSelectTime])

  useEffect(() => {
    if (!selectedTime) return
    const dateIsPast = selectedDate < saoPauloNow.date
    const timeIsPast = selectedDate === saoPauloNow.date && selectedTime <= saoPauloNow.time
    const slotIsUnavailable = !availableSlots.some((slot) => slot.time === selectedTime)
    if (dateIsPast || timeIsPast || slotIsUnavailable) onSelectTime('')
  }, [availableSlots, onSelectTime, saoPauloNow, selectedDate, selectedTime])

  if (!selectedDate) {
    return (
      <div className="p-4 border rounded-lg bg-muted/30 text-center text-sm text-muted-foreground">
        Selecione uma data para visualizar os horários livres na agenda.
      </div>
    )
  }

  const visibleSlots = availableSlots.filter((slot) => (
    selectedDate > saoPauloNow.date ||
    (selectedDate === saoPauloNow.date && slot.time > saoPauloNow.time)
  ))

  // Divisão por turnos da agenda (apenas os horários disponíveis e livres)
  const morningSlots = visibleSlots.filter((s) => s.time < '12:00')
  const afternoonSlots = visibleSlots.filter((s) => s.time >= '12:00' && s.time < '18:00')
  const eveningSlots = visibleSlots.filter((s) => s.time >= '18:00')

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b pb-2">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-primary" />
          <span className="text-sm font-semibold">Horários Livres para Agendamento</span>
        </div>
        <span className="text-xs text-muted-foreground">
          Expediente: {openTime} às {closeTime} · Duração: {durationMinutes} min
        </span>
      </div>

      {loading ? (
        <div className="p-10 text-center text-sm text-muted-foreground border rounded-lg animate-pulse">
          Consultando agenda e removendo horários ocupados...
        </div>
      ) : visibleSlots.length === 0 ? (
        <div className="p-6 border border-destructive/30 rounded-lg bg-destructive/5 text-center space-y-1">
          <p className="text-sm font-medium text-destructive flex items-center justify-center gap-1.5">
            <AlertCircle className="h-4 w-4" /> Nenhum horário livre para este profissional nesta data.
          </p>
          <p className="text-xs text-muted-foreground">
            Todos os horários já estão agendados ou bloqueados. Por favor, selecione outra data.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Apenas horários disponíveis são exibidos abaixo. Os horários já agendados ou com bloqueio foram removidos automaticamente.
          </p>

          {/* Manhã */}
          {morningSlots.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                ☀️ Manhã
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                {morningSlots.map((s) => {
                  const isSelected = selectedTime === s.time
                  return (
                    <Button
                      key={s.time}
                      type="button"
                      variant={isSelected ? 'default' : 'outline'}
                      className={`h-10 text-xs font-medium justify-center transition-all ${
                        isSelected
                          ? 'ring-2 ring-primary ring-offset-2 font-bold shadow-sm'
                          : 'hover:border-primary/50 hover:bg-primary/5'
                      }`}
                      onClick={() => onSelectTime(s.time)}
                    >
                      {isSelected && <Check className="h-3 w-3 mr-1" />}
                      {s.time}
                    </Button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Tarde */}
          {afternoonSlots.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                🌤️ Tarde
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                {afternoonSlots.map((s) => {
                  const isSelected = selectedTime === s.time
                  return (
                    <Button
                      key={s.time}
                      type="button"
                      variant={isSelected ? 'default' : 'outline'}
                      className={`h-10 text-xs font-medium justify-center transition-all ${
                        isSelected
                          ? 'ring-2 ring-primary ring-offset-2 font-bold shadow-sm'
                          : 'hover:border-primary/50 hover:bg-primary/5'
                      }`}
                      onClick={() => onSelectTime(s.time)}
                    >
                      {isSelected && <Check className="h-3 w-3 mr-1" />}
                      {s.time}
                    </Button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Noite */}
          {eveningSlots.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                🌙 Noite
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                {eveningSlots.map((s) => {
                  const isSelected = selectedTime === s.time
                  return (
                    <Button
                      key={s.time}
                      type="button"
                      variant={isSelected ? 'default' : 'outline'}
                      className={`h-10 text-xs font-medium justify-center transition-all ${
                        isSelected
                          ? 'ring-2 ring-primary ring-offset-2 font-bold shadow-sm'
                          : 'hover:border-primary/50 hover:bg-primary/5'
                      }`}
                      onClick={() => onSelectTime(s.time)}
                    >
                      {isSelected && <Check className="h-3 w-3 mr-1" />}
                      {s.time}
                    </Button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
