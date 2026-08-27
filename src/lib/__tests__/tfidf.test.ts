import { describe, expect, it } from 'vitest'
import { tfidfTerms, tokenizeForTfidf } from '@/lib/tfidf'

describe('tokenizeForTfidf', () => {
  it('drops stop words and short tokens', () => {
    expect(tokenizeForTfidf('The team will work with React')).toEqual(['team', 'work', 'react'])
  })
})

describe('tfidfTerms', () => {
  it('ranks distinctive job terms above generic posting filler', () => {
    const terms = tfidfTerms(
      'We are looking for a React TypeScript engineer with GraphQL. Competitive salary and benefits. Join our growing team.',
      { maxTerms: 8 }
    )
    expect(terms).toEqual(expect.arrayContaining(['react', 'typescript', 'engineer', 'graphql']))
    expect(terms[0]).not.toBe('looking')
  })
})
