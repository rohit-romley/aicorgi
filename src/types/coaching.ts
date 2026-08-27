// Lightweight coaching tracker types kept separate for surgical integration

export type CoachStep =
  | 'S0_CONSENT'
  | 'S1_TAILOR'
  | 'S1_APPLY'
  | 'S2_STRATEGY'
  | 'S3_PEOPLE'
  | 'S4_PRIORITIZE'
  | 'S5_EMAIL_SCAN'
  | 'S6_MESSAGE'
  | 'S7_EMAIL_GUESS'
  | 'S8_FOLLOWUPS'

export type CoachStatus = 'in_progress' | 'abandoned' | 'completed'

export interface JobCoachRecord {
  // Identity
  jobUrl: string
  jobTitle?: string
  companyName?: string
  companySlug?: string
  companyUrl?: string

  // Freshness/category (optional; informational)
  freshnessCategory?: 'fresh' | 'slightly-stale' | 'stale' | 'unknown'

  // Application
  applied?: boolean
  appliedAt?: number

  // Company
  employeeRange?: 'small' | 'medium' | 'large' | 'unknown'
  employeeCountText?: string
  websiteDomain?: string

  // Outreach
  peopleUrl?: string
  keywordSet?: 'exec' | 'mixed' | 'recruit' | 'custom'
  profilesOpened?: string[]
  emailsFound?: string[]
  emailPatternsTried?: string[]
  templatesCopied?: Array<'email' | 'note'>

  // Step 4 checklist (prioritize outreach)
  s4Checklist?: {
    foundTwo?: boolean
    sentNotes?: boolean
    sentRequests?: boolean
  }

  // Progress
  lastCompletedStep?: CoachStep
  currentStatus: CoachStatus
  abandonedStep?: CoachStep
  abandonedReason?: string
  abandonedAt?: number
  resumeAvailable?: boolean
  nextAction?: string
  dueAt?: number
  jobDescription?: {
    text: string
    html?: string
    sections?: Array<{ heading: string; text: string; html?: string }>
    truncated?: boolean
    updatedAt?: number
  }
  
  // AI Tailor analysis and fixed resume
  analysis?: {
    score: number
    gaps: string[]
    suggestions: string[]
    model: string
    timestamp: number
    cacheKey: string
  }
  fixedResume?: {
    markdown?: string
    text?: string
    timestamp: number
  }
  contentHash?: {
    resume: string
    jd: string
  }

  // Timestamps
  createdAt: number
  updatedAt: number
}

export interface CoachEvent {
  type:
    | 'coach_started'
    | 'coach_step_proceed'
    | 'coach_step_abandon'
    | 'coach_updated'
    | 'coach_completed'
  jobKey: string
  step?: CoachStep
  payload?: Record<string, unknown>
  at: number
}

function extractJobIdFromUrlString(jobUrl: string): string | null {
  try {
    const origin = (typeof window !== 'undefined' && (window as any).location?.origin) || 'https://www.linkedin.com'
    const u = new URL(jobUrl, origin)
    const q = u.searchParams.get('currentJobId') || u.searchParams.get('jobId')
    if (q && /^\d+$/.test(q)) return q
    const m = u.pathname.match(/\/jobs\/view\/(\d+)/)
    if (m && m[1]) return m[1]
    return null
  } catch { return null }
}

export function getJobCoachKey(jobUrl: string): string {
  const id = extractJobIdFromUrlString(jobUrl)
  if (id) return `jobs_coach:li_job:${id}`
  try {
    const keyBase = new URL(jobUrl, (typeof window !== 'undefined' ? window.location.origin : 'https://www.linkedin.com'))
    const base = keyBase.pathname + keyBase.search
    return `jobs_coach:${base}`
  } catch { return `jobs_coach:${jobUrl}` }
}


