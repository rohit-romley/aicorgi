import { q } from './scope'

export function emitBarkLines(): void {
  const head = q('.corgi .head')
  if (!head) return

  const existing = head.querySelector('.bark-lines') as HTMLElement | null
  if (existing && existing.parentElement) existing.parentElement.removeChild(existing)

  const wrap = document.createElement('div')
  wrap.className = 'bark-lines'
  for (let i = 0; i < 3; i++) {
    const line = document.createElement('div')
    line.className = 'bark-line'
    wrap.appendChild(line)
  }
  head.appendChild(wrap)

  window.setTimeout(() => {
    if (wrap.parentElement) wrap.parentElement.removeChild(wrap)
  }, 650)
}


