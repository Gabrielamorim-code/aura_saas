'use client'

import { createContext, useContext, type CSSProperties, type ReactNode } from 'react'
import {
  getBrandForeground,
  normalizeBrandColor,
} from '@/lib/logo-theme'

export interface TenantBrandContextValue {
  tenantName: string
  logo: string | null
}

const TenantBrandContext = createContext<TenantBrandContextValue | null>(null)

export function useTenantBrand() {
  return useContext(TenantBrandContext)
}

export function TenantThemeWrapper({
  children,
  tenantName,
  logo,
  themeMode,
  brandPrimary,
  brandSecondary,
  brandBackground,
}: {
  children: ReactNode
  tenantName: string
  logo: string | null
  themeMode: string
  brandPrimary: string | null
  brandSecondary: string | null
  brandBackground: string | null
}) {
  const mode = themeMode === 'LIGHT' || themeMode === 'LOGO' ? themeMode : 'DARK'
  const background = brandBackground === 'DARK' ? 'DARK' : 'LIGHT'
  const baseMode = mode === 'LOGO' ? background : mode
  const style: (CSSProperties & Record<
    '--primary' | '--primary-foreground' | '--ring' | '--accent' | '--accent-foreground' | '--tenant-gold-start' | '--tenant-gold-end',
    string
  >) | undefined = mode === 'LOGO'
    ? {
        '--primary': normalizeBrandColor(brandPrimary, '43 62% 55%'),
        '--primary-foreground': getBrandForeground(brandPrimary, '43 62% 55%'),
        '--ring': normalizeBrandColor(brandPrimary, '43 62% 55%'),
        '--accent': normalizeBrandColor(brandSecondary, '43 45% 88%'),
        '--accent-foreground': getBrandForeground(brandSecondary, '43 45% 58%'),
        '--tenant-gold-start': normalizeBrandColor(brandPrimary, '43 62% 55%'),
        '--tenant-gold-end': normalizeBrandColor(brandSecondary, '43 70% 65%'),
      }
    : undefined

  return (
    <TenantBrandContext.Provider value={{ tenantName, logo }}>
      <div
        className={`tenant-theme tenant-theme-${baseMode.toLowerCase()}${mode === 'LOGO' ? ' tenant-theme-logo' : ''} min-h-screen bg-background text-foreground`}
        data-tenant-theme={mode}
        style={style}
        suppressHydrationWarning
      >
        {children}
      </div>
    </TenantBrandContext.Provider>
  )
}
