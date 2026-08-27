import { describe, expect, it } from 'vitest'
import { matchScoreExplanation, matchScoreLabel } from '@/lib/match-score-copy'

describe('matchScoreLabel', () => {
  it('labels the number as keyword overlap, not a verdict', () => {
    expect(matchScoreLabel(5)).toBe('5% keyword overlap')
    expect(matchScoreLabel(22.4)).toBe('22% keyword overlap')
  })
})

describe('matchScoreExplanation', () => {
  it('tells the user a low score is normal and where to look next', () => {
    const copy = matchScoreExplanation(5)
    expect(copy).toMatch(/keyword overlap/i)
    expect(copy).toMatch(/5–15% is normal/)
    expect(copy).toMatch(/Keywords to add if true/)
  })
})
