import { NextResponse } from 'next/server'

export interface RateLimitRule {
  id: string
  limit: number
  windowMs: number
}

export interface RateLimitResult {
  allowed: boolean
  limit: number
  remaining: number
  resetAt: number
  retryAfterSeconds: number
}

interface BucketEntry {
  count: number
  resetAt: number
}

const globalForRateLimit = globalThis as unknown as {
  __auraRateLimitStore?: Map<string, BucketEntry>
  __auraRateLimitLastCleanup?: number
}

function getStore(): Map<string, BucketEntry> {
  if (!globalForRateLimit.__auraRateLimitStore) {
    globalForRateLimit.__auraRateLimitStore = new Map<string, BucketEntry>()
  }
  return globalForRateLimit.__auraRateLimitStore
}

function cleanupExpired(now: number, store: Map<string, BucketEntry>) {
  const lastCleanup = globalForRateLimit.__auraRateLimitLastCleanup ?? 0
  if (now - lastCleanup < 60_000 && store.size < 5_000) return
  globalForRateLimit.__auraRateLimitLastCleanup = now
  for (const [key, entry] of store.entries()) {
    if (entry.resetAt <= now) {
      store.delete(key)
    }
  }
}

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim()
  if (cfIp) return cfIp

  const realIp = request.headers.get('x-real-ip')?.trim()
  if (realIp) return realIp

  const forwardedFor = request.headers.get('x-forwarded-for')
  if (forwardedFor) {
    const first = forwardedFor.split(',')[0]?.trim()
    if (first) return first
  }

  return 'unknown'
}

export function checkRateLimit(
  request: Request,
  rule: RateLimitRule,
  extraKey?: string,
): RateLimitResult {
  const now = Date.now()
  const store = getStore()
  cleanupExpired(now, store)

  const ip = getClientIp(request)
  const key = extraKey ? `${rule.id}:${ip}:${extraKey}` : `${rule.id}:${ip}`
  const existing = store.get(key)

  if (!existing || existing.resetAt <= now) {
    const resetAt = now + rule.windowMs
    store.set(key, { count: 1, resetAt })
    return {
      allowed: true,
      limit: rule.limit,
      remaining: Math.max(0, rule.limit - 1),
      resetAt,
      retryAfterSeconds: Math.ceil(rule.windowMs / 1000),
    }
  }

  existing.count += 1
  const allowed = existing.count <= rule.limit
  const remaining = Math.max(0, rule.limit - existing.count)
  const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000))

  return {
    allowed,
    limit: rule.limit,
    remaining,
    resetAt: existing.resetAt,
    retryAfterSeconds,
  }
}

export function rateLimitExceededResponse(
  result: RateLimitResult,
  message = 'Muitas requisições. Aguarde alguns instantes e tente novamente.',
): NextResponse {
  return NextResponse.json(
    { error: message },
    {
      status: 429,
      headers: {
        'Retry-After': String(result.retryAfterSeconds),
        'X-RateLimit-Limit': String(result.limit),
        'X-RateLimit-Remaining': String(result.remaining),
        'X-RateLimit-Reset': String(Math.ceil(result.resetAt / 1000)),
      },
    },
  )
}

export const RATE_LIMIT_RULES = {
  AUTH_LOGIN: { id: 'auth-login', limit: 15, windowMs: 15 * 60 * 1000 },
  SIGNUP: { id: 'signup', limit: 10, windowMs: 15 * 60 * 1000 },
  DEMO_START: { id: 'demo-start', limit: 5, windowMs: 15 * 60 * 1000 },
  BOOKING_CREATE: { id: 'booking-create', limit: 20, windowMs: 10 * 60 * 1000 },
  COUPON_CHECK: { id: 'coupon-check', limit: 30, windowMs: 5 * 60 * 1000 },
  PUBLIC_APPOINTMENT: { id: 'public-appointment', limit: 30, windowMs: 10 * 60 * 1000 },
  AVAILABLE_SLOTS: { id: 'available-slots', limit: 120, windowMs: 5 * 60 * 1000 },
} as const
