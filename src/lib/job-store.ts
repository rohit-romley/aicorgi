import type { JobCoachRecord } from '@/types/coaching'
import {
  coachStorageKeyFromJobKey,
  extractLinkedInJobId,
  isCoachStorageKey,
  publicJobKeyFromAny,
} from '@/lib/job-keys'

export const RESUME_TEXT_KEY = 'resume_raw_text_v2'
export const RESUME_TAILOR_KEY = 'resume_tailor_text_v1'
export const TAILORED_MAP_KEY = 'aicorgi_tailored_v1'
export const BACKUP_VERSION = 1

export type AppliedJob = {
  job_id: string | null
  job_key: string | null
  title: string | null
  company: string | null
  job_url: string | null
  applied_at: string | null
  completed_at: string | null
  last_event_at: string | null
  tailored_status: 'ready' | 'generating' | 'failed' | null
  tailored_updated_at: string | null
}

export type AppliedJobSort =
  | 'applied_at_desc'
  | 'applied_at_asc'
  | 'company_asc'
  | 'company_desc'
  | 'title_asc'
  | 'title_desc'

export type TailoredResumeRecord = {
  jobKey: string
  jobId: string | null
  content: string
  title: string | null
  company: string | null
  jobUrl: string | null
  metadata: Record<string, unknown>
  status: 'ready' | 'generating' | 'failed'
  updatedAt: number
}

export type AicorgiBackup = {
  version: number
  exportedAt: string
  resumeRawText: string
  jobs: Record<string, JobCoachRecord>
  tailored: Record<string, TailoredResumeRecord>
}

type TailoredMap = Record<string, TailoredResumeRecord>

async function storageGet<T extends Record<string, unknown>>(keys: string[] | null): Promise<T> {
  return (await chrome.storage.local.get(keys)) as T
}

async function storageSet(values: Record<string, unknown>): Promise<void> {
  await chrome.storage.local.set(values)
}

async function storageRemove(keys: string[]): Promise<void> {
  if (keys.length === 0) return
  await chrome.storage.local.remove(keys)
}

export async function getResumeText(): Promise<string> {
  const data = await storageGet<Record<string, string>>([RESUME_TEXT_KEY, RESUME_TAILOR_KEY])
  const v2 = data[RESUME_TEXT_KEY]
  if (typeof v2 === 'string' && v2.length > 0) return v2
  const v1 = data[RESUME_TAILOR_KEY]
  return typeof v1 === 'string' ? v1 : ''
}

export async function saveResumeText(text: string): Promise<void> {
  const clipped = String(text || '').slice(0, 200000)
  await storageSet({
    [RESUME_TEXT_KEY]: clipped,
    [RESUME_TAILOR_KEY]: clipped,
  })
}

async function getTailoredMap(): Promise<TailoredMap> {
  const data = await storageGet<Record<string, TailoredMap>>([TAILORED_MAP_KEY])
  const map = data[TAILORED_MAP_KEY]
  if (!map || typeof map !== 'object') return {}
  return map
}

async function setTailoredMap(map: TailoredMap): Promise<void> {
  await storageSet({ [TAILORED_MAP_KEY]: map })
}

export async function listCoachRecords(): Promise<Array<{ key: string; record: JobCoachRecord }>> {
  const all = await storageGet<Record<string, unknown>>(null)
  const rows: Array<{ key: string; record: JobCoachRecord }> = []
  for (const [key, value] of Object.entries(all)) {
    if (!isCoachStorageKey(key)) continue
    if (!value || typeof value !== 'object') continue
    rows.push({ key, record: value as JobCoachRecord })
  }
  return rows
}

function tailoredStatusForJob(
  jobKey: string,
  record: JobCoachRecord,
  tailored: TailoredMap
): { status: AppliedJob['tailored_status']; updatedAt: string | null } {
  const pub = publicJobKeyFromAny(jobKey)
  const saved = tailored[pub] || tailored[jobKey]
  if (saved) {
    return {
      status: saved.status,
      updatedAt: saved.updatedAt ? new Date(saved.updatedAt).toISOString() : null,
    }
  }
  if (record.fixedResume && (record.fixedResume.markdown || record.fixedResume.text)) {
    return {
      status: 'ready',
      updatedAt: record.fixedResume.timestamp
        ? new Date(record.fixedResume.timestamp).toISOString()
        : null,
    }
  }
  return { status: null, updatedAt: null }
}

