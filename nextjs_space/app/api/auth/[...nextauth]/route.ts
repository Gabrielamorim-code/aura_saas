export const dynamic = 'force-dynamic'

import { NextRequest } from 'next/server'
import { handlers } from '@/auth'
import { checkRateLimit, RATE_LIMIT_RULES, rateLimitExceededResponse } from '@/lib/security/rate-limit'

export const GET = handlers.GET

export async function POST(request: NextRequest) {
  const pathname = new URL(request.url).pathname
  if (pathname.includes('/callback/credentials')) {
    const rate = checkRateLimit(request, RATE_LIMIT_RULES.AUTH_LOGIN)
    if (!rate.allowed) {
      return rateLimitExceededResponse(
        rate,
        'Muitas tentativas de login. Aguarde alguns minutos antes de tentar novamente.',
      )
    }
  }
  return handlers.POST(request)
}
