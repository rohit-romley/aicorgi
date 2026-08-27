import { describe, expect, it } from 'vitest'
import { buildApplyCaptureChecklist } from '@/lib/apply-capture'

describe('buildApplyCaptureChecklist', () => {
  it('marks captured LinkedIn fields and leaves missing ones unchecked', () => {
    const rows = buildApplyCaptureChecklist({
      title: 'Staff Software Developer',
      company: 'Clio',
      jobUrl: 'https://www.linkedin.com/jobs/view/123',
      capturedAt: 1_700_000_000_000,
    })

    expect(rows.find((row) => row.id === 'title')?.captured).toBe(true)
    expect(rows.find((row) => row.id === 'company')?.captured).toBe(true)
    expect(rows.find((row) => row.id === 'url')?.captured).toBe(true)
    expect(rows.find((row) => row.id === 'title')?.value).toBe('Staff Software Developer')
  })

  it('does not invent a title when LinkedIn did not give one', () => {
    const rows = buildApplyCaptureChecklist({
      company: 'Clio',
      capturedAt: 1,
    })
    expect(rows.find((row) => row.id === 'title')?.captured).toBe(false)
    expect(rows.find((row) => row.id === 'company')?.captured).toBe(true)
  })
})
