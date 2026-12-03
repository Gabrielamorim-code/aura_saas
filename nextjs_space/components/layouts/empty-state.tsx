import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function EmptyState({
  icon,
  title,
  description,
  detail,
  action,
  className,
}: {
  icon: ReactNode
  title: string
  description?: string
  detail?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center gap-3 rounded-lg border border-dashed bg-muted/20 px-4 py-8 text-center', className)}>
      <div className="text-muted-foreground">{icon}</div>
      <div className="space-y-1">
        <p className="font-medium">{title}</p>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
        {detail && <p className="text-sm text-muted-foreground">{detail}</p>}
      </div>
      {action}
    </div>
  )
}
