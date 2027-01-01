'use client'

import Image from 'next/image'
import { useState } from 'react'
import { Check, ImagePlus, Moon, Sun, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { PageHeader } from '@/components/layouts/page-header'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { TenantAdminSettingsShell } from '@/components/layouts/professional-panel-shell'
import { Switch } from '@/components/ui/switch'
import {
  brandColorToHex,
  getBrandForeground,
  normalizeBrandColor,
  processLogoFile,
} from '@/lib/logo-theme'

type ThemeMode = 'LIGHT' | 'DARK' | 'LOGO'

const themeOptions: { mode: ThemeMode; title: string; description: string; icon: typeof Sun }[] = [
  { mode: 'LIGHT', title: 'Claro', description: 'Tema claro padrão da Aura.', icon: Sun },
  { mode: 'DARK', title: 'Escuro', description: 'Tema escuro padrão da Aura.', icon: Moon },
  { mode: 'LOGO', title: 'Minha logo', description: 'Cores personalizadas da identidade do seu salão.', icon: ImagePlus },
]

export function SettingsForm({
  slug,
  name: initName,
  phone: initPhone,
  address: initAddr,
  inactivityDays: initDays,
  limitSlotsPerPeriod: initLimitSlotsPerPeriod,
  maxSlotsPerPeriod: initMaxSlotsPerPeriod,
  logo: initLogo,
  themeMode: initThemeMode,
  brandPrimary: initBrandPrimary,
  brandSecondary: initBrandSecondary,
  brandBackground: initBrandBackground,
}: {
  slug: string
  name: string
  phone: string
  address: string
  inactivityDays: number
  limitSlotsPerPeriod: boolean
  maxSlotsPerPeriod: number
  logo: string | null
  themeMode: string
  brandPrimary: string | null
  brandSecondary: string | null
  brandBackground: string | null
}) {
  const [name, setName] = useState(initName)
  const [phone, setPhone] = useState(initPhone)
  const [address, setAddress] = useState(initAddr)
  const [days, setDays] = useState(initDays)
  const [limitSlotsPerPeriod, setLimitSlotsPerPeriod] = useState(initLimitSlotsPerPeriod)
  const [maxSlotsPerPeriod, setMaxSlotsPerPeriod] = useState(initMaxSlotsPerPeriod)
  const [logo, setLogo] = useState<string | null>(initLogo)
  const [themeMode, setThemeMode] = useState<ThemeMode>(
    initThemeMode === 'LIGHT' || initThemeMode === 'LOGO' ? initThemeMode : 'DARK',
  )
  const [primary, setPrimary] = useState(brandColorToHex(initBrandPrimary, '#c9a13b'))
  const [secondary, setSecondary] = useState(brandColorToHex(initBrandSecondary, '#779f3b'))
  const [brandBackground, setBrandBackground] = useState<'LIGHT' | 'DARK'>(
    initBrandBackground === 'DARK' ? 'DARK' : 'LIGHT',
  )
  const [saving, setSaving] = useState(false)
  const [processingLogo, setProcessingLogo] = useState(false)
  const router = useRouter()

  async function handleLogoSelection(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setProcessingLogo(true)
    try {
      const result = await processLogoFile(file)
      setLogo(result.dataUrl)
      setPrimary(result.palette.primary)
      setSecondary(result.palette.secondary)
      setBrandBackground(result.palette.background)
      toast.success('Logo otimizada e paleta extraída.')
    } catch (error) {
      console.error('Logo processing failed:', error)
      toast.error(error instanceof Error ? error.message : 'Não foi possível processar a logo.')
    } finally {
      setProcessingLogo(false)
    }
  }

  async function save() {
    setSaving(true)
    try {
      const response = await fetch(`/api/tenant/${slug}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          phone,
          address,
          inactivityDays: days,
          limitSlotsPerPeriod,
          maxSlotsPerPeriod,
          logo,
          themeMode,
          brandPrimary: primary,
          brandSecondary: secondary,
          brandBackground,
        }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error ?? 'Não foi possível salvar as configurações.')
      toast.success('Configurações salvas!')
      router.push(`/${slug}/admin`)
      router.refresh()
    } catch (error) {
      console.error('Tenant settings save failed:', error)
      toast.error(error instanceof Error ? error.message : 'Erro ao salvar as configurações.')
    } finally {
      setSaving(false)
    }
  }

  const previewStyle: React.CSSProperties & Record<
    '--primary' | '--primary-foreground' | '--accent' | '--accent-foreground',
    string
  > = {
    '--primary': normalizeBrandColor(primary, '43 62% 55%'),
    '--primary-foreground': getBrandForeground(primary, '43 62% 55%'),
    '--accent': normalizeBrandColor(secondary, '43 45% 88%'),
    '--accent-foreground': getBrandForeground(secondary, '43 45% 58%'),
  }

  return (
    <TenantAdminSettingsShell slug={slug}>
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader title="Configurações" description="Ajuste as informações e a identidade visual do seu salão." />

        <Card>
          <CardHeader><CardTitle>Informações do Salão</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2"><Label htmlFor="tenant-name">Nome</Label><Input id="tenant-name" value={name} onChange={(event) => setName(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="tenant-phone">Telefone</Label><Input id="tenant-phone" value={phone} onChange={(event) => setPhone(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="tenant-address">Endereço</Label><Input id="tenant-address" value={address} onChange={(event) => setAddress(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="inactivity-days">Dias de inatividade (para alertar clientes inativos)</Label><Input id="inactivity-days" type="number" min={1} value={days} onChange={(event) => setDays(Number(event.target.value))} /></div>
            <div className="space-y-3 rounded-lg border p-4">
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <Label htmlFor="limit-slots-per-period">Limitar horários exibidos por período</Label>
                  <p className="text-xs text-muted-foreground">
                    Exibe apenas os primeiros horários disponíveis de manhã, tarde e noite.
                  </p>
                </div>
                <Switch
                  id="limit-slots-per-period"
                  checked={limitSlotsPerPeriod}
                  onCheckedChange={setLimitSlotsPerPeriod}
                />
              </div>
              {limitSlotsPerPeriod && (
                <div className="space-y-2 pt-2">
                  <Label htmlFor="max-slots-per-period">Quantidade por período</Label>
                  <Input
                    id="max-slots-per-period"
                    type="number"
                    min={1}
                    max={20}
                    value={maxSlotsPerPeriod}
                    onChange={(event) => {
                      const val = Number.parseInt(event.target.value || '1', 10)
                      setMaxSlotsPerPeriod(Number.isFinite(val) ? Math.min(20, Math.max(1, val)) : 1)
                    }}
                  />
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Identidade visual</CardTitle>
            <p className="text-sm text-muted-foreground">Personalize a marca e as cores que aparecem no painel do seu salão.</p>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-3">
              <Label htmlFor="tenant-logo">Logo do salão</Label>
              <div className="flex flex-wrap items-center gap-4">
                <div className="relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl border bg-muted/40">
                  {logo
                    ? <Image src={logo} alt={`Prévia da logo de ${name}`} fill unoptimized className="object-contain p-2" />
                    : <ImagePlus className="h-7 w-7 text-muted-foreground" />}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={processingLogo}
                    onClick={() => document.getElementById('tenant-logo')?.click()}
                  >
                    <ImagePlus className="mr-2 h-4 w-4" />
                    {processingLogo ? 'Processando...' : logo ? 'Trocar logo' : 'Enviar logo'}
                  </Button>
                  {logo && (
                    <Button type="button" variant="ghost" onClick={() => setLogo(null)} disabled={processingLogo}>
                      <Trash2 className="mr-2 h-4 w-4" />Remover
                    </Button>
                  )}
                  <input
                    id="tenant-logo"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={handleLogoSelection}
                    disabled={processingLogo}
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">PNG, JPG ou WEBP; até 10 MB no envio. A imagem é otimizada para até 512 × 512 px (máx. 600 KB).</p>
            </div>

            <fieldset className="space-y-3">
              <legend className="text-sm font-medium">Tema do salão</legend>
              <div className="grid gap-3 sm:grid-cols-3">
                {themeOptions.map(({ mode, title, description, icon: Icon }) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={themeMode === mode}
                    onClick={() => setThemeMode(mode)}
                    className={`relative rounded-xl border p-4 text-left transition-colors ${
                      themeMode === mode ? 'border-primary bg-primary/10 ring-2 ring-primary/30' : 'border-border hover:border-primary/50'
                    }`}
                  >
                    {themeMode === mode && <Check className="absolute right-3 top-3 h-4 w-4 text-primary" />}
                    <Icon className="mb-3 h-5 w-5 text-primary" />
                    <span className="block font-medium">{title}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">{description}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            {themeMode === 'LOGO' && (
              <div className="space-y-5 rounded-xl border bg-muted/20 p-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="flex items-center gap-3 rounded-lg border bg-card p-3 text-sm">
                    <input type="color" value={primary} onChange={(event) => setPrimary(event.target.value)} aria-label="Cor primária da marca" className="h-9 w-12 cursor-pointer rounded border-0 bg-transparent p-0" />
                    <span><span className="block font-medium">Cor primária</span><span className="text-xs text-muted-foreground">{primary}</span></span>
                  </label>
                  <label className="flex items-center gap-3 rounded-lg border bg-card p-3 text-sm">
                    <input type="color" value={secondary} onChange={(event) => setSecondary(event.target.value)} aria-label="Cor secundária da marca" className="h-9 w-12 cursor-pointer rounded border-0 bg-transparent p-0" />
                    <span><span className="block font-medium">Cor secundária</span><span className="text-xs text-muted-foreground">{secondary}</span></span>
                  </label>
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-muted-foreground" aria-label="Amostras da paleta extraída">
                  {[['Primária', primary], ['Secundária', secondary]].map(([label, color]) => (
                    <span key={label} className="inline-flex items-center gap-2">
                      <span className="h-5 w-5 rounded-full border" style={{ backgroundColor: color }} />
                      {label}: {color}
                    </span>
                  ))}
                </div>

                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">Fundo do tema personalizado</legend>
                  <div className="flex flex-wrap gap-4">
                    {(['LIGHT', 'DARK'] as const).map((background) => (
                      <label key={background} className="flex cursor-pointer items-center gap-2 text-sm">
                        <input
                          type="radio"
                          name="brand-background"
                          value={background}
                          checked={brandBackground === background}
                          onChange={() => setBrandBackground(background)}
                        />
                        {background === 'LIGHT' ? 'Claro' : 'Escuro'}
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div className="space-y-2">
                  <p className="text-sm font-medium">Prévia ao vivo</p>
                  <div className={`space-y-4 rounded-xl border p-4 ${brandBackground === 'DARK' ? 'tenant-theme-dark' : 'tenant-theme-light'}`} style={previewStyle}>
                    <div className="flex items-center gap-3 rounded-lg border bg-background p-3">
                      <div className="relative h-9 w-9 overflow-hidden rounded-lg border bg-card">
                        {logo && <Image src={logo} alt="" fill unoptimized className="object-contain p-1" />}
                      </div>
                      <span className="truncate font-semibold text-foreground">{name || 'Nome do salão'}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <Button type="button">Botão principal</Button>
                      <Badge style={{ backgroundColor: `hsl(var(--accent))`, color: `hsl(var(--accent-foreground))` }}>Destaque</Badge>
                      <span className="text-sm font-medium text-primary">Link e texto ativo</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {logo && themeMode !== 'LOGO' && (
              <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                <span>Paleta extraída da logo:</span>
                {[['Primária', primary], ['Secundária', secondary]].map(([label, color]) => (
                  <span key={label} className="inline-flex items-center gap-2">
                    <span className="h-4 w-4 rounded-full border" style={{ backgroundColor: color }} />
                    {label}
                  </span>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button onClick={save} loading={saving} disabled={processingLogo}>Salvar configurações</Button>
        </div>
      </div>
    </TenantAdminSettingsShell>
  )
}
