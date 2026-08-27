import { sanitizeDisplayName } from './sanitization'
import logger from '@/lib/logger'
import type { JobDescriptionExtract, JobDescriptionSection } from '@/types'

/**
 * Recursively search an object for a node containing firstName/lastName (and optionally publicIdentifier)
 */
function findNameInObject(obj: any, preferredPublicIdentifier?: string): { firstName?: string, lastName?: string } | null {
  try {
    const queue: any[] = [obj]
    let best: { firstName?: string, lastName?: string } | null = null

    while (queue.length > 0) {
      const node = queue.shift()
      if (!node || typeof node !== 'object') continue

      const keys = Object.keys(node)
      const hasFirst = keys.some(k => /^(first.?name|firstname)$/i.test(k))
      const hasLast = keys.some(k => /^(last.?name|lastname)$/i.test(k))
      const hasPublic = keys.some(k => /public.?identifier/i.test(k))

      if (hasFirst && hasLast) {
        const firstKey = keys.find(k => /^(first.?name|firstname)$/i.test(k))!
        const lastKey = keys.find(k => /^(last.?name|lastname)$/i.test(k))!
        const candidate = {
          firstName: String(node[firstKey] ?? ''),
          lastName: String(node[lastKey] ?? '')
        }
        if (!candidate.firstName && !candidate.lastName) {
          // ignore empty
        } else {
          if (preferredPublicIdentifier && hasPublic) {
            const pubKey = keys.find(k => /public.?identifier/i.test(k))!
            const pubVal = String(node[pubKey] ?? '')
            if (pubVal && pubVal === preferredPublicIdentifier) {
              return candidate
            }
          }
          // keep as best fallback
          if (!best) best = candidate
        }
      }

      for (const k of keys) {
        const v = (node as any)[k]
        if (v && typeof v === 'object') queue.push(v)
      }
    }

    return best
  } catch {
    return null
  }
}

/**
 * Extract a likely full name from the provided Document (LinkedIn-like)
 * - Uses profile page selectors, nav/feed selectors, then JSON/script data (firstName/lastName), then meta/title
 * - Optionally prefers JSON nodes matching the provided public identifier (linkedinId)
 */
export function extractFullNameFromDom(doc: Document, linkedinId?: string): string | null {
  const NON_NAME_BLOCKLIST = new Set<string>([
    'feed', 'home', 'jobs', 'notifications', 'messaging', 'my network', 'me', 'settings'
  ])

  const normalize = (s: string): string => s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

  const tokenizeLetters = (s: string): string[] => normalize(s)
    .split(/[\s\-]+/)
    .filter(t => /[a-z]/.test(t))

  const isBlocked = (candidate: string): boolean => {
    const n = normalize(candidate)
    return NON_NAME_BLOCKLIST.has(n)
  }

  const isNameSimilarToIdInternal = (name: string, id?: string): boolean => {
    if (!id) return true
    const nameTokens = tokenizeLetters(name)
    if (nameTokens.length === 0) return false
    const idTokens = id.toLowerCase().split(/[-_]+/).filter(t => /[a-z]/.test(t) && !/^\d+$/.test(t))
    if (idTokens.length === 0) return true

    // Rule 1: exact match on first token
    if (nameTokens[0] && idTokens[0] && nameTokens[0] === idTokens[0]) return true

    // Rule 2: initial match on second token (e.g., R. vs r)
    if (nameTokens.length > 1 && idTokens.length > 1) {
      const secondNameToken = nameTokens[1]
      const secondIdToken = idTokens[1]
      if (secondNameToken && secondIdToken && secondNameToken.charAt(0) === secondIdToken.charAt(0)) return true
    }

    // Rule 3: Jaccard similarity >= 0.4
    const nameSet = new Set(nameTokens)
    const idSet = new Set(idTokens)
    let inter = 0
    nameSet.forEach(t => { if (idSet.has(t)) inter++ })
    const union = nameSet.size + idSet.size - inter
    const jaccard = union > 0 ? inter / union : 0
    return jaccard >= 0.4
  }

  const sanitizePreserveInitials = (raw: string): string => {
    const trimmed = (raw || '').replace(/[\x00-\x1F\x7F-\x9F]/g, '').replace(/\s+/g, ' ').trim()
    if (!trimmed) return ''
    const tokens = trimmed.split(' ').map(tok => {
      const t = tok.trim()
      if (/^[A-Za-z]\.$/.test(t)) return t.toUpperCase() // preserve initial with dot
      // else remove non letters except hyphen/apostrophe
      return t.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z'\-]+/g, '')
    }).filter(Boolean)
    return tokens.join(' ').trim()
  }

  const checkCandidate = (raw: string | null | undefined, opts?: { preserveInitials?: boolean }): string | null => {
    if (!raw) return null
    const sanitized = opts?.preserveInitials ? sanitizePreserveInitials(raw) : sanitizeDisplayName(raw)
    if (!sanitized) return null
    if (isBlocked(sanitized)) return null
    if (!isNameSimilarToIdInternal(sanitized, linkedinId)) return null
    return sanitized
  }

  // Tier 1.1: Profile card name selector (high-priority)
  {
    const h3 = doc.querySelector('h3.profile-card-name.text-heading-large') || doc.querySelector('h3.profile-card-name')
    const candidate = checkCandidate(h3?.textContent || '', { preserveInitials: true })
    if (candidate) return candidate
  }
  // Tier 1: Profile page selectors
  const profileSelectors = [
    'h1.text-heading-xlarge',
    '.pv-text-details__left-panel h1',
    'h1[data-test-profile-name]'
  ]
  for (const sel of profileSelectors) {
    const el = doc.querySelector(sel)
    const candidate = checkCandidate(el?.textContent || '')
    if (candidate) return candidate
  }

  // Tier 2: Nav/feed selectors
  const feedSelectors = [
    '.global-nav__me-content .global-nav__me-content-name',
    '.profile-rail-card__actor-link',
    'a[data-view-name*="identity"] .t-14.t-black.t-bold',
  ]
  for (const sel of feedSelectors) {
    const el = doc.querySelector(sel)
    const candidate = checkCandidate(el?.textContent || '')
    if (candidate) return candidate
  }

  // Tier 2.5: Keyword-based JSON search (__NEXT_DATA__, other app JSON)
  const tryJsonText = (text: string): string | null => {
    try {
      const data = JSON.parse(text)
      const found = findNameInObject(data, linkedinId)
      if (found?.firstName || found?.lastName) {
        const merged = [found.firstName || '', found.lastName || ''].join(' ').trim()
        const candidate = checkCandidate(merged)
        if (candidate) return candidate
      }
    } catch {
      // ignore invalid JSON
    }
    return null
  }

  const nextData = doc.querySelector('#__NEXT_DATA__')
  if (nextData?.textContent) {
    const fromNext = tryJsonText(nextData.textContent)
    if (fromNext) return fromNext
  }

  const jsonScripts = Array.from(doc.querySelectorAll('script[type="application/json"]'))
  for (const s of jsonScripts) {
    const txt = s.textContent || ''
    if (/first.?name/i.test(txt) && /last.?name/i.test(txt)) {
      const fromScript = tryJsonText(txt)
      if (fromScript) return fromScript
    }
  }

  // Attributes/ARIA fallbacks
  const firstAttr = doc.querySelector('[data-firstname], [data-first-name], [aria-label*="first name" i]') as HTMLElement | null
  const lastAttr = doc.querySelector('[data-lastname], [data-last-name], [aria-label*="last name" i]') as HTMLElement | null
  const firstCandidate = firstAttr?.getAttribute('data-firstname') || firstAttr?.getAttribute('data-first-name') || firstAttr?.getAttribute('aria-label') || firstAttr?.textContent || ''
  const lastCandidate = lastAttr?.getAttribute('data-lastname') || lastAttr?.getAttribute('data-last-name') || lastAttr?.getAttribute('aria-label') || lastAttr?.textContent || ''
  if (firstCandidate && lastCandidate) {
    const merged = `${firstCandidate} ${lastCandidate}`
    const candidate = checkCandidate(merged)
    if (candidate) return candidate
  }

  // Tier 3: Meta/title
  const og = doc.querySelector('meta[property="og:title"]')?.getAttribute('content')
  if (og) {
    const cleaned = og.replace(/\s*\|\s*LinkedIn.*/i, '').trim()
    const candidate = checkCandidate(cleaned)
    if (candidate) return candidate
  }

  const title = (doc.title || '').replace(/\s*\|\s*LinkedIn.*/i, '').trim()
  if (title) {
    const candidate = checkCandidate(title)
    if (candidate && candidate.split(' ').length >= 2) return candidate
  }

  return null
}

