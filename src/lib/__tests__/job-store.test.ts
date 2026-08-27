import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { JobCoachRecord } from '@/types/coaching'
import {
  BACKUP_VERSION,
  exportBackup,
  getAppliedJobs,
  getResumeText,
  getTailoredResume,
  importBackup,
  parseAndValidateBackup,
  saveResumeText,
  saveTailoredResume,
} from '@/lib/job-store'

function makeStore() {
  const data: Record<string, unknown> = {}
  return {
    data,
    get: vi.fn(async (keys: string[] | null) => {
      if (keys === null) return { ...data }
      const out: Record<string, unknown> = {}
      for (const key of keys) {
        if (key in data) out[key] = data[key]
      }
      return out
    }),
    set: vi.fn(async (values: Record<string, unknown>) => {
      Object.assign(data, values)
    }),
    remove: vi.fn(async (keys: string | string[]) => {
      const list = Array.isArray(keys) ? keys : [keys]
      for (const key of list) delete data[key]
    }),
  }
}

function appliedRecord(overrides: Partial<JobCoachRecord> = {}): JobCoachRecord {
  return {
    jobUrl: 'https://www.linkedin.com/jobs/view/99',
    jobTitle: 'Engineer',
    companyName: 'Acme',
    applied: true,
    appliedAt: 1_700_000_000_000,
    currentStatus: 'in_progress',
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    ...overrides,
  }
}

describe('job-store', () => {
  let store: ReturnType<typeof makeStore>

  beforeEach(() => {
    store = makeStore()
    chrome.storage.local.get = store.get as typeof chrome.storage.local.get
    chrome.storage.local.set = store.set as typeof chrome.storage.local.set
    chrome.storage.local.remove = store.remove as typeof chrome.storage.local.remove
  })

  it('saves and loads resume text locally', async () => {
    await saveResumeText('hello resume')
    expect(await getResumeText()).toBe('hello resume')
  })

  it('lists applied jobs from coach records', async () => {
    await store.set({
      'jobs_coach:li_job:99': appliedRecord(),
      'jobs_coach:li_job:100': appliedRecord({
        applied: false,
        jobTitle: 'Skipped',
        jobUrl: 'https://www.linkedin.com/jobs/view/100',
      }),
    })
    const jobs = await getAppliedJobs()
    expect(jobs).toHaveLength(1)
    expect(jobs[0].job_key).toBe('li_job:99')
    expect(jobs[0].title).toBe('Engineer')
  })

  it('saves and loads a tailored resume without a user id', async () => {
    await saveTailoredResume({
      jobKey: 'li_job:99',
      content: '# Tailored',
      title: 'Engineer',
      company: 'Acme',
    })
    const loaded = await getTailoredResume('jobs_coach:li_job:99')
    expect(loaded.found).toBe(true)
    expect(loaded.content).toBe('# Tailored')
  })

  it('exports and imports a backup, replacing local data', async () => {
    await saveResumeText('old')
    await store.set({ 'jobs_coach:li_job:1': appliedRecord({ jobTitle: 'Old' }) })

    const backup = await exportBackup()
    expect(backup.version).toBe(BACKUP_VERSION)
    expect(backup.resumeRawText).toBe('old')

    const incoming = parseAndValidateBackup({
      version: BACKUP_VERSION,
      exportedAt: '2026-08-26T00:00:00.000Z',
      resumeRawText: 'new resume',
      jobs: {
        'jobs_coach:li_job:2': appliedRecord({
          jobTitle: 'New',
          jobUrl: 'https://www.linkedin.com/jobs/view/2',
        }),
      },
      tailored: {},
    })
    await importBackup(incoming)
    expect(await getResumeText()).toBe('new resume')
    const jobs = await getAppliedJobs()
    expect(jobs.map((j) => j.job_id)).toEqual(['2'])
  })

  it('rejects invalid backups', () => {
    expect(() => parseAndValidateBackup({ version: 99, resumeRawText: '', jobs: {}, tailored: {} }))
      .toThrow(/Unsupported backup version/)
    expect(() => parseAndValidateBackup({ hello: true })).toThrow()
  })
})
