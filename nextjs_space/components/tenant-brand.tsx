'use client'

import Image from 'next/image'
import { BrandLogo } from '@/components/brand-logo'
import { cn } from '@/lib/utils'
import { useTenantBrand } from '@/components/tenant-theme-wrapper'

export function TenantBrand({
  tenantName,
  logo,
  className,
  nameClassName,
}: {
  tenantName?: string
  logo?: string | null
  className?: string
  nameClassName?: string
}) {
  const context = useTenantBrand()
  const resolvedName = tenantName ?? context?.tenantName
  if (!resolvedName) return null
  const resolvedLogo = logo === undefined ? context?.logo : logo

  return (
    <div className={cn('flex min-w-0 items-center gap-2', className)}>
      {resolvedLogo ? (
        <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-border/70 bg-background/70">
          <Image
            src={resolvedLogo}
            alt={`Logo de ${resolvedName}`}
            width={40}
            height={40}
            unoptimized
            className="h-full w-full object-contain p-1"
          />
        </span>
      ) : (
        <BrandLogo size="sm" className="h-10 w-10" />
      )}
      <span className={cn('truncate font-display text-lg font-bold', nameClassName)}>
        {resolvedName}
      </span>
    </div>
  )
}
