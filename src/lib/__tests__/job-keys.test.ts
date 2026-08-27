import { describe, expect, it } from 'vitest'
import {
  coachStorageKeyFromJobKey,
  extractLinkedInJobId,
  publicJobKeyFromAny,
} from '@/lib/job-keys'

describe('job-keys', () => {
  it('extracts ids from coach, public, raw, and url forms', () => {
    expect(extractLinkedInJobId('jobs_coach:li_job:123')).toBe('123')
    expect(extractLinkedInJobId('li_job:123')).toBe('123')
    expect(extractLinkedInJobId('123')).toBe('123')
    expect(extractLinkedInJobId('https://www.linkedin.com/jobs/view/123')).toBe('123')
    expect(extractLinkedInJobId('https://www.linkedin.com/jobs/search/?currentJobId=123')).toBe('123')
    expect(extractLinkedInJobId('https://www.linkedin.com/jobs/search-results/?jobId=123')).toBe('123')
  })

  it('normalizes storage and public keys', () => {
    expect(coachStorageKeyFromJobKey('123')).toBe('jobs_coach:li_job:123')
    expect(coachStorageKeyFromJobKey('li_job:123')).toBe('jobs_coach:li_job:123')
    expect(publicJobKeyFromAny('jobs_coach:li_job:123')).toBe('li_job:123')
  })
})
