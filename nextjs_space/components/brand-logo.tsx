import Image from 'next/image'
import { cn } from '@/lib/utils'

const logoSizes = {
  sm: 'h-12 w-12',
  md: 'h-16 w-16',
  lg: 'h-24 w-24',
} as const

export function BrandLogo({
  size = 'md',
  className,
}: {
  size?: keyof typeof logoSizes
  className?: string
}) {
  return (
    <Image
      src="/aura-logo-512.png"
      alt="Aura"
      width={512}
      height={512}
      unoptimized
      className={cn('shrink-0 object-contain mix-blend-screen', logoSizes[size], className)}
    />
  )
}
