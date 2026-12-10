export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { isDemoSlug } from '@/lib/db'
import { requireSuperAdmin } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import { isValidSlug, parseStrictJsonBody, validateStringField } from '@/lib/security/validators'

export async function POST(request: Request) {
  const access = await requireSuperAdmin()
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, ['name', 'slug'])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const nameResult = validateStringField(parsed.data.name, { required: true, minLength: 2, maxLength: 120 })
    if (!nameResult.ok || !nameResult.value) {
      return NextResponse.json({ error: 'Nome inválido (entre 2 e 120 caracteres).' }, { status: 400 })
    }

    const rawSlug = typeof parsed.data.slug === 'string' ? parsed.data.slug.trim().toLowerCase() : ''
    if (!isValidSlug(rawSlug) || isDemoSlug(rawSlug)) {
      return NextResponse.json(
        { error: 'Slug inválido. Use apenas letras minúsculas, números e hífens (sem prefixo demo-).' },
        { status: 400 },
      )
    }

    const existing = await access.prisma.tenant.findUnique({
      where: { slug: rawSlug },
      select: { id: true },
    })
    if (existing) {
      return NextResponse.json({ error: 'Slug já existe' }, { status: 400 })
    }

    const tenant = await access.prisma.tenant.create({
      data: { name: nameResult.value, slug: rawSlug },
      select: {
        id: true,
        slug: true,
        name: true,
        phone: true,
        address: true,
        inactivityDays: true,
        active: true,
        createdAt: true,
      },
    })
    return NextResponse.json(tenant, { status: 201 })
  } catch (error) {
    return handleApiError('admin/tenants/create', error, 'Erro ao criar salão')
  }
}