export function isNameSimilarToId(name: string, linkedinId?: string): boolean {
  const normalize = (s: string): string => s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

  const tokenizeLetters = (s: string): string[] => normalize(s)
    .split(/[\s\-]+/)
    .filter(t => /[a-z]/.test(t))

  if (!linkedinId) return true
  const nameTokens = tokenizeLetters(name)
  if (nameTokens.length === 0) return false
  const idTokens = linkedinId.toLowerCase().split(/[-_]+/).filter(t => /[a-z]/.test(t) && !/^\d+$/.test(t))
  if (idTokens.length === 0) return true

  if (nameTokens[0] && idTokens[0] && nameTokens[0] === idTokens[0]) return true
  if (nameTokens.length > 1 && idTokens.length > 1) {
    if (nameTokens[1].charAt(0) === idTokens[1].charAt(0)) return true
  }
  const nameSet = new Set(nameTokens)
  const idSet = new Set(idTokens)
  let inter = 0
  nameSet.forEach(t => { if (idSet.has(t)) inter++ })
  const union = nameSet.size + idSet.size - inter
  const jaccard = union > 0 ? inter / union : 0
  return jaccard >= 0.4
}

// --- Jobs age parsing & categorization ---

export type JobAgeCategory = 'fresh' | 'slightly-stale' | 'stale' | 'unknown'

/**
 * Parse a LinkedIn job posted text into an approximate age in hours.
 * Examples handled:
 * - "Just posted", "Posted today" → 0h
 * - "Active 4 hours ago" → 4h
 * - "24 hours ago" → 24h
 * - "1 day ago" → 24h
 * - "2 days ago" → 48h
 * - "Posted on Sep 10, 2025" → difference from provided `now`
 */
export function parseJobAgeFromText(rawText: string | null | undefined, now: Date = new Date()): { ageHours: number, raw: string } | null {
  try {
    const raw = String(rawText || '').trim()
    if (!raw) return null
    const text = raw.toLowerCase()

    // Immediate fresh cases
    if (/^just posted$/.test(text) || /posted today/.test(text)) {
      return { ageHours: 0, raw }
    }

    // Yesterday
    if (/^yesterday$/.test(text)) {
      return { ageHours: 24, raw }
    }

    // Active X units ago
    {
      const m = text.match(/active\s+(\d+)\s*(minute|minutes|min|mins|hour|hours|hr|hrs|day|days|week|weeks|wk|wks|month|months|mo|mos|year|years|yr|yrs)\s+ago/)
      if (m) {
        const value = parseInt(m[1], 10)
        const unit = m[2]
        if (Number.isFinite(value)) {
          if (/^min/.test(unit) || /minute/.test(unit)) return { ageHours: Math.max(0, value / 60), raw }
          if (/^hr/.test(unit) || /hour/.test(unit)) return { ageHours: Math.max(0, value), raw }
          if (/day/.test(unit)) return { ageHours: Math.max(0, value * 24), raw }
          if (/wk|week/.test(unit)) return { ageHours: Math.max(0, value * 7 * 24), raw }
          if (/mo|month/.test(unit)) return { ageHours: Math.max(0, value * 30 * 24), raw }
          if (/yr|year/.test(unit)) return { ageHours: Math.max(0, value * 365 * 24), raw }
        }
      }
    }

    // X hours ago
    {
      const m = text.match(/(\d+)\s*(hour|hours|hr|hrs)\s+ago/)
      if (m) {
        const value = parseInt(m[1], 10)
        if (Number.isFinite(value)) return { ageHours: Math.max(0, value), raw }
      }
    }

    // X minutes ago
    {
      const m = text.match(/(\d+)\s*(minute|minutes|min|mins)\s+ago/)
      if (m) {
        const value = parseInt(m[1], 10)
        if (Number.isFinite(value)) return { ageHours: Math.max(0, value / 60), raw }
      }
    }

    // X days ago
    {
      const m = text.match(/(\d+)\s*(day|days)\s+ago/)
      if (m) {
        const value = parseInt(m[1], 10)
        if (Number.isFinite(value)) return { ageHours: Math.max(0, value * 24), raw }
      }
    }

    // X weeks ago (and abbreviations)
    {
      const m = text.match(/(\d+)\s*(week|weeks|wk|wks)\s+ago/)
      if (m) {
        const value = parseInt(m[1], 10)
        if (Number.isFinite(value)) return { ageHours: Math.max(0, value * 7 * 24), raw }
      }
    }

    // X months ago (and abbreviations)
    {
      const m = text.match(/(\d+)\s*(month|months|mo|mos)\s+ago/)
      if (m) {
        const value = parseInt(m[1], 10)
        if (Number.isFinite(value)) return { ageHours: Math.max(0, value * 30 * 24), raw }
      }
    }

    // X years ago (and abbreviations)
    {
      const m = text.match(/(\d+)\s*(year|years|yr|yrs)\s+ago/)
      if (m) {
        const value = parseInt(m[1], 10)
        if (Number.isFinite(value)) return { ageHours: Math.max(0, value * 365 * 24), raw }
      }
    }

    // Qualifiers like "over 1 month ago", "more than 30 days ago", "about 2 weeks ago"
    {
      const m = text.match(/(over|more than|about|approximately|almost)\s+(\d+)\s*(day|days|week|weeks|wk|wks|month|months|mo|mos|year|years|yr|yrs)\s+ago/)
      if (m) {
        const value = parseInt(m[2], 10)
        const unit = m[3]
        if (Number.isFinite(value)) {
          if (/day/.test(unit)) return { ageHours: Math.max(0, value * 24), raw }
          if (/wk|week/.test(unit)) return { ageHours: Math.max(0, value * 7 * 24), raw }
          if (/mo|month/.test(unit)) return { ageHours: Math.max(0, value * 30 * 24), raw }
          if (/yr|year/.test(unit)) return { ageHours: Math.max(0, value * 365 * 24), raw }
        }
      }
    }

    // 24 hours ago special-case
    if (/\b24\s*hours\s+ago\b/.test(text)) {
      return { ageHours: 24, raw }
    }

    // "Posted on <date>" absolute date formats (best-effort, en-US month names)
    {
      const m = text.match(/posted\s+on\s+(.+)/)
      if (m) {
        const dateStr = m[1].trim()
        const parsed = Date.parse(dateStr)
        if (!Number.isNaN(parsed)) {
          const diffMs = Math.max(0, now.getTime() - parsed)
          const ageHours = diffMs / (1000 * 60 * 60)
          return { ageHours, raw }
        }
      }
    }

    return null
  } catch {
    return null
  }
}

