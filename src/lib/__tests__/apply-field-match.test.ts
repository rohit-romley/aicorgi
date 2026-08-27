import { afterEach, describe, expect, it } from 'vitest'
import { findKeywordMatchingFields } from '@/lib/apply-field-match'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('findKeywordMatchingFields', () => {
  it('matches Easy Apply fields by label, aria-label, and placeholder', () => {
    document.body.innerHTML = `
      <form>
        <label for="years">Years of experience</label>
        <input id="years" />
        <input aria-label="Phone number" />
        <textarea placeholder="Cover letter"></textarea>
        <input aria-label="City" />
      </form>
    `

    const matches = findKeywordMatchingFields(document, ['experience', 'cover', 'graphql'])
    const labels = matches.map((match) => match.label.toLowerCase())

    expect(labels.some((label) => label.includes('experience'))).toBe(true)
    expect(labels.some((label) => label.includes('cover'))).toBe(true)
    expect(labels.some((label) => label.includes('city'))).toBe(false)
    expect(matches.every((match) => match.element instanceof HTMLElement)).toBe(true)
    expect((document.getElementById('years') as HTMLInputElement).value).toBe('')
  })

  it('ignores empty or tiny keywords', () => {
    document.body.innerHTML = `<input aria-label="Email address" />`
    expect(findKeywordMatchingFields(document, ['', 'ab', '   '])).toEqual([])
  })
})
