'use client'

import { useParams } from 'next/navigation'
import { ProfessionalPanelShell } from '@/components/layouts/professional-panel-shell'
import { Skeleton } from '@/components/ui/skeleton'

export function ProfessionalPanelLoading() {
  const { slug } = useParams<{ slug: string }>()

  return (
    <ProfessionalPanelShell slug={slug}>
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64 max-w-full" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-32 rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
    </ProfessionalPanelShell>
  )
}
