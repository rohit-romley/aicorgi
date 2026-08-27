import { describe, expect, it } from 'vitest'
import { localAnalyze } from '@/lib/local-analyze'

describe('localAnalyze', () => {
  it('scores overlap and returns a tailored resume', () => {
    const result = localAnalyze(
      'Jane Doe\nSoftware engineer with React and TypeScript',
      'Looking for a React TypeScript engineer with leadership',
      'standard'
    )
    expect(result.score).toBeGreaterThan(0)
    expect(result.termsCovered).toEqual(expect.arrayContaining(['react', 'typescript', 'engineer']))
    expect(result.gaps).toEqual(expect.arrayContaining(['leadership']))
    expect(result.fixedResume.markdown).toContain('Jane Doe')
    expect(result.diag.aiProvider).toBe('fallback')
  })
})