export function recordToAppliedJob(
  key: string,
  record: JobCoachRecord,
  tailored: TailoredMap = {}
): AppliedJob | null {
  if (!record.applied) return null
  const jobId = extractLinkedInJobId(key) || extractLinkedInJobId(record.jobUrl || '')
  const jobKey = jobId ? publicJobKeyFromAny(jobId) : publicJobKeyFromAny(key)
  const tailoredInfo = tailoredStatusForJob(jobKey, record, tailored)
  const appliedAt = record.appliedAt ? new Date(record.appliedAt).toISOString() : null
  return {
    job_id: jobId,
    job_key: jobKey,
    title: record.jobTitle || null,
    company: record.companyName || null,
    job_url: record.jobUrl || null,
    applied_at: appliedAt,
    completed_at: record.currentStatus === 'completed' && record.updatedAt
      ? new Date(record.updatedAt).toISOString()
      : null,
    last_event_at: record.updatedAt ? new Date(record.updatedAt).toISOString() : appliedAt,
    tailored_status: tailoredInfo.status,
    tailored_updated_at: tailoredInfo.updatedAt,
  }
}

function compareApplied(a: AppliedJob, b: AppliedJob, sort: AppliedJobSort): number {
  const titleA = (a.title || '').toLowerCase()
  const titleB = (b.title || '').toLowerCase()
  const companyA = (a.company || '').toLowerCase()
  const companyB = (b.company || '').toLowerCase()
  const timeA = a.applied_at ? Date.parse(a.applied_at) : 0
  const timeB = b.applied_at ? Date.parse(b.applied_at) : 0

  switch (sort) {
    case 'title_asc':
      return titleA.localeCompare(titleB)
    case 'title_desc':
      return titleB.localeCompare(titleA)
    case 'company_asc':
      return companyA.localeCompare(companyB)
    case 'company_desc':
      return companyB.localeCompare(companyA)
    case 'applied_at_asc':
      return timeA - timeB
    case 'applied_at_desc':
      return timeB - timeA
    default: {
      const _never: never = sort
      return _never
    }
  }
}

export async function getAppliedJobs(
  opts: { search?: string; sort?: AppliedJobSort } = {}
): Promise<AppliedJob[]> {
  const { search, sort = 'applied_at_desc' } = opts
  const [rows, tailored] = await Promise.all([listCoachRecords(), getTailoredMap()])
  let jobs = rows
    .map(({ key, record }) => recordToAppliedJob(key, record, tailored))
    .filter((row): row is AppliedJob => row !== null)

  if (search && search.trim()) {
    const q = search.trim().toLowerCase()
    jobs = jobs.filter((job) => {
      const title = (job.title || '').toLowerCase()
      const company = (job.company || '').toLowerCase()
      return title.includes(q) || company.includes(q)
    })
  }

  jobs.sort((a, b) => compareApplied(a, b, sort))
  return jobs
}

