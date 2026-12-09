'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { AlertCircle, Calendar, Check, UserCheck } from 'lucide-react'
import { getSaoPauloDateTime } from '@/lib/sao-paulo-time'

export interface ServiceProfessionalOffer {
  proId: string
  proName: string
  serviceId: string
  serviceName: string
  duration: number
  price: number
}

interface AvailableSlot {
  time: string
}

interface AvailableSlotsResponse {
  availableSlots?: unknown
  openTime?: string
  closeTime?: string
}

interface AllProfessionalsTimePickerProps {
  slug: string
  offers: ServiceProfessionalOffer[]
  selectedDate: string
  selectedTime: string
  selectedProId: string
  onSelectSlot: (time: string, offer: ServiceProfessionalOffer | null) => void
}

export function AllProfessionalsTimePicker({
  slug,
  offers,
  selectedDate,
  selectedTime,
  selectedProId,
  onSelectSlot,
}: AllProfessionalsTimePickerProps) {
  const [loading, setLoading] = useState(false)
  const [slotsByTime, setSlotsByTime] = useState<Record<string, ServiceProfessionalOffer[]>>({})
  const [openTime, setOpenTime] = useState('08:00')
  const [closeTime, setCloseTime] = useState('19:00')
  const [saoPauloNow, setSaoPauloNow] = useState(() => getSaoPauloDateTime())

  const onSelectSlotRef = useRef(onSelectSlot)
  onSelectSlotRef.current = onSelectSlot

  const hasDifferentPricingOrDuration = useMemo(
    () => new Set(offers.map((o) => `${o.duration}-${o.price}`)).size > 1,
    [offers],
  )

  useEffect(() => {
    const updateTime = () => setSaoPauloNow(getSaoPauloDateTime())
    const intervalId = window.setInterval(updateTime, 1_000)
    return () => window.clearInterval(intervalId)
  }, [])

  useEffect(() => {
    if (!selectedDate || offers.length === 0) {
      setSlotsByTime({})
      return
    }

    let isMounted = true
    setLoading(true)

    Promise.all(
      offers.map(async (offer) => {
        const duration = offer.duration || 30
        try {
          const res = await fetch(
            `/api/tenant/${slug}/available-slots?professionalId=${offer.proId}&date=${selectedDate}&duration=${duration}`,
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
            offer,
            slots: validSlots,
            openTime: typeof data?.openTime === 'string' ? data.openTime : null,
            closeTime: typeof data?.closeTime === 'string' ? data.closeTime : null,
          }
        } catch (err) {
          console.error(`Erro ao buscar horários de ${offer.proName}:`, err)
          return { offer, slots: [], openTime: null, closeTime: null }
        }
      }),
    )
      .then((results) => {
        if (!isMounted) return

        const grouped: Record<string, ServiceProfessionalOffer[]> = {}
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
            grouped[slot.time].push(item.offer)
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
  }, [slug, selectedDate, offers])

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
    const offersForSelected = slotsByTime[selectedTime] ?? []
    const isVisible = visibleTimes.includes(selectedTime)

    if (!isVisible || offersForSelected.length === 0) {
      onSelectSlotRef.current('', null)
      return
    }

    if (selectedProId && !offersForSelected.some((o) => o.proId === selectedProId)) {
      const fallbackOffer = offersForSelected.length === 1 ? offersForSelected[0] : null
      onSelectSlotRef.current(selectedTime, fallbackOffer)
    }
  }, [selectedTime, selectedProId, slotsByTime, visibleTimes])

  if (!selectedDate) {
    return (
      <div className="p-4 border rounded-lg bg-muted/30 text-center text-sm text-muted-foreground">
        Selecione uma data para visualizar os horários livres para este serviço.
      </div>
    )
  }

  const morningSlots = visibleTimes.filter((time) => time < '12:00')
  const afternoonSlots = visibleTimes.filter((time) => time >= '12:00' && time < '18:00')
  const eveningSlots = visibleTimes.filter((time) => time >= '18:00')

  const offersAtSelectedTime = selectedTime ? slotsByTime[selectedTime] ?? [] : []
  const displayDuration = offers[0]?.duration ?? 30

  function handleTimeClick(time: string) {
    const matchingOffers = slotsByTime[time] ?? []
    if (matchingOffers.length === 1) {
      onSelectSlot(time, matchingOffers[0])
      return
    }

    const alreadySelected = matchingOffers.find((o) => o.proId === selectedProId)
    if (alreadySelected) {
      onSelectSlot(time, alreadySelected)
    } else {
      onSelectSlot(time, null)
    }
  }

  function renderSlotButton(time: string) {
    const matchingOffers = slotsByTime[time] ?? []
    const isSelected = selectedTime === time
    const subLabel =
      matchingOffers.length === 1
        ? matchingOffers[0].proName.split(' ')[0]
        : `${matchingOffers.length} prof.`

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
          <span className="text-sm font-semibold">Horários Disponíveis</span>
        </div>
        <span className="text-xs text-muted-foreground">
          Expediente: {openTime} às {closeTime} · Duração: {displayDuration} min
        </span>
      </div>

      {loading ? (
        <div className="p-10 text-center text-sm text-muted-foreground border rounded-lg animate-pulse">
          Calculando horários livres conforme a duração do serviço...
        </div>
      ) : visibleTimes.length === 0 ? (
        <div className="p-6 border border-destructive/30 rounded-lg bg-destructive/5 text-center space-y-1">
          <p className="text-sm font-medium text-destructive flex items-center justify-center gap-1.5">
            <AlertCircle className="h-4 w-4" /> Nenhum horário livre para este serviço nesta data.
          </p>
          <p className="text-xs text-muted-foreground">
            Não há janela suficiente na agenda dos profissionais para a duração deste procedimento. Selecione outra data.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Apenas horários com tempo livre suficiente para o procedimento são exibidos abaixo:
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

          {selectedTime && offersAtSelectedTime.length > 1 && (
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2">
              <p className="text-xs font-medium flex items-center gap-1.5">
                <UserCheck className="h-4 w-4 text-primary" />
                Mais de um profissional está livre às <strong>{selectedTime}</strong>. Escolha com quem deseja agendar:
              </p>
              <div className="flex flex-wrap gap-2">
                {offersAtSelectedTime.map((offer) => {
                  const isProSelected = selectedProId === offer.proId
                  return (
                    <Button
                      key={offer.proId}
                      type="button"
                      size="sm"
                      variant={isProSelected ? 'default' : 'outline'}
                      onClick={() => onSelectSlot(selectedTime, offer)}
                      className="gap-1.5"
                    >
                      {isProSelected && <Check className="h-3.5 w-3.5" />}
                      {offer.proName}
                      {hasDifferentPricingOrDuration && (
                        <span className="text-xs opacity-80">
                          ({offer.duration}min · R${' '}
                          {offer.price.toLocaleString('pt-BR', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                          )
                        </span>
                      )}
                    </Button>
                  )
                })}
              </div>
            </div>
          )}

          {selectedTime && offersAtSelectedTime.length === 1 && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="secondary" className="gap-1">
                <UserCheck className="h-3 w-3 text-primary" />
                Profissional disponível às {selectedTime}: {offersAtSelectedTime[0].proName}
              </Badge>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
