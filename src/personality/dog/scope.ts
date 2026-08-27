// Scoped query helpers for rendering inside a ShadowRoot
// This allows vendored modules to operate within the wrapper component's
// shadow DOM instead of the global document.

let scopeRoot: Document | ShadowRoot = document

export function setDogScope(root: Document | ShadowRoot): void {
  scopeRoot = root
  try {
    // Lazy import avoidance: simple console for minimal overhead
    // eslint-disable-next-line no-console
    console.log('mockaccino:scope setDogScope', { type: (root as any)?.toString?.() || (root as any)?.nodeName || 'unknown' })
  } catch {}
}

export function q<T extends Element = HTMLElement>(selector: string): T | null {
  const el = scopeRoot.querySelector(selector) as T | null
  try {
    if (!el && selector.includes('.corgi')) {
      // eslint-disable-next-line no-console
      console.warn('mockaccino:scope q:miss', { selector })
    }
  } catch {}
  return el
}

export function getScopeRoot(): Document | ShadowRoot {
  return scopeRoot
}


