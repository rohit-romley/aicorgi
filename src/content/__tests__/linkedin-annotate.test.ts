import { afterEach, describe, expect, it } from 'vitest'
import {
  annotateElement,
  clearPageAnnotations,
  countPageAnnotations,
} from '@/content/linkedin-annotate'

function mountButton(label: string): HTMLButtonElement {
  const button = document.createElement('button')
  button.textContent = label
  document.body.appendChild(button)
  return button
}

afterEach(() => {
  clearPageAnnotations()
  document.body.innerHTML = ''
})

describe('linkedin page annotations', () => {
  it('draws a sketch annotation around a live element', () => {
    const apply = mountButton('Apply')
    annotateElement(apply, { type: 'box', color: '#dd8448', animationDuration: 0 })
    expect(countPageAnnotations()).toBe(1)
    expect(document.querySelectorAll('svg.rough-annotation').length).toBeGreaterThan(0)
  })

  it('keeps apply and people highlights in separate groups', () => {
    const apply = mountButton('Apply')
    const people = document.createElement('section')
    people.textContent = 'People you may know'
    document.body.appendChild(people)

    annotateElement(apply, { group: 'apply', animationDuration: 0 })
    annotateElement(people, { group: 'people', type: 'box', animationDuration: 0 })
    expect(countPageAnnotations()).toBe(2)

    clearPageAnnotations('apply')
    expect(countPageAnnotations()).toBe(1)
  })

  it('does nothing when the element is missing', () => {
    expect(() => annotateElement(null)).not.toThrow()
    expect(countPageAnnotations()).toBe(0)
  })
})
