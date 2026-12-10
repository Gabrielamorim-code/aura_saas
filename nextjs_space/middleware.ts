import { NextRequest, NextResponse } from 'next/server'
import { checkRateLimit, RATE_LIMIT_RULES, rateLimitExceededResponse } from '@/lib/security/rate-limit'

const isDev = process.env.NODE_ENV === 'development'

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? ' ws: wss:' : ''}`,
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')

function applySecurityHeaders(response: NextResponse) {
  response.headers.set('X-Frame-Options', 'DENY')
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  )
  response.headers.set('Content-Security-Policy', contentSecurityPolicy)
  if (!isDev) {
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains; preload',
    )
  }
  return response
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (request.method === 'POST') {
    if (pathname === '/api/auth/callback/credentials' || pathname === '/api/auth/login') {
      const rate = checkRateLimit(request, RATE_LIMIT_RULES.AUTH_LOGIN)
      if (!rate.allowed) {
        return applySecurityHeaders(
          rateLimitExceededResponse(
            rate,
            'Muitas tentativas de login. Aguarde alguns minutos antes de tentar novamente.',
          ),
        )
      }
    } else if (pathname === '/api/signup') {
      const rate = checkRateLimit(request, RATE_LIMIT_RULES.SIGNUP)
      if (!rate.allowed) {
        return applySecurityHeaders(
          rateLimitExceededResponse(
            rate,
            'Muitas tentativas de cadastro. Aguarde alguns minutos e tente novamente.',
          ),
        )
      }
    } else if (pathname === '/api/demo/start') {
      const rate = checkRateLimit(request, RATE_LIMIT_RULES.DEMO_START)
      if (!rate.allowed) {
        return applySecurityHeaders(
          rateLimitExceededResponse(
            rate,
            'Muitas sessões de demonstração iniciadas em sequência. Aguarde alguns minutos.',
          ),
        )
      }
    }
  }

  const response = NextResponse.next()
  return applySecurityHeaders(response)
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|aura-logo-.*\\.png|robots\\.txt|sitemap\\.xml|manifest\\.webmanifest).*)',
  ],
}