export async function saveTailoredResume(input: {
  jobKey: string
  jobId?: string | null
  content: string
  title?: string | null
  company?: string | null
  jobUrl?: string | null
  metadata?: Record<string, unknown>
  status?: 'ready' | 'generating' | 'failed'
}): Promise<TailoredResumeRecord> {
  if (!input.jobKey) {
    throw new Error('Missing required parameters')
  }
  const pub = publicJobKeyFromAny(input.jobKey)
  const jobId = input.jobId || extractLinkedInJobId(input.jobKey)
  const record: TailoredResumeRecord = {
    jobKey: pub,
    jobId,
    content: String(input.content || '').slice(0, 200000),
    title: input.title ?? null,
    company: input.company ?? null,
    jobUrl: input.jobUrl ?? null,
    metadata: input.metadata || {},
    status: input.status || 'ready',
    updatedAt: Date.now(),
  }

  const map = await getTailoredMap()
  map[pub] = record
  await setTailoredMap(map)

  const coachKey = coachStorageKeyFromJobKey(input.jobKey)
  const existing = await storageGet<Record<string, JobCoachRecord>>([coachKey])
  const coach = existing[coachKey]
  if (coach && typeof coach === 'object') {
    const next: JobCoachRecord = {
      ...coach,
      fixedResume: {
        markdown: record.content,
        text: record.content,
        timestamp: record.updatedAt,
      },
      updatedAt: Date.now(),
    }
    await storageSet({ [coachKey]: next })
  }

  return record
}

export async function getTailoredResume(jobKey: string): Promise<{
  found: boolean
  content: string
  metadata: Record<string, unknown>
  status: 'ready' | 'generating' | 'failed'
  error_message?: string
}> {
  if (!jobKey) {
    return { found: false, content: '', metadata: {}, status: 'failed', error_message: 'Missing required parameters' }
  }
  const pub = publicJobKeyFromAny(jobKey)
  const map = await getTailoredMap()
  const saved = map[pub] || map[jobKey]
  if (saved) {
    return {
      found: true,
      content: saved.content,
      metadata: saved.metadata || {},
      status: saved.status,
    }
  }

  const coachKey = coachStorageKeyFromJobKey(jobKey)
  const existing = await storageGet<Record<string, JobCoachRecord>>([coachKey])
  const coach = existing[coachKey]
  const fromCoach = coach && coach.fixedResume
    ? (coach.fixedResume.markdown || coach.fixedResume.text || '')
    : ''
  if (fromCoach) {
    return {
      found: true,
      content: fromCoach,
      metadata: {},
      status: 'ready',
    }
  }

  return { found: false, content: '', metadata: {}, status: 'failed', error_message: 'Tailored resume not found' }
}

export async function deleteTailoredResume(jobKey: string): Promise<void> {
  const pub = publicJobKeyFromAny(jobKey)
  const map = await getTailoredMap()
  delete map[pub]
  delete map[jobKey]
  await setTailoredMap(map)
}

export async function exportBackup(): Promise<AicorgiBackup> {
  const [resumeRawText, rows, tailored] = await Promise.all([
    getResumeText(),
    listCoachRecords(),
    getTailoredMap(),
  ])
  const jobs: Record<string, JobCoachRecord> = {}
  for (const row of rows) {
    jobs[row.key] = row.record
  }
  return {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    resumeRawText,
    jobs,
    tailored,
  }
}

export function parseAndValidateBackup(raw: unknown): AicorgiBackup {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Backup file is not valid JSON')
  }
  const data = raw as Partial<AicorgiBackup>
  if (data.version !== BACKUP_VERSION) {
    throw new Error('Unsupported backup version')
  }
  if (typeof data.resumeRawText !== 'string') {
    throw new Error('Backup is missing resume text')
  }
  if (!data.jobs || typeof data.jobs !== 'object' || Array.isArray(data.jobs)) {
    throw new Error('Backup is missing jobs')
  }
  if (!data.tailored || typeof data.tailored !== 'object' || Array.isArray(data.tailored)) {
    throw new Error('Backup is missing tailored resumes')
  }
  return {
    version: BACKUP_VERSION,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : new Date().toISOString(),
    resumeRawText: data.resumeRawText,
    jobs: data.jobs,
    tailored: data.tailored,
  }
}

export async function importBackup(backup: AicorgiBackup): Promise<void> {
  const all = await storageGet<Record<string, unknown>>(null)
  const stale = Object.keys(all).filter((key) => isCoachStorageKey(key))
  await storageRemove(stale)
  await saveResumeText(backup.resumeRawText)
  await setTailoredMap(backup.tailored || {})
  if (Object.keys(backup.jobs).length > 0) {
    await storageSet(backup.jobs as unknown as Record<string, unknown>)
  }
}
