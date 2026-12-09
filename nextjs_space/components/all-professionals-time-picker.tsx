'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { AlertCircle, Calendar, Check, UserCheck } from 'lucide-react'
import { getSaoPauloDateTime } from '@/lib/sao-paulo-time'

export interface ProServiceOption {
  id: string
  name: string
  duration: number
  price: number
}

export interface ProfessionalWithServices {
  id: string
  name: string
  services: ProServiceOption[]
}

interface AvailableSlot {
  time: string
}

interface AvailableSlotsResponse {
  availableSlots?: unknown
  openTime?: string
  closeTime?: string
}

interface SlotProfessional {
  proId: string
  proName: string
}

interface AllProfessionalsTimePickerProps {
  slug: string
  professionals: ProfessionalWithServices[]
  selectedDate: string
  selectedTime: string
  selectedProId: string
  onSelectSlot: (time: string, proId: string) => void
  onCompatibleServicesChange?: (compatibleServiceIds: string[]) => void
}

export function AllProfessionalsTimePicker({
  slug,
  professionals,
  selectedDate,
  selectedTime,
  selectedProId,
  onSelectSlot,
  onCompatibleServicesChange,
}: AllProfessionalsTimePickerProps) {
  const [loading, setLoading] = useState(false)
  const [checkingServices, setCheckingServices] = useState(false)
  const [slotsByTime, setSlotsByTime] = useState<Record<string, SlotProfessional[]>>({})
  const [openTime, setOpenTime] = useState('08:00')
  const [closeTime, setCloseTime] = useState('19:00')
  const [saoPauloNow, setSaoPauloNow] = useState(() => getSaoPauloDateTime())

  const onSelectSlotRef = useRef(onSelectSlot)
  onSelectSlotRef.current = onSelectSlot

  const onCompatibleServicesRef = useRef(onCompatibleServicesChange)
  onCompatibleServicesRef.current = onCompatibleServicesChange

  const activeProfessionals = useMemo(
    () => professionals.filter((pro) => pro.services.length > 0),
    [professionals],
  )

  useEffect(() => {
    const updateTime = () => setSaoPauloNow(getSaoPauloDateTime())
    const intervalId = window.setInterval(updateTime, 1_000)
    return () => window.clearInterval(intervalId)
  }, [])

  useEffect(() => {
    if (!selectedDate || activeProfessionals.length === 0) {
      setSlotsByTime({})
      return
    }

    let isMounted = true
    setLoading(true)

    Promise.all(
      activeProfessionals.map(async (pro) => {
        const minDuration = Math.min(...pro.services.map((s) => s.duration || 30))
        try {
          const res = await fetch(
            `/api/tenant/${slug}/available-slots?professionalId=${pro.id}&date=${selectedDate}&duration=${minDuration}`,
          )
          const data = (await res.json()) as AvailableSlotsResponse
          const validSlots = Array.isArray(data?.availableSlots)
            ? data.availableSlots.filter(
                (slot): slot is AvailableSlot =>
                  typeof slot === 'object' &&
                  slot !== null &&
                  'time' in slot &&
                  typeof slot.time === 'string',
              )
            : []

          return {
            pro,
            slots: validSlots,
            openTime: typeof data?.openTime === 'string' ? data.openTime : null,
            closeTime: typeof data?.closeTime === 'string' ? data.closeTime : null,
          }
        } catch (err) {
          console.error(`Erro ao buscar horários de ${pro.name}:`, err)
          return { pro, slots: [], openTime: null, closeTime: null }
        }
      }),
    )
      .then((results) => {
        if (!isMounted) return

        const grouped: Record<string, SlotProfessional[]> = {}
        let earliestOpen: string | null = null
        let latestClose: string | null = null

        for (const item of results) {
          if (item.openTime && (!earliestOpen || item.openTime < earliestOpen)) {
            earliestOpen = item.openTime
          }
          if (item.closeTime && (!latestClose || item.closeTime > latestClose)) {
            latestClose = item.closeTime
          }

          for (const slot of item.slots) {
            if (!grouped[slot.time]) {
              grouped[slot.time] = []
            }
            grouped[slot.time].push({
              proId: item.pro.id,
              proName: item.pro.name,
            })
          }
        }

        setSlotsByTime(grouped)
        if (earliestOpen) setOpenTime(earliestOpen)
        if (latestClose) setCloseTime(latestClose)
      })
      .finally(() => {
        if (isMounted) setLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [slug, selectedDate, activeProfessionals])

  const visibleTimes = useMemo(() => {
    return Object.keys(slotsByTime)
      .sort()
      .filter(
        (time) =>
          selectedDate > saoPauloNow.date ||
          (selectedDate === saoPauloNow.date && time > saoPauloNow.time),
      )
  }, [slotsByTime, selectedDate, saoPauloNow])

  useEffect(() => {
    if (!selectedTime) return
    const prosForSelected = slotsByTime[selectedTime] ?? []
    const isVisible = visibleTimes.includes(selectedTime)

    if (!isVisible || prosForSelected.length === 0) {
      onSelectSlotRef.current('', '')
      return
    }

    if (selectedProId && !prosForSelected.some((p) => p.proId === selectedProId)) {
      const fallbackProId = prosForSelected.length === 1 ? prosForSelected[0].proId : ''
      onSelectSlotRef.current(selectedTime, fallbackProId)
    }
  }, [selectedTime, selectedProId, slotsByTime, visibleTimes])

  useEffect(() => {
    if (!selectedDate || !selectedTime || !selectedProId) {
      onCompatibleServicesRef.current?.([])
      return
    }

    const pro = activeProfessionals.find((p) => p.id === selectedProId)
    if (!pro) {
      onCompatibleServicesRef.current?.([])
      return
    }

    let isMounted = true
    setCheckingServices(true)

    const uniqueDurations = Array.from(new Set(pro.services.map((s) => s.duration || 30)))

    Promise.all(
      uniqueDurations.map(async (duration) => {
        try {
          const res = await fetch(
            `/api/tenant/${slug}/available-slots?professionalId=${pro.id}&date=${selectedDate}&duration=${duration}`,
          )
          const data = (await res.json()) as AvailableSlotsResponse
          const hasSlot =
            Array.isArray(data?.availableSlots) &&
            data.availableSlots.some(
              (slot): slot is AvailableSlot =>
                typeof slot === 'object' &&
                slot !== null &&
                'time' in slot &&
                slot.time === selectedTime,
            )
          return { duration, hasSlot }
        } catch {
          return { duration, hasSlot: false }
        }
      }),
    )
      .then((results) => {
        if (!isMounted) return
        const allowedDurations = new Set(
          results.filter((r) => r.hasSlot).map((r) => r.duration),
        )
        const compatibleIds = pro.services
          .filter((s) => allowedDurations.has(s.duration || 30))
          .map((s) => s.id)
        onCompatibleServicesRef.current?.(compatibleIds)
      })
      .finally(() => {
        if (isMounted) setCheckingServices(false)
      })

    return () => {
      isMounted = false
    }
  }, [slug, selectedDate, selectedTime, selectedProId, activeProfessionals])

  if (!selectedDate) {
    return (
      <div className="p-4 border rounded-lg bg-muted/30 text-center text-sm text-muted-foreground">
        Selecione uma data para visualizar os horários livres de toda a equipe.
      </div>
    )
  }

  const morningSlots = visibleTimes.filter((time) => time < '12:00')
  const afternoonSlots = visibleTimes.filter((time) => time >= '12:00' && time < '18:00')
  const eveningSlots = visibleTimes.filter((time) => time >= '18:00')

  const professionalsAtSelectedTime = selectedTime ? slotsByTime[selectedTime] ?? [] : []

  function handleTimeClick(time: string) {
    const pros = slotsByTime[time] ?? []
    if (pros.length === 1) {
      onSelectSlot(time, pros[0].proId)
    } else if (selectedProId && pros.some((p) => p.proId === selectedProId)) {
      onSelectSlot(time, selectedProId)
    } else {
      onSelectSlot(time, '')
    }
  }

  function renderSlotButton(time: string) {
    const pros = slotsByTime[time] ?? []
    const isSelected = selectedTime === time
    const subLabel =
      pros.length === 1 ? pros[0].proName.split(' ')[0] : `${pros.length} prof.`

    return (
      <Button
        key={time}
        type="button"
        variant={isSelected ? 'default' : 'outline'}
        className={`h-auto min-h-12 py-1.5 px-2 flex flex-col items-center justify-center gap-0.5 transition-all ${
          isSelected
            ? 'ring-2 ring-primary ring-offset-2 font-bold shadow-sm'
            : 'hover:border-primary/50 hover:bg-primary/5'
        }`}
        onClick={() => handleTimeClick(time)}
      >
        <span className="flex items-center text-xs font-semibold">
          {isSelected && <Check className="h-3 w-3 mr-1" />}
          {time}
        </span>
        <span
          className={`text-[10px] leading-tight truncate max-w-full ${
            isSelected ? 'text-primary-foreground/90' : 'text-muted-foreground'
          }`}
        >
          {subLabel}
        </span>
      </Button>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b pb-2">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-primary" />
          <span className="text-sm font-semibold">Horários Livres no Salão</span>
        </div>
        <span className="text-xs text-muted-foreground">
          Expediente: {openTime} às {closeTime} · {activeProfessionals.length}{' '}
          {activeProfessionals.length === 1 ? 'profissional' : 'profissionais'}
        </span>
      </div>

      {loading ? (
        <div className="p-10 text-center text-sm text-muted-foreground border rounded-lg animate-pulse">
          Consultando agendas de todos os profissionais...
        </div>
      ) : visibleTimes.length === 0 ? (
        <div className="p-6 border border-destructive/30 rounded-lg bg-destructive/5 text-center space-y-1">
          <p className="text-sm font-medium text-destructive flex items-center justify-center gap-1.5">
            <AlertCircle className="h-4 w-4" /> Nenhum horário livre nesta data.
          </p>
          <p className="text-xs text-muted-foreground">
            Todos os profissionais já estão com a agenda cheia ou bloqueada. Selecione outra data.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Exibindo todos os horários disponíveis entre os profissionais cadastrados. Selecione um horário abaixo:
          </p>

          {morningSlots.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                ☀️ Manhã
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                {morningSlots.map(renderSlotButton)}
              </div>
            </div>
          )}

          {afternoonSlots.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                🌤️ Tarde
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                {afternoonSlots.map(renderSlotButton)}
              </div>
            </div>
          )}

          {eveningSlots.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                🌙 Noite
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                {eveningSlots.map(renderSlotButton)}
              </div>
            </div>
          )}

          {selectedTime && professionalsAtSelectedTime.length > 1 && (
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2">
              <p className="text-xs font-medium flex items-center gap-1.5">
                <UserCheck className="h-4 w-4 text-primary" />
                Mais de um profissional está livre às <strong>{selectedTime}</strong>. Escolha com quem deseja agendar:
              </p>
              <div className="flex flex-wrap gap-2">
                {professionalsAtSelectedTime.map((pro) => {
                  const isProSelected = selectedProId === pro.proId
                  return (
                    <Button
                      key={pro.proId}
                      type="button"
                      size="sm"
                      variant={isProSelected ? 'default' : 'outline'}
                      onClick={() => onSelectSlot(selectedTime, pro.proId)}
                      className="gap-1.5"
                    >
                      {isProSelected && <Check className="h-3.5 w-3.5" />}
                      {pro.proName}
                    </Button>
                  )
                })}
              </div>
            </div>
          )}

          {selectedTime && professionalsAtSelectedTime.length === 1 && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="secondary" className="gap-1">
                <UserCheck className="h-3 w-3 text-primary" />
                Profissional disponível às {selectedTime}: {professionalsAtSelectedTime[0].proName}
              </Badge>
              {checkingServices && <span>Verificando serviços...</span>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
