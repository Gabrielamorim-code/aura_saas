const MIN_SECRET_LENGTH = 32
const MIN_SECRET_UNIQUE_CHARS = 10

const WEAK_SECRET_PATTERNS = [
  'secret',
  'changeme',
  'password',
  '123456',
  'nextauth_secret',
  'your-secret',
  'aura-secret',
]

let envChecked = false

function isBuildPhase(): boolean {
  return process.env.NEXT_PHASE === 'phase-production-build'
}

function hasSufficientEntropy(secret: string): boolean {
  if (secret.length < MIN_SECRET_LENGTH) return false
  const lower = secret.toLowerCase()
  if (WEAK_SECRET_PATTERNS.some((pattern) => lower === pattern || lower.startsWith(`${pattern}-`))) {
    return false
  }
  const uniqueChars = new Set(secret).size
  return uniqueChars >= MIN_SECRET_UNIQUE_CHARS
}

export function getAuthSecret(): string | undefined {
  return process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET
}

export function validateSecurityEnv(): { valid: boolean; issues: string[] } {
  const issues: string[] = []

  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl || !databaseUrl.trim()) {
    issues.push('Variável de ambiente obrigatória DATABASE_URL não está definida.')
  } else {
    try {
      const parsed = new URL(databaseUrl)
      if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
        issues.push('DATABASE_URL deve utilizar o protocolo postgres:// ou postgresql://.')
      }
    } catch {
      issues.push('DATABASE_URL não possui um formato de URL válido.')
    }
  }

  const secret = getAuthSecret()
  if (!secret || !secret.trim()) {
    issues.push('Variável de ambiente obrigatória NEXTAUTH_SECRET (ou AUTH_SECRET) não está definida.')
  } else if (!hasSufficientEntropy(secret.trim())) {
    issues.push(
      `NEXTAUTH_SECRET deve ter pelo menos ${MIN_SECRET_LENGTH} caracteres e entropia mínima (${MIN_SECRET_UNIQUE_CHARS} caracteres distintos).`,
    )
  }

  if (issues.length > 0 && !envChecked) {
    envChecked = true
    const summary = `[AppSec Env Check] ${issues.join(' | ')}`
    if (process.env.NODE_ENV === 'production' && !isBuildPhase()) {
      console.error(summary)
    } else {
      console.warn(summary)
    }
  }

  if (issues.length > 0 && process.env.NODE_ENV === 'production' && !isBuildPhase()) {
    throw new Error(`Configuração de ambiente insegura ou incompleta: ${issues.join(' ')}`)
  }

  return { valid: issues.length === 0, issues }
}

export function assertSecurityEnvOnStartup(): void {
  validateSecurityEnv()
}