export function categorizeJobAge(ageHours?: number, rawText?: string | null): JobAgeCategory {
  if (ageHours == null || !Number.isFinite(ageHours)) return 'unknown'

  // Policy: treat exact "1 day ago" text as fresh regardless of local hours rounding
  const raw = (rawText || '').trim().toLowerCase()
  if (raw === '1 day ago') return 'fresh'

  // Normalize to nearest hour to avoid off-by-minutes edge cases from absolute datetimes
  const h = Math.round(ageHours)
  if (h <= 24) return 'fresh'
  if (h < 96) return 'slightly-stale'
  return 'stale'
}

// --- Company and jobs helpers for coaching ---

/** Try to read text like "51-200 employees" and map to range */
export function extractEmployeeRangeFromAbout(doc: Document): { range: 'small' | 'medium' | 'large' | 'unknown', text?: string } {
  try {
    // Diagnostic logging for size extraction
    try { logger.groupCollapsed('🏢 Company Size Extraction'); } catch {}
    const log = (...args: any[]) => { try { logger.log(...args) } catch {} }
    const end = () => { try { logger.groupEnd() } catch {} }

    // Helper: parse an employees-anchored string and return an upper-bound number
    const parseEmployeesUpperBound = (s: string): number | null => {
      try {
        const text = (s || '').replace(/\u00A0/g, ' ').trim()
        // 1) Range formats: "51-200 employees", "51 – 200 employees", "51 to 200 employees"
        const mRange = text.match(/(\d{1,3}(?:,\d{3})?)\s*(?:–|-|to)\s*(\d{1,3}(?:,\d{3})?)\s*employees\b/i)
        if (mRange) {
          const upper = parseInt(mRange[2].replace(/,/g, ''), 10)
          if (Number.isFinite(upper)) return upper
        }
        // 2) Single with optional plus: "10,001+ employees", "200 employees"
        const mSingle = text.match(/(\d{1,3}(?:,\d{3})?)\s*\+?\s*employees\b/i)
        if (mSingle) {
          const val = parseInt(mSingle[1].replace(/,/g, ''), 10)
          if (Number.isFinite(val)) return val
        }
      } catch {}
      return null
    }

    const classify = (upperBound: number | null, source: string, raw?: string) => {
      if (upperBound == null) return null
      log(`Anchored match from ${source}:`, upperBound, 'raw:', raw?.slice(0, 160))
      if (upperBound >= 501) { log('Classified as LARGE (>=501)'); end(); return { range: 'large' as const, text: raw } }
      if (upperBound >= 51) { log('Classified as MEDIUM (51-500)'); end(); return { range: 'medium' as const, text: raw } }
      if (upperBound >= 0) { log('Classified as SMALL (0-50)'); end(); return { range: 'small' as const, text: raw } }
      return null
    }
    // Priority 0: Inline jobs block spans
    try {
      const spans = Array.from(doc.querySelectorAll('.jobs-company__inline-information')) as HTMLElement[]
      log('Inline spans found:', spans.length)
      for (const sp of spans) {
        const t = (sp.textContent || '').replace(/\s+/g, ' ').trim()
        if (/employees/i.test(t)) {
          const upper = parseEmployeesUpperBound(t)
          const res = classify(upper, 'inline span', t)
          if (res) return res
        }
      }
    } catch {}

    const aboutSelectors = [
      '[data-testid="about-us-module"]',
      '[data-view-name*="about-company"]',
      'section'
    ]
    let text = ''
    log('Selectors to try:', aboutSelectors)
    for (const sel of aboutSelectors) {
      const el = doc.querySelector(sel) as HTMLElement | null
      const raw = (el?.textContent || '').replace(/\s+/g, ' ').trim()
      const hasEmployees = /employees/i.test(raw)
      log('Selector', sel, 'found?', !!el, 'has "employees"?', hasEmployees, el ? `(len=${raw.length})` : '')
      if (el && hasEmployees) {
        // Try anchored parse directly
        const upper = parseEmployeesUpperBound(raw)
        const res = classify(upper, `about selector ${sel}`, raw)
        if (res) return res
        // Keep raw text for later heuristics if anchored parse failed
        text = raw
        log('Matched selector (anchored parse failed):', sel)
        break
      }
    }
    // Body fallback: find an employees-anchored snippet anywhere (range or single)
    {
      const body = (doc.body?.innerText || '').replace(/\s+/g, ' ')
      const mRange = body.match(/\b(\d{1,3}(?:,\d{3})?|\d{1,3})\s*(?:–|-|to)\s*(\d{1,3}(?:,\d{3})?)\s*employees\b/i)
      const mSingle = body.match(/\b(\d{1,3}(?:,\d{3})?)\s*\+?\s*employees\b/i)
      log('Body fallback range match?', !!mRange, 'single match?', !!mSingle)
      if (mRange) {
        const upper = parseInt(mRange[2].replace(/,/g, ''), 10)
        const res = classify(upper, 'body range', mRange[0])
        if (res) return res
      }
      if (mSingle) {
        const val = parseInt(mSingle[1].replace(/,/g, ''), 10)
        const res = classify(val, 'body single', mSingle[0])
        if (res) return res
      }
    }
    // If we still have a leftover text (from about selector) but could not anchor, log and fall through to unknown
    if (text) log('Had about text but no anchored employees number. Avoiding naive max to prevent followers misclassification.')
    log('No usable text found → UNKNOWN size')
    end()
    return { range: 'unknown' }
  } catch {
    try { logger.warn('Company Size Extraction: error during parsing') } catch {}
    try { logger.groupEnd() } catch {}
    return { range: 'unknown' }
  }
}

