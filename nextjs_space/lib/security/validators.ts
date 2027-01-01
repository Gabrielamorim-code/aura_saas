const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/
const SAFE_SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const TIME_HH_MM_REGEX = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const DATE_YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/
const BRAND_HEX_REGEX = /^#[\da-f]{6}$/i
const BRAND_HSL_RAW_REGEX = /^([\d.]+)\s+([\d.]+)%\s+([\d.]+)%$/
const BRAND_HSL_FN_REGEX = /^hsl\(\s*[\d.]+(?:deg)?[\s,]+[\d.]+%[\s,]+[\d.]+%\s*\)$/i

export const MAX_LOGO_DATA_URL_BYTES = 600 * 1024
export const MAX_LOGO_DATA_URL_LENGTH = 850 * 1024

export function isValidId(value: unknown): value is string {
  return typeof value === 'string' && SAFE_ID_REGEX.test(value)
}

export function isValidSlug(value: unknown): value is string {
  return typeof value === 'string' && SAFE_SLUG_REGEX.test(value)
}

export function isValidEmail(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const normalized = value.trim().toLowerCase()
  return normalized.length >= 5 && normalized.length <= 254 && EMAIL_REGEX.test(normalized)
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

export function isValidPassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 6 && value.length <= 128
}

export function sanitizeText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null
  const cleaned = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
  if (!cleaned) return null
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength) : cleaned
}

export function validateStringField(
  value: unknown,
  options: { required?: boolean; minLength?: number; maxLength: number },
): { ok: true; value: string | null } | { ok: false } {
  if (value === undefined || value === null) {
    return options.required ? { ok: false } : { ok: true, value: null }
  }
  if (typeof value !== 'string') return { ok: false }
  const cleaned = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
  if (!cleaned) {
    return options.required ? { ok: false } : { ok: true, value: null }
  }
  if (options.minLength !== undefined && cleaned.length < options.minLength) return { ok: false }
  if (cleaned.length > options.maxLength) return { ok: false }
  return { ok: true, value: cleaned }
}

export function isValidDateOnly(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_YYYY_MM_DD_REGEX.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const parsed = new Date(Date.UTC(y, m - 1, d, 0, 0, 0))
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

export function isValidTimeHHMM(value: unknown): value is string {
  return typeof value === 'string' && TIME_HH_MM_REGEX.test(value)
}

export function isValidBrandColor(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 64 &&
    (BRAND_HEX_REGEX.test(value) ||
      BRAND_HSL_RAW_REGEX.test(value) ||
      BRAND_HSL_FN_REGEX.test(value))
  )
}

export function validateSafeLogoDataUrl(
  value: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof value !== 'string' || value.length > MAX_LOGO_DATA_URL_LENGTH) {
    return { ok: false, error: 'A logo deve ser uma imagem PNG, JPG ou WEBP de até 600 KB.' }
  }

  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+=*)$/i.exec(value)
  if (!match) {
    return {
      ok: false,
      error: 'Formato não permitido. Envie uma imagem PNG, JPG ou WEBP (SVG não é permitido).',
    }
  }

  const declaredFormat = match[1].toLowerCase()
  const base64Body = match[2]

  let buffer: Buffer
  try {
    buffer = Buffer.from(base64Body, 'base64')
  } catch {
    return { ok: false, error: 'Dados da imagem inválidos.' }
  }

  if (buffer.length === 0 || buffer.length > MAX_LOGO_DATA_URL_BYTES) {
    return { ok: false, error: 'A logo excede o tamanho máximo permitido de 600 KB.' }
  }

  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a

  const isJpeg =
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff

  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'

  const magicMatches =
    (declaredFormat === 'png' && isPng) ||
    (declaredFormat === 'jpeg' && isJpeg) ||
    (declaredFormat === 'webp' && isWebp)

  if (!magicMatches) {
    return { ok: false, error: 'O conteúdo do arquivo não corresponde ao formato de imagem declarado.' }
  }

  return { ok: true, value }
}

export async function parseStrictJsonBody(
  request: Request,
  allowedKeys: readonly string[],
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }> {
  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return { ok: false, error: 'Corpo da requisição não contém JSON válido.' }
  }

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Formato de dados inválido.' }
  }

  const record = raw as Record<string, unknown>
  const allowedSet = new Set(allowedKeys)
  for (const key of Object.keys(record)) {
    if (!allowedSet.has(key)) {
      return { ok: false, error: `Campo não permitido na requisição: ${key}.` }
    }
  }

  return { ok: true, data: record }
}

export { isValidCnpj, isValidCpfOrCnpj, normalizeDocument } from '@/lib/cpf'

export function validateSlotsPerPeriodConfig(
  limitSlotsPerPeriod: unknown,
  maxSlotsPerPeriod: unknown,
):
  | { ok: true; limitSlotsPerPeriod?: boolean; maxSlotsPerPeriod?: number }
  | { ok: false; error: string } {
  if (limitSlotsPerPeriod !== undefined && typeof limitSlotsPerPeriod !== 'boolean') {
    return { ok: false, error: 'A opção de limitar horários por período deve ser booleana.' }
  }

  if (maxSlotsPerPeriod !== undefined) {
    if (
      typeof maxSlotsPerPeriod !== 'number' ||
      !Number.isInteger(maxSlotsPerPeriod) ||
      maxSlotsPerPeriod < 1 ||
      maxSlotsPerPeriod > 20
    ) {
      return { ok: false, error: 'A quantidade de horários por período deve ser um inteiro entre 1 e 20.' }
    }
  }

  return {
    ok: true,
    ...(limitSlotsPerPeriod !== undefined ? { limitSlotsPerPeriod } : {}),
    ...(maxSlotsPerPeriod !== undefined ? { maxSlotsPerPeriod } : {}),
  }
}

export function normalizeWhatsAppPhone(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const digits = input.replace(/\D/g, '')
  const normalized = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits
  if (!normalized || normalized.length < 10 || normalized.length > 15) return null
  return normalized
}

export function isValidWhatsAppProvider(input: unknown): input is 'MANUAL' | 'EVOLUTION' | 'ZAPI' {
  return input === 'MANUAL' || input === 'EVOLUTION' || input === 'ZAPI'
}

export function isSafeGatewayUrl(input: unknown): input is string {
  if (typeof input !== 'string') return false
  let url: URL
  try {
    url = new URL(input.trim())
  } catch {
    return false
  }
  if (url.protocol !== 'https:' || url.username || url.password) return false

  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (
    hostname === 'localhost' ||
    hostname === '::1' ||
    hostname === '127.0.0.1' ||
    hostname.endsWith('.localhost')
  ) {
    return false
  }

  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname)
  if (ipv4) {
    const octets = ipv4.slice(1).map(Number)
    if (octets.some((octet) => octet > 255)) return false
    const [a, b] = octets
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return false
    }
  }

  return true
}
