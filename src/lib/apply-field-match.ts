/**
 * Read-only matching of LinkedIn apply fields to suggested keywords.
 * Never writes into inputs — the user still types or pastes.
 */

export type FieldMatch = {
  element: HTMLElement
  label: string
  keyword: string
}

const FIELD_SELECTOR = 'input, textarea, select'

export function findKeywordMatchingFields(root: ParentNode, keywords: string[]): FieldMatch[] {
  const usable = keywords
    .map((keyword) => String(keyword || '').trim().toLowerCase())
    .filter((keyword) => keyword.length >= 4)
  if (usable.length === 0) return []

  const matches: FieldMatch[] = []
  const fields = Array.from(root.querySelectorAll(FIELD_SELECTOR)) as HTMLElement[]
  for (const element of fields) {
    const label = fieldLabel(element)
    if (!label) continue
    const lowered = label.toLowerCase()
    const keyword = usable.find((term) => lowered.includes(term))
    if (!keyword) continue
    matches.push({ element, label, keyword })
  }
  return matches
}

function fieldLabel(element: HTMLElement): string {
  const labelledBy = element.getAttribute('aria-labelledby')
  if (labelledBy) {
    const fromIds = labelledBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent?.trim() || '')
      .filter(Boolean)
      .join(' ')
    if (fromIds) return fromIds
  }

  const aria = element.getAttribute('aria-label')
  if (aria && aria.trim()) return aria.trim()

  const id = element.getAttribute('id')
  if (id) {
    const forLabel = document.querySelector(`label[for="${cssEscape(id)}"]`)
    const text = forLabel && forLabel.textContent ? forLabel.textContent.trim() : ''
    if (text) return text
  }

  const wrapping = element.closest('label')
  if (wrapping && wrapping.textContent) {
    const text = wrapping.textContent.trim()
    if (text) return text
  }

  const placeholder = element.getAttribute('placeholder')
  if (placeholder && placeholder.trim()) return placeholder.trim()

  const name = element.getAttribute('name')
  return name ? name.trim() : ''
}

function cssEscape(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value)
  }
  return value.replace(/["\\]/g, '\\$&')
}
