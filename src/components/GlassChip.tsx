import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import type { EmberTone } from '@/lib/ember-tone'

type GlassChipProps = {
  tone?: EmberTone
  children: ReactNode
  className?: string
  title?: string
}

const TONE_CLASS: Record<EmberTone, string> = {
  caramel: 'glass-chip--caramel',
  leaf: 'glass-chip--leaf',
  cascara: 'glass-chip--cascara',
  wash: 'glass-chip--wash',
  neutral: 'glass-chip--neutral',
}

export function GlassChip({ tone = 'caramel', children, className, title }: GlassChipProps): JSX.Element {
  return (
    <span className={cn('glass-chip', TONE_CLASS[tone], className)} title={title}>
      {children}
    </span>
  )
}
