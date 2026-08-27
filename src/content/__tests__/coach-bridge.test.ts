import { describe, expect, it, vi } from 'vitest'
import { registerCoachResume, requestCoachResume } from '@/content/coach-bridge'

describe('coach-bridge', () => {
  it('routes resume requests to the registered handler', () => {
    const handler = vi.fn()
    registerCoachResume(handler)
    requestCoachResume()
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('does nothing when the handler was cleared', () => {
    registerCoachResume(null)
    expect(() => requestCoachResume()).not.toThrow()
  })
})
