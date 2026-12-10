export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { isDemoSlug, prisma as publicPrisma } from '@/lib/db'
import { requireProfessionalOrAdmin } from '@/lib/security/auth-guard'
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

  const access = await requireProfessionalOrAdmin(slug)
  if (!access.ok) return access.response

  try {
    const parsed = await parseStrictJsonBody(request, ['name', 'email', 'phone', 'primaryProId'])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { name, email, phone, primaryProId } = parsed.data

    const client = await access.prisma.user.findFirst({
      where: {
        id,
        tenantId: access.tenant.id,
        role: 'CLIENT',
        ...(access.user.role === 'PROFESSIONAL'
          ? {
              OR: [
                { primaryProId: access.user.professionalId ?? '' },
                { appointments: { some: { professionalId: access.user.professionalId ?? '' } } },
              ],
            }
          : {}),
      },
      select: { id: true, email: true },
    })

    if (!client) {
      return NextResponse.json({ error: 'Cliente não encontrado neste estabelecimento' }, { status: 404 })
    }

    const updateData: {
      name?: string
      email?: string
      phone?: string | null
      primaryProId?: string | null
    } = {}

    if (name !== undefined) {
      const nameResult = validateStringField(name, { required: true, minLength: 2, maxLength: 120 })
      if (!nameResult.ok || !nameResult.value) {
        return NextResponse.json({ error: 'Nome inválido.' }, { status: 400 })
      }
      updateData.name = nameResult.value
    }

    if (email !== undefined) {
      if (!isValidEmail(email)) {
        return NextResponse.json({ error: 'E-mail inválido.' }, { status: 400 })
      }
      const normalizedEmail = normalizeEmail(email)
      if (normalizedEmail !== client.email) {
        const duplicate = await access.prisma.user.findUnique({
          where: { email: normalizedEmail },
          select: { id: true },
        })
        if (duplicate) {
          return NextResponse.json({ error: 'E-mail já cadastrado' }, { status: 400 })
        }
        if (isDemoSlug(slug)) {
          const duplicatePublic = await publicPrisma.user.findUnique({
            where: { email: normalizedEmail },
            select: { id: true },
          })
          if (duplicatePublic) {
            return NextResponse.json({ error: 'E-mail já cadastrado' }, { status: 400 })
          }
        }
      }
      updateData.email = normalizedEmail
    }

    if (phone !== undefined) {
      const phoneResult = validateStringField(phone, { required: false, maxLength: 30 })
      if (!phoneResult.ok) {
        return NextResponse.json({ error: 'Telefone inválido.' }, { status: 400 })
      }
      updateData.phone = phoneResult.value
    }

    if (primaryProId !== undefined) {
      if (access.user.role === 'PROFESSIONAL') {
        if (primaryProId !== access.user.professionalId) {
          return NextResponse.json(
            { error: 'Profissionais não podem reatribuir o profissional principal de clientes.' },
            { status: 403 },
          )
        }
      } else if (primaryProId === null || primaryProId === '') {
        updateData.primaryProId = null
      } else {
        if (!isValidId(primaryProId)) {
          return NextResponse.json({ error: 'Profissional principal inválido.' }, { status: 400 })
        }
        const pro = await access.prisma.professional.findFirst({
          where: { id: primaryProId, tenantId: access.tenant.id },
          select: { id: true },
        })
        if (!pro) {
          return NextResponse.json({ error: 'Profissional não encontrado neste estabelecimento.' }, { status: 404 })
        }
        updateData.primaryProId = pro.id
      }
    }

    if (!Object.keys(updateData).length) {
      return NextResponse.json({ error: 'Nenhuma alteração informada.' }, { status: 400 })
    }

    await access.prisma.user.updateMany({
      where: { id: client.id, tenantId: access.tenant.id, role: 'CLIENT' },
      data: updateData,
    })

    const updated = await access.prisma.user.findFirst({
      where: { id: client.id, tenantId: access.tenant.id, role: 'CLIENT' },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        primaryProId: true,
        primaryPro: {
          select: {
            id: true,
            user: { select: { name: true } },
          },
        },
      },
    })

    return NextResponse.json(updated)
  } catch (error) {
    return handleApiError('tenant/clients/update', error, 'Erro ao atualizar dados do cliente')
  }
}
