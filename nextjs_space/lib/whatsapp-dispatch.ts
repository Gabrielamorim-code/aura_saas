import {
  isSafeGatewayUrl,
  normalizeWhatsAppPhone,
} from '@/lib/security/validators'

export interface DispatchQueueItem {
  appointmentId: string
  recipientName: string
  recipientPhone: string
  renderedContent: string
  scheduledAt: Date
}

export interface WhatsAppTenantConfig {
  provider: 'MANUAL' | 'EVOLUTION' | 'ZAPI'
  gatewayUrl?: string | null
  gatewayToken?: string | null
  instanceName?: string | null
}

export type GatewaySendResult =
  | { sent: true; mode: 'gateway'; whatsappLink: string }
  | { sent: false; mode: 'manual'; whatsappLink: string }
  | { sent: false; mode: 'failed'; whatsappLink: string; error: string }

export function renderTemplate(
  template: string,
  vars: {
    cliente?: string
    profissional?: string
    servico?: string
    data?: string
    horario?: string
  },
): string {
  return template
    .replaceAll('{cliente}', vars.cliente ?? '')
    .replaceAll('{profissional}', vars.profissional ?? '')
    .replaceAll('{servico}', vars.servico ?? '')
    .replaceAll('{data}', vars.data ?? '')
    .replaceAll('{horario}', vars.horario ?? '')
}

export function buildDispatchQueue(items: Array<{
  appointmentId: string
  recipientName: string
  recipientPhone: string
  renderedContent: string
}>): DispatchQueueItem[] {
  let cursor = Date.now()
  return items.map((item) => {
    cursor += (30 + Math.floor(Math.random() * 61)) * 1000
    return { ...item, scheduledAt: new Date(cursor) }
  })
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const normalized = normalizeWhatsAppPhone(phone) ?? ''
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`
}

export async function sendViaGateway(
  phone: string,
  message: string,
  tenantConfig?: WhatsAppTenantConfig,
): Promise<GatewaySendResult> {
  const normalized = normalizeWhatsAppPhone(phone)
  const whatsappLink = buildWhatsAppLink(normalized ?? '', message)
  if (!normalized) {
    return { sent: false, mode: 'failed', whatsappLink, error: 'Telefone inválido.' }
  }

  const provider = tenantConfig?.provider ?? 'MANUAL'
  if (provider === 'MANUAL') {
    return { sent: false, mode: 'manual', whatsappLink }
  }

  const gatewayUrl =
    tenantConfig?.gatewayUrl?.trim() || process.env.WHATSAPP_GATEWAY_URL?.trim()
  const gatewayToken =
    tenantConfig?.gatewayToken?.trim() || process.env.WHATSAPP_GATEWAY_TOKEN?.trim()
  if (!gatewayUrl || !gatewayToken || !isSafeGatewayUrl(gatewayUrl)) {
    return { sent: false, mode: 'manual', whatsappLink }
  }

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${gatewayToken}`,
      apikey: gatewayToken,
    }
    const body = provider === 'EVOLUTION'
      ? {
          number: normalized,
          text: message,
          instanceName: tenantConfig?.instanceName ?? undefined,
        }
      : {
          phone: normalized,
          phoneNumber: normalized,
          message,
        }

    const response = await fetch(gatewayUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) {
      return {
        sent: false,
        mode: 'failed',
        whatsappLink,
        error: `Gateway HTTP ${response.status}`,
      }
    }
    return { sent: true, mode: 'gateway', whatsappLink }
  } catch (error) {
    return {
      sent: false,
      mode: 'failed',
      whatsappLink,
      error: error instanceof Error ? 'Falha de comunicação com o gateway.' : 'Falha no gateway.',
    }
  }
}
