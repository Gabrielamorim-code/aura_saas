export interface DispatchAppointment {
  id: string
  date: Date
  startTime: string
  client: { name: string; phone: string | null }
  professional: { user: { name: string } }
  service: { name: string }
  tenant: { name: string }
}

export interface DispatchQueueItem {
  appointmentId: string
  recipientName: string
  recipientPhone: string
  renderedContent: string
  scheduledAt: Date
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

export function renderTemplate(
  template: string,
  values: {
    cliente: string
    profissional: string
    servico: string
    data: string
    horario: string
    salao: string
  },
): string {
  return template.replace(/\{\{?([^{}]+)\}\}?/g, (placeholder, rawKey: string) => {
    const key = rawKey.trim().toLowerCase()
    return Object.prototype.hasOwnProperty.call(values, key)
      ? values[key as keyof typeof values]
      : placeholder
  })
}

export function buildDispatchQueue(
  appointments: DispatchAppointment[],
  template: string,
  scheduledAt = new Date(),
): DispatchQueueItem[] {
  let nextScheduledAt = scheduledAt.getTime()
  return appointments.map((appointment) => {
    nextScheduledAt += (30 + Math.floor(Math.random() * 61)) * 1000
    return {
      appointmentId: appointment.id,
      recipientName: appointment.client.name,
      recipientPhone: appointment.client.phone ?? '',
      renderedContent: renderTemplate(template, {
        cliente: appointment.client.name,
        profissional: appointment.professional.user.name,
        servico: appointment.service.name,
        data: formatDate(appointment.date),
        horario: appointment.startTime,
        salao: appointment.tenant.name,
      }),
      scheduledAt: new Date(nextScheduledAt),
    }
  })
}

function toWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return digits.length === 10 || digits.length === 11 ? `55${digits}` : digits
}

function manualWhatsAppUrl(phone: string, content: string): string | null {
  const normalizedPhone = toWhatsAppPhone(phone)
  if (normalizedPhone.length < 10 || normalizedPhone.length > 15) return null
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(content)}`
}

export type GatewayResult =
  | { status: 'SENT' }
  | { status: 'PENDING'; manualUrl: string }
  | { status: 'FAILED' }

export async function sendViaGateway(phone: string, content: string): Promise<GatewayResult> {
  const manualUrl = manualWhatsAppUrl(phone, content)
  if (!manualUrl) return { status: 'FAILED' }

  const gatewayUrl = process.env.WHATSAPP_GATEWAY_URL?.trim()
  if (!gatewayUrl) return { status: 'PENDING', manualUrl }

  try {
    const response = await fetch(gatewayUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.WHATSAPP_GATEWAY_TOKEN
          ? { Authorization: `Bearer ${process.env.WHATSAPP_GATEWAY_TOKEN}` }
          : {}),
      },
      body: JSON.stringify({ phone: toWhatsAppPhone(phone), message: content }),
      signal: AbortSignal.timeout(10_000),
    })
    return response.ok ? { status: 'SENT' } : { status: 'PENDING', manualUrl }
  } catch {
    return { status: 'PENDING', manualUrl }
  }
}