/** Extract company slug from href like /company/command-zero/life/ */
export function extractCompanySlugFromHref(href: string | null | undefined): string | null {
  try {
    if (!href) return null
    const m = href.match(/\/company\/([^\/?#]+)/)
    return m ? m[1] : null
  } catch {
    return null
  }
}

/** Try to read company website domain on company pages */
export function extractCompanyWebsiteFromCompanyPage(doc: Document): string | null {
  try {
    // Visible link (Visit website)
    const a = doc.querySelector('a[href^="http" i][href*="://"]') as HTMLAnchorElement | null
    const candidates: string[] = []
    if (a?.href) candidates.push(a.href)

    // JSON fallback
    const codes = Array.from(doc.querySelectorAll('code[id^="bpr-guid-"]')) as HTMLElement[]
    for (const code of codes) {
      const raw = code.textContent || ''
      if (/websiteUrl/.test(raw)) {
        try {
          const json = JSON.parse(raw)
          const stack: any[] = [json]
          while (stack.length) {
            const node = stack.pop()
            if (node && typeof node === 'object') {
              for (const k of Object.keys(node)) {
                const v = (node as any)[k]
                if (k === 'websiteUrl' && typeof v === 'string') {
                  candidates.push(v)
                } else if (v && typeof v === 'object') {
                  stack.push(v)
                }
              }
            }
          }
        } catch {}
      }
    }

    for (const url of candidates) {
      try {
        const u = new URL(url)
        const host = u.hostname.replace(/^www\./, '')
        if (host && /\./.test(host)) return host
      } catch {}
    }
    return null
  } catch {
    return null
  }
}

/** Rich company website info extraction from any LinkedIn page JSON/DOM */
export type CompanyWebsiteInfo = {
  websiteUrl?: string
  domain?: string
  universalName?: string
  companyUrn?: string
}

/**
 * Extract company website info (url + normalized domain) and identifiers (universalName, companyUrn)
 * from the current document. Works on Company pages and also Jobs/People pages by scanning JSON blobs.
 */
export function extractCompanyWebsiteInfo(doc: Document): CompanyWebsiteInfo {
  const info: CompanyWebsiteInfo = {}
  try {
    const setUrlIfValid = (url: string | undefined | null) => {
      if (!url || info.websiteUrl) return
      try {
        const u = new URL(url)
        info.websiteUrl = url
        info.domain = (u.hostname || '').replace(/^www\./, '')
      } catch {
        // ignore invalid urls
      }
    }

    // 1) Scan LinkedIn inline JSON nodes for Company objects
    const jsonNodes = Array.from(doc.querySelectorAll('code[id^="bpr-guid-"], script[type="application/json"]')) as HTMLElement[]
    for (const node of jsonNodes) {
      const raw = node.textContent || ''
      // Quick prefilter to avoid parsing huge unrelated blobs
      if (!/websiteUrl|universalName|com\.linkedin\.voyager\.dash\.organization\.Company/.test(raw)) continue
      try {
        const data = JSON.parse(raw)
        const queue: any[] = [data]
        let safety = 0
        while (queue.length && safety < 8000) {
          safety++
          const cur = queue.shift()
          if (!cur || typeof cur !== 'object') continue
          const keys = Object.keys(cur)
          if (typeof (cur as any).websiteUrl === 'string') setUrlIfValid((cur as any).websiteUrl)
          if (!info.universalName && typeof (cur as any).universalName === 'string') info.universalName = String((cur as any).universalName)
          if (!info.companyUrn && typeof (cur as any).entityUrn === 'string' && String((cur as any).entityUrn).includes('fsd_company')) {
            info.companyUrn = String((cur as any).entityUrn)
          }
          // BFS into children
          for (const k of keys) {
            const v = (cur as any)[k]
            if (v && typeof v === 'object') queue.push(v)
          }
        }
      } catch {
        // ignore parse errors
      }
      // Early exit if we already have all important bits
      if (info.websiteUrl && (info.universalName || info.companyUrn)) break
    }

    // 2) Fallback: visible CTA/anchor that points off LinkedIn (e.g., "Visit website")
    if (!info.websiteUrl) {
      try {
        const anchors = Array.from(doc.querySelectorAll('a[href^="http" i]')) as HTMLAnchorElement[]
        for (const a of anchors) {
          const href = a.getAttribute('href') || ''
          // Skip LinkedIn internal links
          if (/linkedin\.com\//i.test(href)) continue
          // Prefer anchors with semantic hints
          const text = (a.textContent || '').toLowerCase()
          if (/visit website|website|company site|learn more/.test(text) || /https?:\/\//.test(href)) {
            setUrlIfValid(href)
            if (info.websiteUrl) break
          }
        }
      } catch {}
    }

    // 3) If we only got a domain from elsewhere, synthesize url
    if (!info.websiteUrl && info.domain) {
      info.websiteUrl = `https://${info.domain}`
    }

    return info
  } catch {
    return info
  }
}

/** Find emails in visible document */
export function findEmailsInDocument(doc: Document): string[] {
  try {
    const text = doc.body?.innerText || ''
    const matches = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []
    const mailtos = Array.from(doc.querySelectorAll('a[href^="mailto:"]')).map(a => (a.getAttribute('href') || '').replace(/^mailto:/i, ''))
    const all = Array.from(new Set([...matches, ...mailtos]))
    return all
  } catch {
    return []
  }
}

/** Best-effort search inside contact info sections */
export function findEmailsInContactInfo(doc: Document): string[] {
  try {
    const containers = doc.querySelectorAll('[data-view-name*="contact" i], .pv-contact-info, a[href^="mailto:"]')
    let collected: string[] = []
    containers.forEach(el => {
      const txt = (el.textContent || '')
      const m = txt.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)
      if (m) collected = collected.concat(m)
      const mailtos = Array.from(el.querySelectorAll('a[href^="mailto:"]')).map(a => (a.getAttribute('href') || '').replace(/^mailto:/i, ''))
      collected = collected.concat(mailtos)
    })
    return Array.from(new Set(collected))
  } catch {
    return []
  }
}

// --- Job metadata extraction (title/company) ---
function metaFromDocumentTitle(doc: Document): { jobTitle?: string; companyName?: string } {
  const raw = (doc.title || '').replace(/\s*\|\s*LinkedIn\s*$/i, '').trim()
  if (!raw) return {}
  const parts = raw.split(/\s*\|\s*/).map((part) => part.trim()).filter(Boolean)
  if (parts.length >= 2) {
    return { jobTitle: parts[0], companyName: parts[1] }
  }
  if (parts[0] && /\b(job|engineer|manager|lead|director|designer|developer|analyst)\b/i.test(parts[0])) {
    return { jobTitle: parts[0] }
  }
  return {}
}

export function extractJobMeta(doc: Document): { jobTitle?: string; companyName?: string } {
  const text = (el: Element | null | undefined): string => (el?.textContent || '').replace(/\s+/g, ' ').trim()
  
  // LinkedIn sometimes renders title twice (once in anchor, once as text node in parent)
  // This helper deduplicates "Title Title" → "Title"
  const dedupeTitle = (raw: string): string => {
    const trimmed = raw.trim()
    if (!trimmed) return trimmed
    // Check if the string is exactly "X X" where both halves are identical
    const mid = Math.floor(trimmed.length / 2)
    const firstHalf = trimmed.slice(0, mid).trim()
    const secondHalf = trimmed.slice(mid).trim()
    if (firstHalf && firstHalf === secondHalf) {
      return firstHalf
    }
    return trimmed
  }
  
  const result: { jobTitle?: string; companyName?: string } = {}
  try {
    // 1) Detail view (primary when open)
    const detailRoot = doc.querySelector([
      '[data-testid="job-details-jobs-unified-top-card__primary-description"]',
      '[class*="job-details-jobs-unified-top-card__primary-description"]',
      '.jobs-unified-top-card',
      '.job-details-jobs-unified-top-card__container--two-pane',
      '.scaffold-layout__detail',
      '.jobs-search__job-details',
      '.jobs-details',
    ].join(', ')) as HTMLElement | null
    if (detailRoot) {
      const titleEl = detailRoot.querySelector('h1, h2, [data-test-job-title], [data-job-title], [class*="job-title"]') as HTMLElement | null
      const companyLink = detailRoot.querySelector('a[data-view-name="job-details-about-company-name-link"], a[href*="/company/"]') as HTMLElement | null
        || doc.querySelector('a[data-view-name="job-details-about-company-name-link"]') as HTMLElement | null
      const rawT = text(titleEl)
      const t = dedupeTitle(rawT)
      const c = text(companyLink)
      if (t) result.jobTitle = t
      if (c) result.companyName = c
    }

    // 2) Left rail selected item (search results)
    if (!result.jobTitle || !result.companyName) {
      const selected = doc.querySelector('[data-selected="true"], li[aria-current="true"], .jobs-search-results__list-item--active, .jobs-search-results__list-item--selected') as HTMLElement | null
      if (selected) {
        const titleA = selected.querySelector('a.job-card-container__link, a[href*="/jobs/view/"]') as HTMLElement | null
        const comp = selected.querySelector('.job-card-container__company-name, .artdeco-entity-lockup__subtitle, a[href*="/company/"]') as HTMLElement | null
        const rawT = text(titleA)
        const t = dedupeTitle(rawT) // Fix LinkedIn's duplicate title rendering
        const c = text(comp)
        if (t && !result.jobTitle) result.jobTitle = t
        if (c && !result.companyName) result.companyName = c
      }
    }

    // 3) Fallbacks: page title / meta if they look like a job title
    if (!result.jobTitle) {
      const og = doc.querySelector('meta[property="og:title"]')?.getAttribute('content') || ''
      const cleaned = og.replace(/\s*\|\s*LinkedIn.*/i, '').trim()
      if (cleaned && /\b(job|engineer|manager|lead|director|designer|developer|analyst)\b/i.test(cleaned)) {
        result.jobTitle = dedupeTitle(cleaned)
      }
    }
    if (!result.jobTitle || !result.companyName) {
      const fromTitle = metaFromDocumentTitle(doc)
      if (fromTitle.jobTitle && !result.jobTitle) result.jobTitle = dedupeTitle(fromTitle.jobTitle)
      if (fromTitle.companyName && !result.companyName) result.companyName = fromTitle.companyName
    }
  } catch {}
  return result
}

export function isJobMetaValid(meta: { jobTitle?: string; companyName?: string }): boolean {
  // Valid if we have either a meaningful job title OR company name
  const hasTitle = meta.jobTitle && meta.jobTitle.trim() !== '' && meta.jobTitle.trim() !== 'Job details'
  const hasCompany = meta.companyName && meta.companyName.trim() !== ''
  return !!(hasTitle || hasCompany)
}

// --- Job ID resolution and ID-based extraction ---

function jobIdFromSelectedCard(doc: Document): string | undefined {
  try {
    const selected = doc.querySelector([
      '[data-selected="true"]',
      'li[aria-current="true"]',
      '.jobs-search-results__list-item--active',
      '.jobs-search-results__list-item--selected',
    ].join(', ')) as HTMLElement | null
    if (!selected) return undefined
    const attrId = selected.getAttribute('data-occludable-job-id')
      || selected.getAttribute('data-job-id')
      || selected.querySelector('[data-occludable-job-id], [data-job-id]')?.getAttribute('data-occludable-job-id')
      || selected.querySelector('[data-job-id]')?.getAttribute('data-job-id')
    if (attrId && /^\d+$/.test(attrId)) return attrId
    const href = (selected.querySelector('a[href*="/jobs/view/"]') as HTMLAnchorElement | null)?.getAttribute('href') || ''
    const match = href.match(/\/jobs\/view\/(\d+)/)
    if (match && match[1]) return match[1]
  } catch {}
  return undefined
}

/** Extract currentJobId from URL (search results or job view) */
export function getCurrentJobIdFromUrl(doc: Document = document): { id?: string; source?: 'query' | 'path' } {
  try {
    // Prefer window.location in SPA/test environments; fallback to document.location
    const href = (typeof window !== 'undefined' && window.location?.href) || doc.location?.href || ''
    const url = new URL(href)
    logger.group('🔍 Job ID URL Parsing')
    logger.log('Current URL:', url.href)
    logger.log('Pathname:', url.pathname)
    logger.log('Search params:', url.search)
    
    // 1) Search results: ?currentJobId=123 or ?jobId=123
    const queryId = url.searchParams.get('currentJobId') || url.searchParams.get('jobId')
    if (queryId && /^\d+$/.test(queryId)) {
      logger.log('✅ Found job ID in query params:', queryId)
      logger.groupEnd()
      return { id: queryId, source: 'query' }
    }
    
    // 2) Job view: /jobs/view/123/...
    const pathMatch = url.pathname.match(/\/jobs\/view\/(\d+)/)
    if (pathMatch?.[1]) {
      logger.log('✅ Found job ID in path:', pathMatch[1])
      logger.groupEnd()
      return { id: pathMatch[1], source: 'path' }
    }

    const fromCard = jobIdFromSelectedCard(doc)
    if (fromCard) {
      logger.log('✅ Found job ID on selected card:', fromCard)
      logger.groupEnd()
      return { id: fromCard, source: 'query' }
    }
    
    logger.log('❌ No job ID found in URL')
    logger.groupEnd()
    return {}
  } catch (error) {
    logger.log('❌ URL parsing error:', error)
    logger.groupEnd()
    return {}
  }
}

/**
 * Determine if a job is selected on a Jobs page.
 * - If the URL contains a job ID (query or path), treat that as authoritative selection.
 * - Otherwise, fall back to detecting a left-rail selection marker.
 */
export function hasSelectedJob(doc: Document = document): { selected: boolean; jobId?: string } {
  try {
    const { id } = getCurrentJobIdFromUrl(doc)
    if (id) return { selected: true, jobId: id }
    const leftRailSelected = !!doc.querySelector('[data-selected="true"], li[aria-current="true"], .jobs-search-results__list-item--active, .jobs-search-results__list-item--selected')
    return { selected: leftRailSelected }
  } catch {
    return { selected: false }
  }
}

/** Extract job meta by specific job ID using priority order */
export function extractJobMetaById(doc: Document, jobId: string): { jobTitle?: string; companyName?: string } {
  const text = (el: Element | null | undefined): string => (el?.textContent || '').replace(/\s+/g, ' ').trim()
  
  // LinkedIn sometimes renders title twice (once in anchor, once as text node in parent)
  // This helper deduplicates "Title Title" → "Title"
  const dedupeTitle = (raw: string): string => {
    const trimmed = raw.trim()
    if (!trimmed) return trimmed
    // Check if the string is exactly "X X" where both halves are identical
    const mid = Math.floor(trimmed.length / 2)
    const firstHalf = trimmed.slice(0, mid).trim()
    const secondHalf = trimmed.slice(mid).trim()
    if (firstHalf && firstHalf === secondHalf) {
      return firstHalf
    }
    return trimmed
  }
  
  const result: { jobTitle?: string; companyName?: string } = {}
  
  logger.group(`🎯 Job Meta Extraction by ID: ${jobId}`)
  
  // Debug DOM state first
  debugDOMState(doc, jobId)
  
  try {
    // 1) Left-rail selected card (highest priority for search results)
    logger.log('🔍 Method 1: Left-rail card extraction')
    const leftRailSelectors = [
      `[data-job-id="${jobId}"]`,
      `[data-occludable-job-id="${jobId}"]`
    ]
    
    // Also check for cards containing links with the job ID (fallback for :has() compatibility)
    const linksWithJobId = Array.from(doc.querySelectorAll(`a[href*="/jobs/view/${jobId}"]`))
    logger.log(`Found ${linksWithJobId.length} links with job ID ${jobId}`)
    
    for (const link of linksWithJobId) {
      const card = link.closest('[data-job-id], [data-occludable-job-id], li, div')
      if (card) {
        const index = Array.from(card.parentElement?.children || []).indexOf(card) + 1
        if (card.matches('li')) leftRailSelectors.push(`li:nth-of-type(${index})`)
      }
    }
    
    logger.log('Left-rail selectors to try:', leftRailSelectors)
    
    for (const sel of leftRailSelectors) {
      try {
        const card = doc.querySelector(sel) as HTMLElement | null
        logger.log(`Selector "${sel}":`, card ? '✅ found' : '❌ not found')
        
        if (card) {
          const leftRailTitleSelectors = [
            'a.job-card-container__link',
            '.job-card-job-posting-card__title',
            '.job-card-list__title',
            '.base-search-card__title',
            'a[href*="/jobs/view/"]'
          ]
          let titleLink: HTMLElement | null = null
          for (const ts of leftRailTitleSelectors) {
            const cand = card.querySelector(ts) as HTMLElement | null
            if (cand && (cand.textContent || '').trim()) { titleLink = cand; logger.log('Left-rail matched title selector:', ts); break }
          }
          // As a fallback, use the first discovered linkWithJobId text
          if (!titleLink && linksWithJobId[0]) titleLink = linksWithJobId[0] as unknown as HTMLElement

          const companyEl = card.querySelector('.job-card-container__company-name, .artdeco-entity-lockup__subtitle, a[href*="/company/"]') as HTMLElement | null
          
          logger.log('Title element:', titleLink)
          logger.log('Company element:', companyEl)
          
          const rawT = text(titleLink)
          const t = dedupeTitle(rawT) // Fix LinkedIn's duplicate title rendering
          const c = text(companyEl)
          
          logger.log('Extracted title (raw):', rawT)
          logger.log('Extracted title (deduped):', t)
          logger.log('Extracted company:', c)
          
          if (t && !result.jobTitle) result.jobTitle = t
          if (c && !result.companyName) result.companyName = c
          if (result.jobTitle && result.companyName) {
            logger.log('✅ Left-rail extraction complete (both fields)')
            // Do not return yet; allow detail to confirm/overwrite with more canonical title if present
          }
        }
      } catch (error) {
        logger.log(`Error with selector "${sel}":`, error)
      }
    }
    
    if (!result.jobTitle || !result.companyName) {
      logger.log('Left-rail yielded partial or no data, proceeding to detail pane...')
    } else {
      logger.log('Left-rail yielded both fields, will still check detail for better title/company if available...')
    }
    
    // 2) Right-pane/detail extraction (support multiple containers/selectors)
    console.log('🔍 Method 2: Detail pane extraction')
    // Possible roots present in provided HTML and variants seen across LI
    const detailRootCandidates = [
      '[data-testid="job-details-jobs-unified-top-card__primary-description"]',
      '[class*="job-details-jobs-unified-top-card__primary-description"]',
      '.jobs-unified-top-card',
      '.job-details-jobs-unified-top-card__container--two-pane',
      '.job-details-jobs-unified-top-card__title-container',
      '.job-view-layout.jobs-details',
      '.scaffold-layout__detail',
      '.jobs-search__job-details'
    ]
    let detailRoot: HTMLElement | null = null
    for (const sel of detailRootCandidates) {
      const el = doc.querySelector(sel) as HTMLElement | null
      console.log(`Detail root candidate ${sel}:`, el ? '✅' : '❌')
      if (el) { detailRoot = el; break }
    }
    console.log('Detail root element:', detailRoot)
    
    // If we still didn't find a root, but the Easy Apply button carries the job id, try to scope from there
    if (!detailRoot) {
      const applyBtn = doc.querySelector(`[data-job-id="${jobId}"]`) as HTMLElement | null
      if (applyBtn) {
        console.log('Found apply button with matching job ID, attempting to locate detail container via ancestors')
        detailRoot = (applyBtn.closest('.job-details-jobs-unified-top-card__container--two-pane')
          || applyBtn.closest('.jobs-unified-top-card')
          || applyBtn.closest('.job-view-layout.jobs-details')) as HTMLElement | null
      }
    }
    
    if (detailRoot) {
      // Verify this detail corresponds to our job ID when possible via link presence
      const detailJobLink = doc.querySelector(`a[href*="/jobs/view/${jobId}"]`) as HTMLElement | null
      const isCorrectDetail = !detailJobLink || detailRoot.contains(detailJobLink) || !!detailRoot.closest('.jobs-unified-top-card')
      console.log('Detail job link for verification:', detailJobLink)
      console.log('Is correct detail?', isCorrectDetail)
      
      if (isCorrectDetail) {
        // Try multiple title selectors, most specific first
        const titleSelectors = [
          '.job-details-jobs-unified-top-card__job-title h1 a',
          '.job-details-jobs-unified-top-card__job-title h1',
          '.job-details-jobs-unified-top-card__sticky-header h2',
          'h1',
          'h2',
          '[data-test-job-title]',
          '[data-job-title]'
        ]
        let titleEl: HTMLElement | null = null
        for (const ts of titleSelectors) {
          const cand = detailRoot.querySelector(ts) as HTMLElement | null
          if (cand && (cand.textContent || '').trim()) { titleEl = cand; console.log('Matched title selector:', ts); break }
        }
        
        // Company selectors
        const companySelectors = [
          '.job-details-jobs-unified-top-card__company-name a',
          'a[data-view-name="job-details-about-company-name-link"]',
          '.artdeco-entity-lockup__title a',
          'a[href*="/company/"]',
        ]
        let companyEl: HTMLElement | null = null
        for (const cs of companySelectors) {
          const cand = (detailRoot.querySelector(cs) || doc.querySelector(cs)) as HTMLElement | null
          if (cand && (cand.textContent || '').trim()) { companyEl = cand; console.log('Matched company selector:', cs); break }
        }
        
        console.log('Detail title element:', titleEl)
        console.log('Detail company element:', companyEl)
        
        const rawT = text(titleEl)
        const t = dedupeTitle(rawT) // Fix LinkedIn's duplicate title rendering
        const c = text(companyEl)
        console.log('Detail extracted title (raw):', rawT)
        console.log('Detail extracted title (deduped):', t)
        console.log('Detail extracted company:', c)
        if (t && !result.jobTitle) result.jobTitle = t
        if (c && !result.companyName) result.companyName = c
      }
    } else {
      console.log('❌ No detail root found')
    }
    
    // 3) JSON fallback (scan for jobPostingUrn or any urn/value containing the job ID)
    if (!result.jobTitle && !result.companyName) {
      console.log('🔍 Method 3: JSON fallback extraction')
      const jsonNodes = Array.from(doc.querySelectorAll('code[id^="bpr-guid-"], script[type="application/json"]')).slice(0, 20) // Slightly higher cap for jobs page
      console.log(`Found ${jsonNodes.length} JSON nodes to scan`)
      
      for (let i = 0; i < jsonNodes.length; i++) {
        const node = jsonNodes[i]
        const rawText = node.textContent || ''
        const containsJobId = rawText.includes(jobId)
        console.log(`JSON node ${i + 1}: contains job ID? ${containsJobId}`)
        if (!containsJobId) continue
        try {
          const data = JSON.parse(rawText)
          console.log(`JSON node ${i + 1}: parsed successfully, searching...`)
          const found = findJobInJson(data, jobId)
          console.log(`JSON node ${i + 1}: found data:`, found)
          if (found.jobTitle) result.jobTitle = found.jobTitle
          if (found.companyName) result.companyName = found.companyName
          if (found.jobTitle || found.companyName) { console.log('✅ JSON extraction successful:', found); break }
        } catch (error) {
          console.log(`JSON node ${i + 1}: parse error:`, error)
        }
      }
      if (!result.jobTitle && !result.companyName) console.log('❌ JSON extraction failed')
    } else {
      console.log('Skipping JSON fallback - already have data from DOM')
    }
  } catch (error) {
    console.log('❌ Overall extraction error:', error)
  }
  
  if (!result.jobTitle || !result.companyName) {
    const fromTitle = metaFromDocumentTitle(doc)
    if (fromTitle.jobTitle && !result.jobTitle) result.jobTitle = fromTitle.jobTitle
    if (fromTitle.companyName && !result.companyName) result.companyName = fromTitle.companyName
  }

  console.log('🎯 Final extraction result:', result)
  console.groupEnd()
  return result
}

/** BFS search for job data in JSON by ID */
function findJobInJson(obj: any, jobId: string): { jobTitle?: string; companyName?: string } {
  try {
    const queue: any[] = [obj]
    let depth = 0
    const maxDepth = 10

    const readText = (v: any): string | undefined => {
      if (!v) return undefined
      if (typeof v === 'string') return v.trim()
      if (typeof v === 'object') {
        if (typeof v.text === 'string') return v.text.trim()
      }
      return undefined
    }

    const extractFromNode = (node: any): { jobTitle?: string; companyName?: string } => {
      const titleCandidates = [
        readText(node.jobPostingTitle),
        readText(node.title),
        readText(node.jobTitle),
        readText(node?.jobPosting?.title),
        readText(node?.jobPostingCard?.title),
      ].filter(Boolean) as string[]
      const companyCandidates = [
        readText(node.companyName),
        readText(node?.company?.name),
        readText(node?.primaryDescription?.text),
      ].filter(Boolean) as string[]
      const jobTitle = titleCandidates[0]
      const companyName = companyCandidates[0]
      return { jobTitle, companyName }
    }

    while (queue.length > 0 && depth < maxDepth) {
      const batchSize = queue.length
      for (let i = 0; i < batchSize; i++) {
        const node = queue.shift()
        if (!node || typeof node !== 'object') continue

        // If any string field value references this job id, treat as a hit
        let matched = false
        for (const [, v] of Object.entries(node)) {
          if (typeof v === 'string') {
            if (v.endsWith(`:${jobId}`) || v.includes(`/view/${jobId}`) || v.includes(jobId)) { matched = true; break }
          }
        }
        if (!matched && typeof node.jobPostingUrn === 'string' && node.jobPostingUrn.endsWith(`:${jobId}`)) {
          matched = true
        }

        if (matched) {
          const extracted = extractFromNode(node)
          if (extracted.jobTitle || extracted.companyName) return extracted
        }

        // Queue nested objects
        for (const val of Object.values(node)) {
          if (val && typeof val === 'object') queue.push(val)
        }
      }
      depth++
    }
  } catch {}
  return {}
}

/** Debug helper to dump current DOM state for job extraction */
function debugDOMState(doc: Document, jobId?: string) {
  console.group('🔍 DOM State Debug')
  
  // All elements with job ID attributes
  const jobIdElements = Array.from(doc.querySelectorAll('[data-job-id], [data-occludable-job-id]'))
  console.log(`Found ${jobIdElements.length} elements with job ID attributes:`)
  jobIdElements.forEach((el, i) => {
    const jobIdAttr = el.getAttribute('data-job-id') || el.getAttribute('data-occludable-job-id')
    console.log(`  ${i + 1}. ${el.tagName} with job ID: ${jobIdAttr}`, el)
  })
  
  // All job view links
  const jobLinks = Array.from(doc.querySelectorAll('a[href*="/jobs/view/"]'))
  console.log(`Found ${jobLinks.length} job view links:`)
  jobLinks.forEach((link, i) => {
    const href = (link as HTMLElement).getAttribute('href')
    const text = (link as HTMLElement).textContent?.trim()
    console.log(`  ${i + 1}. "${text}" -> ${href}`)
  })
  
  // Detail pane elements
  const detailSelectors = [
    '[data-testid="job-details-jobs-unified-top-card__primary-description"]',
    '[class*="job-details-jobs-unified-top-card__primary-description"]',
    '.jobs-unified-top-card'
  ]
  detailSelectors.forEach(sel => {
    const el = doc.querySelector(sel)
    console.log(`Detail selector "${sel}":`, el ? '✅ found' : '❌ not found')
  })
  
  // Title elements in detail pane
  const titleSelectors = ['h1', 'h2', '[data-test-job-title]', '[data-job-title]']
  titleSelectors.forEach(sel => {
    const el = doc.querySelector(sel)
    if (el) {
      console.log(`Title selector "${sel}": "${(el as HTMLElement).textContent?.trim()}"`)
    }
  })
  
  // Company link
  const companyLink = doc.querySelector('a[data-view-name="job-details-about-company-name-link"]')
  console.log('Company link:', companyLink ? `"${(companyLink as HTMLElement).textContent?.trim()}"` : 'not found')
  
  // JSON nodes
  const jsonNodes = Array.from(doc.querySelectorAll('code[id^="bpr-guid-"], script[type="application/json"]'))
  console.log(`Found ${jsonNodes.length} JSON nodes`)
  
  if (jobId) {
    console.log(`Specific search for job ID: ${jobId}`)
    const specificJobElements = Array.from(doc.querySelectorAll(`[data-job-id="${jobId}"], [data-occludable-job-id="${jobId}"]`))
    console.log(`Elements with job ID ${jobId}:`, specificJobElements)
    
    const specificJobLinks = Array.from(doc.querySelectorAll(`a[href*="/jobs/view/${jobId}"]`))
    console.log(`Links to job ${jobId}:`, specificJobLinks)
  }
  
  console.groupEnd()
}

const JD_HEADING_SELECTOR = 'h1, h2, h3, h4, strong'

function normalizeWhitespace(text: string): string {
  return text.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim()
}

function elementTextWithBreaks(el: HTMLElement): string {
  const clone = el.cloneNode(true) as HTMLElement
  const walker = document.createTreeWalker(clone, NodeFilter.SHOW_ELEMENT)
  const brs: HTMLElement[] = []
  while (walker.nextNode()) {
    const node = walker.currentNode as HTMLElement
    if (node.tagName === 'SCRIPT' || node.tagName === 'STYLE' || node.tagName === 'BUTTON') {
      node.remove()
    }
    if (node.tagName === 'BR') {
      brs.push(node)
    }
    if (node.tagName === 'LI') {
      node.classList.add('__aicorgi-li')
    }
  }
  brs.forEach(br => br.replaceWith('\n'))
  const text = clone.textContent || ''
  return text.replace(/\n{3,}/g, '\n\n')
}

function splitSections(root: HTMLElement): JobDescriptionSection[] {
  const sections: JobDescriptionSection[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT)
  let currentSection: JobDescriptionSection | null = null
  while (walker.nextNode()) {
    const node = walker.currentNode as HTMLElement
    if (JD_HEADING_SELECTOR.split(',').some(sel => node.matches(sel.trim()))) {
      const headingText = normalizeWhitespace(node.textContent || '')
      if (headingText) {
        if (currentSection) sections.push(currentSection)
        currentSection = {
          heading: headingText,
          text: '',
          html: ''
        }
      }
      continue
    }
    if (!currentSection) continue
    const fragment = node.outerHTML ?? ''
    currentSection.html = `${currentSection.html || ''}${fragment}`
    const textContent = normalizeWhitespace(node.textContent || '')
    if (textContent) {
      currentSection.text = `${currentSection.text || ''} ${textContent}`.trim()
    }
  }
  if (currentSection) sections.push(currentSection)
  return sections
}

export function extractLinkedInJobDescription(doc: Document = document): JobDescriptionExtract | null {
  try {
    const container = doc.querySelector('article.jobs-description__container, div.jobs-description__content, div.jobs-box__html-content, #job-details') as HTMLElement | null
    if (!container) {
      logger.info('aicorgi:jd:extraction:missing')
      return null
    }
    const detail = container.closest('.jobs-description__container') ?? container
    const root = detail.cloneNode(true) as HTMLElement
    const scripts = root.querySelectorAll('script, style, button, .feed-shared-control-menu')
    scripts.forEach(s => s.remove())
    const showMore = !!root.querySelector('[data-tracking-control-name="public_jobs_show-more-html"]')
    const cleanedText = elementTextWithBreaks(root)
    const normalized = cleanedText.split('\n').map(line => normalizeWhitespace(line)).filter(Boolean).join('\n')
    const sections = splitSections(root)
    const payload: JobDescriptionExtract = {
      text: normalized,
      html: root.innerHTML,
      sections: sections.length ? sections : undefined,
      truncated: showMore || normalized.length < 200,
      updatedAt: Date.now()
    }
    logger.info('aicorgi:jd:extraction:ok', { length: normalized.length, truncated: payload.truncated })
    return payload
  } catch (error) {
    logger.warn('aicorgi:jd:extraction:error', error)
    return null
  }
}

