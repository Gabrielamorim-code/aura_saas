export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getDbForSlug, isDemoSlug, prisma } from '@/lib/db'
import { handleApiError } from '@/lib/security/error-handler'
import {
  isValidDateOnly,
  parseStrictJsonBody,
  validateStringField,
} from '@/lib/security/validators'

export async function PATCH(request: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  try {
    const parsed = await parseStrictJsonBody(request, ['name', 'phone', 'birthday'])
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { name, phone, birthday } = parsed.data
    const nameResult = validateStringField(name, { required: true, minLength: 2, maxLength: 120 })
    if (!nameResult.ok || !nameResult.value) {
      return NextResponse.json({ error: 'Informe um nome válido.' }, { status: 400 })
    }

    const phoneResult = validateStringField(phone, { required: false, maxLength: 30 })
    if (!phoneResult.ok) {
      return NextResponse.json({ error: 'Telefone inválido.' }, { status: 400 })
    }

    let parsedBirthday: Date | null = null
    if (birthday !== undefined && birthday !== null && birthday !== '') {
      if (!isValidDateOnly(birthday)) {
        return NextResponse.json({ error: 'Data de nascimento inválida.' }, { status: 400 })
      }
      parsedBirthday = new Date(`${birthday}T00:00:00.000Z`)
      if (parsedBirthday > new Date()) {
        return NextResponse.json({ error: 'Data de nascimento não pode ser futura.' }, { status: 400 })
      }
    }

    const user = session.user as { tenantSlug?: string | null; tenantId?: string | null }
    const database = user.tenantSlug ? getDbForSlug(user.tenantSlug) : prisma

    if (user.tenantSlug) {
      const tenant = await database.tenant.findUnique({
        where: { slug: user.tenantSlug },
        select: { id: true, active: true, expiresAt: true },
      })
      if (!tenant || !tenant.active) {
        return NextResponse.json({ error: 'Estabelecimento inativo.' }, { status: 403 })
      }
      if (isDemoSlug(user.tenantSlug) && (!tenant.expiresAt || tenant.expiresAt <= new Date())) {
        return NextResponse.json({ error: 'Esta demonstração expirou.' }, { status: 410 })
      }
    }

    const updatedUser = await database.user.update({
      where: { id: session.user.id },
      data: {
        name: nameResult.value,
        phone: phoneResult.value,
        birthday: parsedBirthday,
      },
      select: { id: true, name: true },
    })

    return NextResponse.json(updatedUser)
  } catch (error) {
    return handleApiError('profile/update', error, 'Erro ao atualizar perfil.')
  }
}
