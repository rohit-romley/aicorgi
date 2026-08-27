import { q } from './scope'

export type Expression = 'happy' | 'sad'

function getCorgiRoot(): HTMLElement | null {
  return q('.corgi')
}

function getTail(): HTMLElement | null {
  return q('.tail')
}

function getRightEar(): HTMLElement | null {
  return q('.ear--r')
}

function getLeftEar(): HTMLElement | null {
  return q('.ear--l')
}

const listeners = new Set<(expr: Expression) => void>()

export function getExpression(): Expression {
  const root = getCorgiRoot()
  if (!root) return 'happy'
  return (root.getAttribute('data-expression') as Expression) || 'happy'
}

export function setExpression(expr: Expression, _opts?: { silent?: boolean }): void {
  const root = getCorgiRoot()
  if (!root) return
  const happy = expr === 'happy'
  const tail = getTail()
  const earR = getRightEar()
  const earL = getLeftEar()

  if (happy) {
    root.classList.add('corgi--happy')
    root.classList.remove('corgi--sad')
    root.setAttribute('data-expression', 'happy')
    if (tail) tail.style.animationPlayState = ''
    if (earR) { earR.style.animation = ''; earR.style.transform = '' }
    if (earL) { earL.style.animation = ''; earL.style.transform = '' }
  } else {
    root.classList.add('corgi--sad')
    root.classList.remove('corgi--happy')
    root.setAttribute('data-expression', 'sad')
    if (tail) tail.style.animationPlayState = 'paused'
    if (earR) { earR.style.animation = 'none'; earR.style.transform = 'rotate(100deg)' }
    if (earL) { earL.style.animation = 'none'; earL.style.transform = 'rotate(-100deg)' }
  }

  for (const cb of listeners) cb(expr)
  try {
    document.dispatchEvent(new CustomEvent('corgi:expression', { detail: { expr } }))
  } catch {}
}

export function onExpressionChange(cb: (expr: Expression) => void): () => void {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}


