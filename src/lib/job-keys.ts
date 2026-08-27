const COACH_PREFIX = 'jobs_coach:li_job:'
const PUBLIC_PREFIX = 'li_job:'

/**
 * Pull a LinkedIn numeric job id from a url, coach key, or public job key.
 */
export function extractLinkedInJobId(jobKeyOrUrl: string): string | null {
  if (typeof jobKeyOrUrl !== 'string') return null
  const trimmed = jobKeyOrUrl.trim()
  if (!trimmed) return null

  const coach = trimmed.match(/^jobs_coach:li_job:(\d+)$/)
  if (coach && coach[1]) return coach[1]

  const pub = trimmed.match(/^li_job:(\d+)$/)
  if (pub && pub[1]) return pub[1]

  if (/^\d+$/.test(trimmed)) return trimmed

  try {
    const origin = 'https://www.linkedin.com'
    const url = new URL(trimmed, origin)
    const queryId = url.searchParams.get('currentJobId') || url.searchParams.get('jobId')
    if (queryId && /^\d+$/.test(queryId)) return queryId
    const path = url.pathname.match(/\/jobs\/view\/(\d+)/)
    if (path && path[1]) return path[1]
  } catch {
    return null
  }

  return null
}

/** chrome.storage key for a JobCoachRecord */
export function coachStorageKeyFromJobKey(jobKey: string): string {
  const id = extractLinkedInJobId(jobKey)
  if (id) return `${COACH_PREFIX}${id}`
  return jobKey.startsWith('jobs_coach:') ? jobKey : `jobs_coach:${jobKey}`
}

/** Applications / tailored API key */
export function publicJobKeyFromAny(jobKey: string): string {
  const id = extractLinkedInJobId(jobKey)
  if (id) return `${PUBLIC_PREFIX}${id}`
  return jobKey
}

export function isCoachStorageKey(key: string): boolean {
  return key.startsWith('jobs_coach:')
}
