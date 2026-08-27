/**
 * Resolve a file that ships in the extension pack.
 * Never bake an extension ID. Never return an invalid extension origin
 * (empty path, parent-walk, missing runtime id, or a failed getURL).
 * Callers must skip src / href / fetch / Audio when this returns null.
 */

const PARENT_SEGMENT = /(^|\/)\.\.(?:\/|$)/

export function isAssignableResourceUrl(url?: string | null): url is string {
  if (typeof url !== 'string') return false
  const trimmed = url.trim()
  if (!trimmed) return false
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'chrome-extension:') {
      if (parsed.hostname === 'invalid') return false
      if (parsed.pathname === '/' || parsed.pathname === '') return false
    }
    return (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'chrome-extension:' ||
      parsed.protocol === 'data:' ||
      parsed.protocol === 'blob:'
    )
  } catch {
    return false
  }
}

export function setSrcIfSafe(
  el: { src: string },
  url: string | null | undefined
): boolean {
  if (!isAssignableResourceUrl(url)) return false
  el.src = url
  return true
}

export function getExtensionUrl(path?: string | null): string | null {
  if (typeof path !== 'string') return null
  const trimmed = path.trim().replace(/^\//, '')
  if (!trimmed) return null
  if (trimmed === '.' || trimmed === './') return null
  if (PARENT_SEGMENT.test(trimmed)) return null

  try {
    if (typeof chrome === 'undefined' || !chrome.runtime?.getURL || !chrome.runtime.id) {
      return null
    }
    const url = chrome.runtime.getURL(trimmed)
    if (!isAssignableResourceUrl(url)) return null
    return url
  } catch {
    return null
  }
}
