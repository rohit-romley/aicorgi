import { afterEach, describe, expect, it } from 'vitest'
import { highlightMatchingApplyFields, clearApplyFieldHighlights } from '@/content/apply-field-assist'
import { clearPageAnnotations, countPageAnnotations } from '@/content/linkedin-annotate'

afterEach(() => {
  clearApplyFieldHighlights()
  clearPageAnnotations()
  document.body.innerHTML = ''
})

describe('highlightMatchingApplyFields', () => {
  it('annotates matching fields in the assist group without filling them', () => {
    document.body.innerHTML = `
      <form>
        <label for="years">Years of experience</label>
        <input id="years" />
        <textarea placeholder="Cover letter"></textarea>
      </form>
    `
    const count = highlightMatchingApplyFields(document, ['experience', 'cover'])
    expect(count).toBe(2)
    expect(countPageAnnotations('assist')).toBe(2)
    expect((document.getElementById('years') as HTMLInputElement).value).toBe('')
  })
})
