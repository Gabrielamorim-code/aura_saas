export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { isDemoSlug } from '@/lib/db'
import { requireSuperAdmin } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import {
  isValidId,
  isValidSlug,
  parseStrictJsonBody,
  validateStringField,
} from '@/lib/security/validators'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireSuperAdmin()
  if (!access.ok) return access.response

  const { id } = await params
  if (!isValidId(id)) {
    return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 })
  }

  try {
    const tenant = await access.prisma.tenant.findUnique({
      where: { id },
      select: {
        id: true,
        slug: true,
        name: true,
        phone: true,
        address: true,
        themeMode: true,
        inactivityDays: true,
        active: true,
        expiresAt: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { users: true, professionals: true, appointments: true, services: true } },
      },
    })
    if (!tenant) return NextResponse.json({ error: 'Salão não encontrado' }, { status: 404 })
    return NextResponse.json(tenant)
  } catch (error) {
    return handleApiError('admin/tenants/get', error, 'Erro ao buscar salão')
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireSuperAdmin()
  if (!access.ok) return access.response

  const { id } = await params
  if (!isValidId(id)) {
    return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 })
  }

  try {
    const parsed = await parseStrictJsonBody(request, [
      'name',
      'slug',
      'phone',
      'address',
      'inactivityDays',
      'active',
    ])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { name, slug, phone, address, inactivityDays, active } = parsed.data
    const updateData: {
      name?: string
      slug?: string
      phone?: string | null
      address?: string | null
      inactivityDays?: number
      active?: boolean
    } = {}

    if (name !== undefined) {
      const nameResult = validateStringField(name, { required: true, minLength: 2, maxLength: 120 })
      if (!nameResult.ok || !nameResult.value) {
        return NextResponse.json({ error: 'Nome inválido.' }, { status: 400 })
      }
      updateData.name = nameResult.value
    }

    if (slug !== undefined) {
      const normalizedSlug = typeof slug === 'string' ? slug.trim().toLowerCase() : ''
      if (!isValidSlug(normalizedSlug) || isDemoSlug(normalizedSlug)) {
        return NextResponse.json({ error: 'Slug inválido.' }, { status: 400 })
      }
      updateData.slug = normalizedSlug
    }

    if (phone !== undefined) {
      const phoneResult = validateStringField(phone, { required: false, maxLength: 30 })
      if (!phoneResult.ok) {
        return NextResponse.json({ error: 'Telefone inválido.' }, { status: 400 })
      }
      updateData.phone = phoneResult.value
    }

    if (address !== undefined) {
      const addressResult = validateStringField(address, { required: false, maxLength: 250 })
      if (!addressResult.ok) {
        return NextResponse.json({ error: 'Endereço inválido.' }, { status: 400 })
      }
      updateData.address = addressResult.value
    }

    if (inactivityDays !== undefined) {
      const days = Number(inactivityDays)
      if (!Number.isInteger(days) || days < 1 || days > 3650) {
        return NextResponse.json({ error: 'Dias de inatividade inválidos.' }, { status: 400 })
      }
      updateData.inactivityDays = days
    }

    if (active !== undefined) {
      if (typeof active !== 'boolean') {
        return NextResponse.json({ error: 'Status ativo inválido.' }, { status: 400 })
      }
      updateData.active = active
    }

    if (!Object.keys(updateData).length) {
      return NextResponse.json({ error: 'Nenhuma alteração informada.' }, { status: 400 })
    }

    const tenant = await access.prisma.tenant.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        slug: true,
        name: true,
        phone: true,
        address: true,
        inactivityDays: true,
        active: true,
        updatedAt: true,
      },
    })
    return NextResponse.json(tenant)
  } catch (error) {
    return handleApiError('admin/tenants/update', error, 'Erro ao atualizar')
  }
}
