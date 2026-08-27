import { describe, expect, it } from 'vitest'
import { AnalysisCache, GeminiRateLimiter } from '@/lib/gemini-rate-limit'

describe('GeminiRateLimiter', () => {
  it('blocks a tab that is still in cooldown', async () => {
    const limiter = new GeminiRateLimiter({
      perTabCooldownMs: 60_000,
      globalMaxPerMinute: 20,
      dailyMaxAnalyses: 50,
      timeoutMs: 1000,
      storageKey: 'gemini_rate_limit_test_cooldown',
    })
    await limiter.recordRequest(7)
    const check = await limiter.canRequest(7)
    expect(check.allowed).toBe(false)
    expect(check.reason).toMatch(/wait/i)
  })

  it('blocks after the daily cap', async () => {
    const limiter = new GeminiRateLimiter({
      perTabCooldownMs: 0,
      globalMaxPerMinute: 50,
      dailyMaxAnalyses: 2,
      timeoutMs: 1000,
      storageKey: 'gemini_rate_limit_test_daily',
    })
    await limiter.recordRequest()
    await limiter.recordRequest()
    const check = await limiter.canRequest()
    expect(check.allowed).toBe(false)
    expect(check.reason).toMatch(/Daily limit/)
  })
})

describe('AnalysisCache', () => {
  it('returns a stored result until it expires', async () => {
    const cache = new AnalysisCache({ maxAgeMs: 20, maxEntries: 4 })
    cache.set('k1', { score: 18 })
    expect(cache.get('k1')).toEqual({ score: 18 })
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(cache.get('k1')).toBeNull()
  })

  it('builds a stable key from the same resume and job text', () => {
    const cache = new AnalysisCache()
    const a = cache.generateKey('resume-a', 'jd-a', 'model')
    const b = cache.generateKey('resume-a', 'jd-a', 'model')
    const c = cache.generateKey('resume-b', 'jd-a', 'model')
    expect(a).toBe(b)
    expect(a).not.toBe(c)
  })
})
