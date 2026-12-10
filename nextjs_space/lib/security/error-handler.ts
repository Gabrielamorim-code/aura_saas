import { NextResponse } from 'next/server'

interface PrismaLikeError {
  code?: unknown
  message?: unknown
}

function getPrismaCode(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null
  const candidate = error as PrismaLikeError
  return typeof candidate.code === 'string' ? candidate.code : null
}

export function sanitizeLogMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error)
  return raw.replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, '[REDACTED_DB_URL]')
}

export function handleApiError(
  context: string,
  error: unknown,
  fallbackMessage = 'Ocorreu um erro ao processar a solicitação.',
): NextResponse {
  console.error(`[API Error] ${context}:`, sanitizeLogMessage(error))

  const prismaCode = getPrismaCode(error)
  if (prismaCode === 'P2002') {
    return NextResponse.json(
      { error: 'Já existe um registro com os dados informados.' },
      { status: 409 },
    )
  }
  if (prismaCode === 'P2025') {
    return NextResponse.json(
      { error: 'Registro não encontrado.' },
      { status: 404 },
    )
  }
  if (prismaCode === 'P2003') {
    return NextResponse.json(
      { error: 'Referência inválida para os dados informados.' },
      { status: 400 },
    )
  }

  const isProd = process.env.NODE_ENV === 'production'
  if (isProd) {
    return NextResponse.json({ error: fallbackMessage }, { status: 500 })
  }

  return NextResponse.json({ error: fallbackMessage }, { status: 500 })
}

export function jsonError(message: string, status: number, headers?: HeadersInit): NextResponse {
  return NextResponse.json({ error: message }, { status, headers })
}
