export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getDbForSlug } from '@/lib/db'

export async function PATCH(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const { slug } = await params
  const user = session.user as { role?: string; tenantSlug?: string | null }
  if (user.role !== 'ADMIN' || user.tenantSlug !== slug) {
    return NextResponse.json({ error: 'Somente o administrador deste salão pode alterar suas configurações.' }, { status: 403 })
  }

  const prisma = getDbForSlug(slug)
  try {
    const data = await request.json()
    const themeModes = ['LIGHT', 'DARK', 'LOGO']
    if (typeof data.name !== 'string' || !data.name.trim()) {
      return NextResponse.json({ error: 'Informe o nome do salão.' }, { status: 400 })
    }
    if (!themeModes.includes(data.themeMode)) {
      return NextResponse.json({ error: 'Selecione um modo de tema válido.' }, { status: 400 })
    }
    if (!Number.isInteger(data.inactivityDays) || data.inactivityDays < 1) {
      return NextResponse.json({ error: 'Os dias de inatividade devem ser um número inteiro positivo.' }, { status: 400 })
    }

    const isValidBrandColor = (value: unknown) =>
      typeof value === 'string' && (
        /^#[\da-f]{6}$/i.test(value) ||
        /^([\d.]+)\s+([\d.]+)%\s+([\d.]+)%$/.test(value) ||
        /^hsl\(\s*[\d.]+(?:deg)?[\s,]+[\d.]+%[\s,]+[\d.]+%\s*\)$/i.test(value)
      )
    for (const [field, value] of [
      ['brandPrimary', data.brandPrimary],
      ['brandSecondary', data.brandSecondary],
    ] as const) {
      if (value !== null && value !== undefined && !isValidBrandColor(value)) {
        return NextResponse.json({ error: `A cor ${field === 'brandPrimary' ? 'primária' : 'secundária'} é inválida.` }, { status: 400 })
      }
    }
    if (data.brandBackground !== 'LIGHT' && data.brandBackground !== 'DARK') {
      return NextResponse.json({ error: 'Selecione um fundo claro ou escuro para o tema da logo.' }, { status: 400 })
    }
    if (data.logo !== undefined && data.logo !== null) {
      if (
        typeof data.logo !== 'string' ||
        data.logo.length > 2 * 1024 * 1024 ||
        !/^data:image\/png;base64,[\da-z+/]+=*$/i.test(data.logo)
      ) {
        return NextResponse.json({ error: 'A logo precisa ser uma imagem PNG otimizada de até 512 × 512 px.' }, { status: 400 })
      }
    }
    if (typeof data.phone !== 'string' || typeof data.address !== 'string') {
      return NextResponse.json({ error: 'Telefone e endereço devem ser textos válidos.' }, { status: 400 })
    }

    await prisma.tenant.update({
      where: { slug },
      data: {
        name: data.name.trim(),
        phone: data.phone.trim() || null,
        address: data.address.trim() || null,
        inactivityDays: data.inactivityDays,
        themeMode: data.themeMode,
        brandPrimary: data.brandPrimary ?? null,
        brandSecondary: data.brandSecondary ?? null,
        brandBackground: data.brandBackground,
        ...(data.logo !== undefined ? { logo: data.logo } : {}),
      },
    })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Tenant settings update failed:', error)
    return NextResponse.json({ error: 'Não foi possível salvar as configurações do salão.' }, { status: 500 })
  }
}
