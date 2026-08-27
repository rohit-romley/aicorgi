import { parseJobAgeFromText, categorizeJobAge, type JobAgeCategory, getCurrentJobIdFromUrl, hasSelectedJob } from '@/lib/linkedin-extraction'
import { findPostedTimeText } from '@/lib/jobs-posted-time'

export interface FreshnessInfo {
  category: JobAgeCategory
  raw: string
}

let current: FreshnessInfo | null = null
let listeners: ((info: FreshnessInfo | null) => void)[] = []
let currentJobId: string | null = null

export function getCurrentFreshness(): FreshnessInfo | null { return current }
export function getCurrentJobId(): string | null { return currentJobId }

export interface FreshnessDetail extends FreshnessInfo {
  ageHours?: number
  ageLabel?: string
}

export function formatAgeLabel(hours?: number): string | undefined {
  if (hours == null || !Number.isFinite(hours)) return undefined
  const h = Math.max(0, Math.round(hours))
  if (h < 24) return `${h} ${h === 1 ? 'hour' : 'hours'}`
  const days = Math.round(h / 24)
  if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'}`
  const weeks = Math.round(days / 7)
  if (days < 60) return `${weeks} ${weeks === 1 ? 'week' : 'weeks'}`
  const months = Math.round(days / 30)
  return `${months} ${months === 1 ? 'month' : 'months'}`
}

export function getCurrentFreshnessDetail(): FreshnessDetail | null {
  try {
    if (!current) return null
    const parsed = parseJobAgeFromText(current.raw)
    const ageHours = parsed?.ageHours
    const ageLabel = formatAgeLabel(ageHours || undefined)
    return { ...current, ageHours, ageLabel }
  } catch {
    return current
  }
}

function emit(info: FreshnessInfo | null) {
  current = info
  for (const l of listeners) {
    try { l(info) } catch {}
  }
}

function findPostedText(): string | null {
  try {
    console.group('🟩 Freshness: findPostedText')
    const sel = hasSelectedJob(document)
    console.log('URL:', window.location.href)
    const result = findPostedTimeText(document, sel.jobId)
    console.groupEnd()
    return result
  } catch {
    console.groupEnd()
    return null
  }
}

function recompute() {
  // Update current job ID for coordination with coach
  const jobIdInfo = getCurrentJobIdFromUrl()
  currentJobId = jobIdInfo.id || null
  
  const raw = findPostedText()
  console.log('🟩 Freshness: recompute raw ->', raw)
  if (!raw) { emit(null); return }
  const parsed = parseJobAgeFromText(raw)
  const category: JobAgeCategory = categorizeJobAge(parsed?.ageHours, parsed?.raw)
  console.log('🟩 Freshness: parsed ->', parsed, 'category ->', category)
  if (category === 'unknown') { emit(null); return }
  emit({ category, raw: parsed?.raw || raw })
}

export function observeJobFreshness(cb: (info: FreshnessInfo | null) => void): () => void {
  listeners.push(cb)
  try { cb(current) } catch {}

  // Immediately compute and set up observers once per page
  if (listeners.length === 1) {
    recompute()
    let lastUrl = window.location.href
    setInterval(() => {
      const now = window.location.href
      if (now !== lastUrl) {
        lastUrl = now
        recompute()
      }
    }, 800)

    try {
      const listContainer = document.querySelector('.jobs-search__results-list, ul.jobs-search-results__list, .scaffold-layout__list, #main') || document.body
      const observer = new MutationObserver(() => recompute())
      observer.observe(listContainer, { subtree: true, attributes: true, attributeFilter: ['data-selected', 'aria-current', 'class'], childList: true })
    } catch {}
  }

  return () => {
    listeners = listeners.filter(l => l !== cb)
  }
}


