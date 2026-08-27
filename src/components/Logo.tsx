import { cn } from '@/lib/utils'
import corgiLogo from '@/assets/corgi-logo.png'

type LogoProps = {
  size?: number
  className?: string
}

export function Logo({ size = 32, className }: LogoProps): JSX.Element {
  return (
    <img
      src={corgiLogo}
      alt="AICorgi"
      width={size}
      height={size}
      className={cn('shrink-0 rounded-xl', className)}
    />
  )
}
