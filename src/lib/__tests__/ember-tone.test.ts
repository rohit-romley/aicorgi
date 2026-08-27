import { describe, expect, it } from 'vitest'
import { matchScoreTone } from '@/lib/ember-tone'

describe('matchScoreTone', () => {
  it('uses leaf for strong matches', () => {
    expect(matchScoreTone(70)).toBe('leaf')
    expect(matchScoreTone(98)).toBe('leaf')
  })

  it('uses caramel for mid matches', () => {
    expect(matchScoreTone(50)).toBe('caramel')
    expect(matchScoreTone(69)).toBe('caramel')
  })

  it('uses cascara for weak matches', () => {
    expect(matchScoreTone(49)).toBe('cascara')
    expect(matchScoreTone(0)).toBe('cascara')
  })
})
