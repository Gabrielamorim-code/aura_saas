export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { getDbForSlug, isDemoSlug, prisma as publicPrisma } from '@/lib/db'
import { requireAdminAccess } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import {
  isValidEmail,
  isValidPassword,
  isValidSlug,
  normalizeEmail,
  parseStrictJsonBody,
  validateStringField,
} from '@/lib/security/validators'

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const access = await requireAdminAccess(slug)
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, [
      'name',
      'email',
      'password',
      'specialties',
      'bio',
    ])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { name, email, password, specialties, bio } = parsed.data
    const nameResult = validateStringField(name, { required: true, minLength: 2, maxLength: 120 })
    if (!nameResult.ok || !nameResult.value) {
      return NextResponse.json({ error: 'Nome válido é obrigatório.' }, { status: 400 })
    }
    if (!isValidEmail(email) || !isValidPassword(password)) {
      return NextResponse.json({ error: 'Email e senha válidos são obrigatórios.' }, { status: 400 })
    }

    const specialtiesResult = validateStringField(specialties, { required: false, maxLength: 250 })
    if (!specialtiesResult.ok) {
      return NextResponse.json({ error: 'Especialidades devem ter no máximo 250 caracteres.' }, { status: 400 })
    }
    const bioResult = validateStringField(bio, { required: false, maxLength: 1000 })
    if (!bioResult.ok) {
      return NextResponse.json({ error: 'Biografia deve ter no máximo 1000 caracteres.' }, { status: 400 })
    }

    const normalizedEmail = normalizeEmail(email)
    const existing = await access.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    })
    if (existing) {
      return NextResponse.json({ error: 'Email já cadastrado' }, { status: 400 })
    }

    if (isDemoSlug(slug)) {
      const existingPublic = await publicPrisma.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      })
      if (existingPublic) {
        return NextResponse.json({ error: 'Email já cadastrado' }, { status: 400 })
      }
    }

    const passwordHash = await bcrypt.hash(password, 12)
    const created = await access.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: nameResult.value!,
          email: normalizedEmail,
          passwordHash,
          role: 'PROFESSIONAL',
          tenantId: access.tenant.id,
        },
        select: { id: true, name: true },
      })
      const pro = await tx.professional.create({
        data: {
          userId: user.id,
          tenantId: access.tenant.id,
          specialties: specialtiesResult.value,
          bio: bioResult.value,
        },
        select: { id: true },
      })
      return { id: pro.id, name: user.name }
    })

    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    return handleApiError('tenant/professionals/create', error, 'Erro ao criar profissional')
  }
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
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

    const pros = await prisma.professional.findMany({
      where: { tenantId: tenant.id, active: true },
      select: {
        id: true,
        specialties: true,
        bio: true,
        user: { select: { name: true, avatar: true } },
        services: {
          where: { active: true },
          select: {
            id: true,
            name: true,
            description: true,
            duration: true,
            price: true,
          },
        },
      },
    })
    return NextResponse.json(pros)
  } catch (error) {
    return handleApiError('tenant/professionals/get', error, 'Erro ao listar profissionais')
  }
}
