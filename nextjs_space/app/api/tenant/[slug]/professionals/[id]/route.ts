export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { isDemoSlug, prisma as publicPrisma } from '@/lib/db'
import { requireAdminAccess } from '@/lib/security/auth-guard'
import { handleApiError } from '@/lib/security/error-handler'
import {
  isValidEmail,
  isValidId,
  normalizeEmail,
  parseStrictJsonBody,
  validateStringField,
} from '@/lib/security/validators'

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ slug: string; id: string }> },
) {
  const { slug, id } = await params
  if (!isValidId(id)) {
    return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 })
  }

  const access = await requireAdminAccess(slug)
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, [
      'active',
      'specialties',
      'bio',
      'name',
      'email',
    ])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { active, specialties, bio, name, email } = parsed.data
    const pro = await access.prisma.professional.findFirst({
      where: { id, tenantId: access.tenant.id },
      select: {
        id: true,
        userId: true,
        user: { select: { email: true } },
      },
    })
    if (!pro) {
      return NextResponse.json({ error: 'Profissional não encontrado' }, { status: 404 })
    }

    const userUpdate: { name?: string; email?: string } = {}
    if (name !== undefined) {
      const nameResult = validateStringField(name, { required: true, minLength: 2, maxLength: 120 })
      if (!nameResult.ok || !nameResult.value) {
        return NextResponse.json({ error: 'Nome inválido.' }, { status: 400 })
      }
      userUpdate.name = nameResult.value
    }

    if (email !== undefined) {
      if (!isValidEmail(email)) {
        return NextResponse.json({ error: 'E-mail inválido.' }, { status: 400 })
      }
      const normalizedEmail = normalizeEmail(email)
      if (normalizedEmail !== pro.user.email) {
        const duplicate = await access.prisma.user.findUnique({
          where: { email: normalizedEmail },
          select: { id: true },
        })
        if (duplicate) {
          return NextResponse.json({ error: 'E-mail já cadastrado.' }, { status: 400 })
        }
        if (isDemoSlug(slug)) {
          const duplicatePublic = await publicPrisma.user.findUnique({
            where: { email: normalizedEmail },
            select: { id: true },
          })
          if (duplicatePublic) {
            return NextResponse.json({ error: 'E-mail já cadastrado.' }, { status: 400 })
          }
        }
      }
      userUpdate.email = normalizedEmail
    }

    const proUpdate: { active?: boolean; specialties?: string | null; bio?: string | null } = {}
    if (active !== undefined) {
      if (typeof active !== 'boolean') {
        return NextResponse.json({ error: 'Status ativo inválido.' }, { status: 400 })
      }
      proUpdate.active = active
    }
    if (specialties !== undefined) {
      const specialtiesResult = validateStringField(specialties, { required: false, maxLength: 250 })
      if (!specialtiesResult.ok) {
        return NextResponse.json({ error: 'Especialidades inválidas.' }, { status: 400 })
      }
      proUpdate.specialties = specialtiesResult.value
    }
    if (bio !== undefined) {
      const bioResult = validateStringField(bio, { required: false, maxLength: 1000 })
      if (!bioResult.ok) {
        return NextResponse.json({ error: 'Biografia inválida.' }, { status: 400 })
      }
      proUpdate.bio = bioResult.value
    }

    if (!Object.keys(userUpdate).length && !Object.keys(proUpdate).length) {
      return NextResponse.json({ error: 'Nenhuma alteração informada.' }, { status: 400 })
    }

    const updated = await access.prisma.$transaction(async (tx) => {
      if (Object.keys(userUpdate).length) {
        await tx.user.updateMany({
          where: { id: pro.userId, tenantId: access.tenant.id },
          data: userUpdate,
        })
      }
      if (Object.keys(proUpdate).length) {
        await tx.professional.updateMany({
          where: { id: pro.id, tenantId: access.tenant.id },
          data: proUpdate,
        })
      }
      return tx.professional.findFirst({
        where: { id: pro.id, tenantId: access.tenant.id },
        select: {
          id: true,
          active: true,
          specialties: true,
          bio: true,
          user: { select: { name: true, email: true } },
        },
      })
    })

    return NextResponse.json(updated)
  } catch (error) {
    return handleApiError('tenant/professionals/update', error, 'Erro ao atualizar profissional')
  }
}
