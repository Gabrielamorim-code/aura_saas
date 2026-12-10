export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getDbForSlug, isDemoSlug } from '@/lib/db'
import { requireProfessionalOrAdmin } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import {
  isValidId,
  isValidSlug,
  parseStrictJsonBody,
  validateStringField,
} from '@/lib/security/validators'

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (!isValidSlug(slug)) {
    return NextResponse.json({ error: 'Estabelecimento inválido' }, { status: 400 })
  }

  try {
    const prisma = getDbForSlug(slug)
    const tenant = await prisma.tenant.findUnique({
      where: { slug },
      select: { id: true, active: true, expiresAt: true },
    })
    if (!tenant || !tenant.active) {
      return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
    }
    if (isDemoSlug(slug) && (!tenant.expiresAt || tenant.expiresAt <= new Date())) {
      return NextResponse.json({ error: 'Esta demonstração expirou' }, { status: 410 })
    }

    const proId = new URL(request.url).searchParams.get('professionalId')
    if (proId && !isValidId(proId)) {
      return NextResponse.json({ error: 'Profissional inválido' }, { status: 400 })
    }

    const services = await prisma.service.findMany({
      where: {
        tenantId: tenant.id,
        active: true,
        ...(proId ? { professionalId: proId } : {}),
      },
      select: {
        id: true,
        name: true,
        description: true,
        duration: true,
        price: true,
        active: true,
        professionalId: true,
        professional: { select: { user: { select: { name: true } } } },
      },
    })
    return NextResponse.json(services)
  } catch (error) {
    return handleApiError('tenant/services/get', error, 'Erro ao listar serviços')
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, [
      'name',
      'description',
      'duration',
      'price',
      'professionalId',
    ])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { name, description, duration, price, professionalId } = parsed.data
    const nameResult = validateStringField(name, { required: true, minLength: 2, maxLength: 120 })
    if (!nameResult.ok || !nameResult.value) {
      return NextResponse.json({ error: 'Informe um nome válido para o serviço.' }, { status: 400 })
    }
    const descResult = validateStringField(description, { required: false, maxLength: 500 })
    if (!descResult.ok) {
      return NextResponse.json({ error: 'A descrição deve ter no máximo 500 caracteres.' }, { status: 400 })
    }

    const parsedDuration = Number(duration)
    const parsedPrice = Number(price)
    if (
      !isValidId(professionalId) ||
      !Number.isInteger(parsedDuration) ||
      parsedDuration < 5 ||
      parsedDuration > 480 ||
      !Number.isFinite(parsedPrice) ||
      parsedPrice < 0 ||
      parsedPrice > 100_000
    ) {
      return NextResponse.json({ error: 'Informe nome, duração e preço válidos' }, { status: 400 })
    }

    if (access.user.role === 'PROFESSIONAL' && access.user.professionalId !== professionalId) {
      return NextResponse.json({ error: 'Não autorizado para este profissional' }, { status: 403 })
    }

    const professional = await access.prisma.professional.findFirst({
      where: { id: professionalId, tenantId: access.tenant.id },
      select: { id: true },
    })
    if (!professional) {
      return NextResponse.json({ error: 'Profissional não encontrado neste estabelecimento' }, { status: 404 })
    }

    const service = await access.prisma.service.create({
      data: {
        name: nameResult.value,
        description: descResult.value,
        duration: parsedDuration,
        price: parsedPrice,
        professionalId,
        tenantId: access.tenant.id,
      },
      select: {
        id: true,
        name: true,
        description: true,
        duration: true,
        price: true,
        active: true,
        professionalId: true,
      },
    })
    return NextResponse.json(service, { status: 201 })
  } catch (error) {
    return handleApiError('tenant/services/create', error, 'Erro ao criar serviço')
  }
}
