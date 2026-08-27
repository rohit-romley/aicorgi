import { describe, expect, it } from 'vitest'
import {
  buildCoverLetterSnippet,
  extractKeywordSuggestions,
  extractResumeBullets,
  extractSummarySnippet,
} from '@/lib/assist-snippets'

const SAMPLE = `# Tailored Resume

## Summary
Resume aligned to this role. Emphasized: **react, typescript**.

- Shipped a React dashboard used by 40 operators
- Mentored two TypeScript engineers

## Experience
- Led weekly standups

## Keywords to add if true
- leadership
- graphql
`

describe('extractKeywordSuggestions', () => {
  it('reads the keywords-to-add list', () => {
    expect(extractKeywordSuggestions(SAMPLE)).toEqual(['leadership', 'graphql'])
  })

  it('returns an empty list when the section is missing', () => {
    expect(extractKeywordSuggestions('# Resume\n\nHello')).toEqual([])
  })
})

describe('extractSummarySnippet', () => {
  it('returns the summary paragraph without markdown markers', () => {
    expect(extractSummarySnippet(SAMPLE)).toContain('Emphasized: react, typescript')
  })
})

describe('extractResumeBullets', () => {
  it('returns unique dash bullets', () => {
    expect(extractResumeBullets(SAMPLE)).toEqual([
      'Shipped a React dashboard used by 40 operators',
      'Mentored two TypeScript engineers',
      'Led weekly standups',
    ])
  })
})

describe('buildCoverLetterSnippet', () => {
  it('builds a short first-person note the user can paste', () => {
    const note = buildCoverLetterSnippet({
      title: 'Staff Engineer',
      company: 'Clio',
      summary: 'Resume aligned to this role. Emphasized: react.',
      keywords: ['leadership'],
    })
    expect(note).toContain('Staff Engineer')
    expect(note).toContain('Clio')
    expect(note).toContain('react')
    expect(note).not.toMatch(/I automatically applied/i)
  })
})
