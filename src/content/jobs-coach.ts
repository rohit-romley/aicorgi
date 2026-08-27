import { dogSay, isBubbleVisible, setBubbleActionDisabled } from '@/personality/dog/bubble'
import { setBubbleActionLabel } from '@/personality/dog/bubble'
import { createTimelineNode, TimelineStep } from '@/personality/dog/timeline'
import { extractLinkedInJobDescription, extractEmployeeRangeFromAbout, extractCompanySlugFromHref, extractCompanyWebsiteFromCompanyPage, extractCompanyWebsiteInfo, findEmailsInContactInfo, findEmailsInDocument, extractJobMeta, isJobMetaValid, getCurrentJobIdFromUrl, extractJobMetaById, hasSelectedJob } from '@/lib/linkedin-extraction'
import DogStateManager from '@/lib/dog-state'
import { emitDogEvent, flushDogEvents } from '@/lib/dog-analytics'
import { getExtensionUrl } from '@/lib/extension-url'
import { CoachStep, JobCoachRecord, getJobCoachKey } from '@/types/coaching'
import { isJobsSearchPage, isJobsViewPage } from './jobs-dog'
import { mountCompanyDog } from './company-dog'
import { setCoachActive } from './runtime-flags'
import { observeJobFreshness, getCurrentFreshness, getCurrentFreshnessDetail } from './jobs-freshness'
import { startConfettiCelebration } from '@/personality/dog/confetti'
import logger from '@/lib/logger'
import { simulateDogBarkPattern } from '@/personality/dog/sfx'
import { markTimelineStepDoneAndCollapse, hideBubbleFooter } from '@/personality/dog/bubble'
import { createHearBackIndicator, mapStepsToProbability } from './bone-probability'
import { sanitizeHtml } from '@/lib/sanitization'
import { hashText } from '@/lib/utils'
import { COMPANY_DOG_HOST_ID, shouldRecheckCoach } from '@/lib/dog-hosts'
import { registerCoachResume } from './coach-bridge'
import { matchScoreTone } from '@/lib/ember-tone'
import { annotateElement, clearPageAnnotations } from './linkedin-annotate'
import { highlightMatchingApplyFields, clearApplyFieldHighlights } from './apply-field-assist'
import { matchScoreExplanation, matchScoreLabel } from '@/lib/match-score-copy'
import {
  buildCoverLetterSnippet,
  extractKeywordSuggestions,
  extractResumeBullets,
} from '@/lib/assist-snippets'
import { buildApplyCaptureChecklist } from '@/lib/apply-capture'

function escapeCoachHtml(value: unknown): string {
  return sanitizeHtml(String(value ?? ''))
}

function renderCoachAnalysisHtml(input: {
  score: number
  gaps?: string[]
  suggestions?: string[]
  fromCache?: boolean
  showReady?: boolean
}): string {
  const tone = matchScoreTone(input.score)
  let html = '<div class="coach-analysis">'
  html += `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><strong>Keyword overlap:</strong><span class="coach-score-chip coach-score-chip--${tone}" title="${escapeCoachHtml(matchScoreExplanation(input.score))}">${escapeCoachHtml(matchScoreLabel(input.score))}</span>`
  if (input.fromCache) {
    html += '<span class="coach-cache-note">(cached)</span>'
  }
  html += '</div>'
  html += `<p class="coach-score-help">${escapeCoachHtml(matchScoreExplanation(input.score))}</p>`
  if (input.showReady !== false) {
    html += '<div class="coach-ready-note"><span>✅ <strong>Tailored resume ready!</strong> Click Preview to view.</span></div>'
  }
  if (input.gaps && input.gaps.length > 0) {
    html += '<details style="font-size:0.92em"><summary style="cursor:pointer;font-weight:600">Key Gaps</summary><ul style="margin:8px 0 0 18px">'
    input.gaps.slice(0, 5).forEach((gap) => {
      html += `<li>${escapeCoachHtml(gap)}</li>`
    })
    html += '</ul></details>'
  }
  if (input.suggestions && input.suggestions.length > 0) {
    html += '<details style="font-size:0.92em"><summary style="cursor:pointer;font-weight:600">Top Suggestions</summary><ul style="margin:8px 0 0 18px">'
    input.suggestions.slice(0, 5).forEach((suggestion) => {
      html += `<li>${escapeCoachHtml(suggestion)}</li>`
    })
    html += '</ul></details>'
  }
  html += '</div>'
  return html
}

const COACH_EMBER_BUTTON = 'linear-gradient(135deg,hsl(28 45% 35%),hsl(24 68% 57%))'

function getNow(): number { return Date.now() }

function getCurrentJobUrl(): string { return window.location.href }

// Simple cache to avoid recomputation when job ID hasn't changed
let lastJobId: string | null = null
let lastJobMeta: { jobTitle?: string; companyName?: string } | null = null

// Guidance state to avoid flicker/spam when no jobId is present in URL
let lastGuidanceKey: string | null = null
let lastShownCoachKey: string | null = null
let guidanceDebounceId: number | null = null
let consentRetryId: number | null = null
let consentRetryCount = 0
const MAX_CONSENT_RETRIES = 8
// Flag to prevent storage listener from resuming during back navigation
let isNavigatingBack = false
let navigateBackTimeoutId: number | null = null

// Timeout duration for back navigation guard
// Storage listener: 500ms debounce, triggerIfChanged: 300ms debounce, LinkedIn async operations can take 1-3 seconds
// Using 3000ms to provide robust buffer for all async operations to complete
const NAVIGATION_BACK_TIMEOUT_MS = 3000
// --- S4 highlight helpers (reuse S1 glow styles) ---
let s4PeopleNode: HTMLElement | null = null
let s4FiltersNode: HTMLElement | null = null
let s4Observer: MutationObserver | null = null

// Tailor resume storage keys (canonical + legacy for back-compat)
const RESUME_TEXT_KEY = 'resume_raw_text_v2'
const RESUME_TAILOR_KEY = 'resume_tailor_text_v1'

function highlightS4Targets(): void {
  try {
    ensureApplyGlowStyles()
    // People card: find heading text first
    const h2s = Array.from(document.querySelectorAll('h2')) as HTMLElement[]
    const peopleH2 = h2s.find(h => (h.textContent || '').trim().toLowerCase() === 'people you may know') || null
    let peopleCard = (peopleH2?.closest('.artdeco-card, .org-people-profile-card__card-spacing') as HTMLElement | null) || null
    // Soft fallback: contains() if exact match fails
    if (!peopleCard) {
      const altH2 = h2s.find(h => (h.textContent || '').toLowerCase().includes('people you may know')) || null
      peopleCard = (altH2?.closest('.artdeco-card, .org-people-profile-card__card-spacing') as HTMLElement | null) || null
    }
    // Generic fallback: stable container class seen on People cards
    if (!peopleCard) {
      peopleCard = (document.querySelector('.artdeco-card.org-people-profile-card__card-spacing.org-people__card-margin-bottom') as HTMLElement | null)
        || (document.querySelector('.org-people-profile-card__card-spacing') as HTMLElement | null)
    }
    const filtersUl = document.querySelector('ul.list-style-none.mt4.mb2[aria-live="polite"]') as HTMLElement | null

    if (peopleCard) {
      peopleCard.classList.add('aicorgi-apply-glow')
      s4PeopleNode = peopleCard
      annotateElement(peopleCard, { group: 'people', type: 'box', color: '#dd8448', scrollIntoView: true })
    }
    if (filtersUl) {
      filtersUl.classList.add('aicorgi-apply-glow')
      s4FiltersNode = filtersUl
      annotateElement(filtersUl, { group: 'filters', type: 'bracket', color: '#dd8448' })
    }

    if (s4PeopleNode && s4FiltersNode) return

    // Retry briefly for late-rendered DOM
    const root = (document.querySelector('.scaffold-finite-scroll, #main, body') as HTMLElement | null) || document.body
    if (s4Observer) { try { s4Observer.disconnect() } catch {} ; s4Observer = null }
    let attempts = 0
    s4Observer = new MutationObserver(() => {
      // Allow re-detection if LinkedIn replaces nodes after we set them
      if (s4PeopleNode && !document.body.contains(s4PeopleNode)) s4PeopleNode = null
      if (s4FiltersNode && !document.body.contains(s4FiltersNode)) s4FiltersNode = null

      if (++attempts > 200) { try { s4Observer?.disconnect() } catch {}; s4Observer = null; return }
      if (!s4PeopleNode) {
        const h2s2 = Array.from(document.querySelectorAll('h2')) as HTMLElement[]
        const ph2 =
          h2s2.find(h => (h.textContent || '').trim().toLowerCase() === 'people you may know')
          || h2s2.find(h => (h.textContent || '').toLowerCase().includes('people you may know'))
          || null
        let card = (ph2?.closest('.artdeco-card, .org-people-profile-card__card-spacing') as HTMLElement | null) || null
        if (!card) {
          card = (document.querySelector('.artdeco-card.org-people-profile-card__card-spacing.org-people__card-margin-bottom') as HTMLElement | null)
            || (document.querySelector('.org-people-profile-card__card-spacing') as HTMLElement | null)
        }
        if (card) {
          card.classList.add('aicorgi-apply-glow')
          s4PeopleNode = card
          annotateElement(card, { group: 'people', type: 'box', color: '#dd8448' })
        }
      }
      if (!s4FiltersNode) {
        const ul = document.querySelector('ul.list-style-none.mt4.mb2[aria-live="polite"]') as HTMLElement | null
        if (ul) {
          ul.classList.add('aicorgi-apply-glow')
          s4FiltersNode = ul
          annotateElement(ul, { group: 'filters', type: 'bracket', color: '#dd8448' })
        }
      }
      if (s4PeopleNode && s4FiltersNode) { try { s4Observer?.disconnect() } catch {}; s4Observer = null }
    })
    try { s4Observer.observe(root, { subtree: true, childList: true, attributes: true }) } catch {}
    setTimeout(() => { try { s4Observer?.disconnect() } catch {}; s4Observer = null }, 6000)
  } catch {}
}

function clearS4Targets(): void {
  try {
    if (s4PeopleNode) { s4PeopleNode.classList.remove('aicorgi-apply-glow'); s4PeopleNode = null }
    if (s4FiltersNode) { s4FiltersNode.classList.remove('aicorgi-apply-glow'); s4FiltersNode = null }
    if (s4Observer) { try { s4Observer.disconnect() } catch {}; s4Observer = null }
    clearPageAnnotations('people')
    clearPageAnnotations('filters')
  } catch {}
}

// Resolve job identity for analytics emits (works on Jobs and People pages)
function resolveJobIdentityForEmit(doc: Document, jobKey: string): { id: string | null; jobUrl: string } {
  try {
    const idFromUrl = getCurrentJobIdFromUrl(doc).id
    let idFromKey: string | null = null
    try {
      if (typeof jobKey === 'string' && jobKey.startsWith('li_job:')) {
        const parts = jobKey.split(':')
        if (parts.length === 2 && /^(\d+)$/.test(parts[1])) idFromKey = parts[1]
      }
    } catch {}
    const id = idFromUrl || idFromKey || null
    const jobUrl = id ? `https://www.linkedin.com/jobs/view/${id}/` : window.location.href
    return { id, jobUrl }
  } catch { return { id: null, jobUrl: window.location.href } }
}
// --- Resume helpers ---
// Insert new independent Tailor step right after consent
const STEP_ORDER: CoachStep[] = ['S0_CONSENT','S1_TAILOR','S1_APPLY','S2_STRATEGY','S4_PRIORITIZE']
function getNextStep(rec: JobCoachRecord): CoachStep | null {
  const last = rec.lastCompletedStep
  if (!last) return 'S0_CONSENT'
  const idx = STEP_ORDER.indexOf(last)
  if (idx === -1) return 'S0_CONSENT'
  return STEP_ORDER[idx + 1] || null
}

function getPreviousStepFromCurrent(currentStep: CoachStep): CoachStep | null {
  const idx = STEP_ORDER.indexOf(currentStep)
  if (idx <= 0) {
    return null // No previous step if at first step or not found
  }
  const previousStep = STEP_ORDER[idx - 1]
  return previousStep
}

async function goToPreviousStep(currentStep: CoachStep): Promise<void> {
  const prev = getPreviousStepFromCurrent(currentStep)
  if (!prev) {
    return
  }
  
  // Clear any existing timeout before setting a new one (prevents race condition from rapid clicks)
  if (navigateBackTimeoutId) {
    clearTimeout(navigateBackTimeoutId)
    navigateBackTimeoutId = null
  }
  
  // Set flag to prevent storage listener and mutation observers from resuming during back navigation
  isNavigatingBack = true
  
  // Clear flag after navigation completes (with timeout to cover storage listener debounce + mutation observer delays)
  navigateBackTimeoutId = window.setTimeout(() => {
    isNavigatingBack = false
    navigateBackTimeoutId = null
  }, NAVIGATION_BACK_TIMEOUT_MS) as unknown as number
  
  // Navigate to previous step using existing switch pattern
  switch (prev) {
    case 'S0_CONSENT':
      return stepConsent(true)
    case 'S1_TAILOR':
      return stepTailor()
    case 'S1_APPLY':
      return stepApply()
    case 'S2_STRATEGY':
      return stepStrategy()
    case 'S4_PRIORITIZE':
      return stepPrioritize()
    // Note: S5-S8 are not in STEP_ORDER but handle for completeness
    default:
      return
  }
}

async function resumeFromRecord(rec: JobCoachRecord): Promise<void> {
  // Skip resume if we're currently navigating back (prevents storage listener from overriding back navigation)
  if (isNavigatingBack) {
    return;
  }
  // Normalize legacy completions beyond S4 to completed-at-S4
  try {
    const legacyDone: CoachStep[] = ['S5_EMAIL_SCAN','S6_MESSAGE','S7_EMAIL_GUESS','S8_FOLLOWUPS'] as unknown as CoachStep[]
    if ((legacyDone as any).includes(rec.lastCompletedStep as any)) {
      rec.lastCompletedStep = 'S4_PRIORITIZE'
      rec.currentStatus = 'completed'
      await saveRecord(rec)
      return
    }
  } catch {}

  const next = getNextStep(rec)
  try { console.log('🤖 Coach: resume', { lastCompletedStep: rec.lastCompletedStep, next }) } catch {}
  if (rec.currentStatus === 'completed') {
    try { console.log('AICorgi coach:completed:render') } catch {}
      // Add View Jobs Applied button if job has been successfully applied
      const extraActions = rec.applied === true
        ? [{
            id: 'view-applications',
            label: 'View Jobs Applied',
          onClick: () => {
            try {
              chrome.runtime.sendMessage({ type: 'OPEN_JOBS_APPLICATIONS_TAB' }, () => {})
            } catch (e) {
              try { console.error('Failed to open applications tab:', e) } catch {}
            }
          }
        }]
      : []
    // Render the completed view with View Jobs Applied button if applied
    return say('S4_PRIORITIZE', 'Start with the highest title — prioritize key profiles.', () => {}, () => {}, undefined, undefined, extraActions)
  }
  if (!next) {
    return
  }
  switch (next) {
    case 'S0_CONSENT':
      return stepConsent()
    case 'S1_TAILOR':
      return stepTailor()
    case 'S1_APPLY':
      return stepApply()
    case 'S2_STRATEGY':
      return stepStrategy()
    case 'S4_PRIORITIZE':
      return stepPrioritize()
    case 'S5_EMAIL_SCAN':
      return stepEmailScan()
    case 'S6_MESSAGE':
      return stepMessage()
    case 'S7_EMAIL_GUESS':
      return stepEmailGuess()
    case 'S8_FOLLOWUPS':
      return stepFollowups()
    default:
      return
  }
}


// --- Apply button glow helpers (S1_APPLY only) ---
const APPLY_GLOW_STYLE_ID = 'aicorgi-apply-glow-style'
let applyGlowActive = false
let applyGlowObserver: MutationObserver | null = null
// Track per-button handlers so we can cleanly remove them
const applyGlowHandlers = new WeakMap<HTMLButtonElement, {
  enter: (e: Event) => void
  leave: (e: Event) => void
  down: (e: Event) => void
  up: (e: Event) => void
  focus: (e: Event) => void
  blur: (e: Event) => void
  click: (e: Event) => void
}>()

function ensureApplyGlowStyles(): void {
  try {
    if (document.getElementById(APPLY_GLOW_STYLE_ID)) return
    const style = document.createElement('style')
    style.id = APPLY_GLOW_STYLE_ID
    style.textContent = `
.aicorgi-apply-glow {
  box-shadow: 0 0 0 2px hsla(24, 68%, 57%, 0.45), 0 0 18px 2px hsla(24, 68%, 57%, 0.40) !important;
  animation: aicorgi-apply-pulse 1.6s ease-in-out infinite;
  transform-origin: center center;
  backface-visibility: hidden;
  will-change: transform, box-shadow;
}
@keyframes aicorgi-apply-pulse {
  0%, 100% {
    transform: scale(1);
    box-shadow: 0 0 0 2px hsla(24, 68%, 57%, 0.45), 0 0 18px 2px hsla(24, 68%, 57%, 0.40);
  }
  50% {
    transform: scale(1.02);
    box-shadow: 0 0 0 3px hsla(24, 68%, 57%, 0.55), 0 0 22px 3px hsla(24, 68%, 57%, 0.50);
  }
}
@media (prefers-reduced-motion: reduce) {
  .aicorgi-apply-glow { animation: none; }
}
`
    ;(document.head || document.documentElement).appendChild(style)
  } catch {}
}

function findApplyButtons(): HTMLButtonElement[] {
  const results: HTMLButtonElement[] = []
  try {
    const byId = document.getElementById('jobs-apply-button-id') as HTMLButtonElement | null
    if (byId) results.push(byId)

    const withinTopCard = Array.from(document.querySelectorAll('div.jobs-apply-button--top-card button.jobs-apply-button')) as HTMLButtonElement[]
    results.push(...withinTopCard)

    const primaryButtons = Array.from(document.querySelectorAll('button.jobs-apply-button.artdeco-button--primary')) as HTMLButtonElement[]
    results.push(...primaryButtons)

    // Filter to those that actually look like Apply/Easy Apply
    const uniq = Array.from(new Set(results))
    return uniq.filter(btn => {
      try {
        if (btn.id === 'jobs-apply-button-id') return true
        if (btn.hasAttribute('data-live-test-job-apply-button')) return true
        if (btn.hasAttribute('data-job-id')) return true
        const span = btn.querySelector('.artdeco-button__text') as HTMLElement | null
        const t = (span?.textContent || btn.textContent || '').toLowerCase()
        return t.includes('apply') // matches "apply" and "easy apply"
      } catch { return false }
    })
  } catch { return [] }
}

function addGlowToApplyButtons(): boolean {
  const buttons = findApplyButtons()
  if (buttons.length === 0) return false
  buttons.forEach((b, index) => {
    b.classList.add('aicorgi-apply-glow')
    annotateElement(b, {
      group: 'apply',
      type: 'box',
      color: '#dd8448',
      scrollIntoView: index === 0,
    })
    // Attach interaction handlers once
    if (!applyGlowHandlers.has(b)) {
      const enter = () => { try { (b.style as any).animationPlayState = 'paused' } catch {} }
      const focus = () => { try { (b.style as any).animationPlayState = 'paused' } catch {} }
      const down = () => { try { (b.style as any).animationPlayState = 'paused' } catch {} }
      const leave = () => { try { (b.style as any).animationPlayState = 'running' } catch {} }
      const up = () => { try { (b.style as any).animationPlayState = 'running' } catch {} }
      const blur = () => { try { (b.style as any).animationPlayState = 'running' } catch {} }
      const click = () => { try { disableApplyGlow() } catch {} }

      b.addEventListener('mouseenter', enter, { passive: true } as AddEventListenerOptions)
      b.addEventListener('mouseleave', leave, { passive: true } as AddEventListenerOptions)
      b.addEventListener('focus', focus, { passive: true } as AddEventListenerOptions)
      b.addEventListener('blur', blur, { passive: true } as AddEventListenerOptions)
      b.addEventListener('mousedown', down, { passive: true } as AddEventListenerOptions)
      b.addEventListener('mouseup', up, { passive: true } as AddEventListenerOptions)
      // Pointer events for broader device support
      b.addEventListener('pointerdown', down, { passive: true } as AddEventListenerOptions)
      b.addEventListener('pointerup', up, { passive: true } as AddEventListenerOptions)
      b.addEventListener('click', click, { passive: true } as AddEventListenerOptions)

      applyGlowHandlers.set(b, { enter, leave, down, up, focus, blur, click })
    }
  })
  return true
}

function removeGlowFromApplyButtons(): void {
  try {
    const glows = Array.from(document.querySelectorAll('button.aicorgi-apply-glow')) as HTMLButtonElement[]
    glows.forEach(g => {
      g.classList.remove('aicorgi-apply-glow')
      try { (g.style as any).animationPlayState = '' } catch {}
      const h = applyGlowHandlers.get(g)
      if (h) {
        g.removeEventListener('mouseenter', h.enter as any)
        g.removeEventListener('mouseleave', h.leave as any)
        g.removeEventListener('focus', h.focus as any)
        g.removeEventListener('blur', h.blur as any)
        g.removeEventListener('mousedown', h.down as any)
        g.removeEventListener('mouseup', h.up as any)
        g.removeEventListener('pointerdown', h.down as any)
        g.removeEventListener('pointerup', h.up as any)
        g.removeEventListener('click', h.click as any)
        applyGlowHandlers.delete(g)
      }
    })
    clearPageAnnotations('apply')
    clearApplyFieldHighlights()
  } catch {}
}

function enableApplyGlow(): void {
  if (applyGlowActive) return
  ensureApplyGlowStyles()
  const applied = addGlowToApplyButtons()
  if (applied) { applyGlowActive = true; return }

  // If not immediately available, observe the detail pane briefly
  try {
    const detailContainer = document.querySelector('.scaffold-layout__detail, .jobs-search__job-details, .two-pane-serp-page__detail-view, #job-details') || document.body
    if (applyGlowObserver) { try { applyGlowObserver.disconnect() } catch {} }
    applyGlowObserver = new MutationObserver(() => {
      if (addGlowToApplyButtons()) {
        applyGlowActive = true
        if (applyGlowObserver) { try { applyGlowObserver.disconnect() } catch {} ; applyGlowObserver = null }
      }
    })
    applyGlowObserver.observe(detailContainer, { subtree: true, childList: true, attributes: true })
    // Stop observing after 2 seconds to avoid long-lived observers
    setTimeout(() => {
      if (applyGlowObserver) { try { applyGlowObserver.disconnect() } catch {} ; applyGlowObserver = null }
    }, 2000)
  } catch {}
}

function disableApplyGlow(): void {
  if (!applyGlowActive && !applyGlowObserver) { removeGlowFromApplyButtons(); return }
  removeGlowFromApplyButtons()
  try { if (applyGlowObserver) { applyGlowObserver.disconnect(); applyGlowObserver = null } } catch {}
  applyGlowActive = false
}

function copyText(text: string): void {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text)
      return
    }
  } catch {}
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.left = '-1000px'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
  } catch {}
}

function assistKeywordsFromRecord(rec: JobCoachRecord): string[] {
  const fromGaps = Array.isArray(rec.analysis?.gaps) ? rec.analysis.gaps : []
  const fromMarkdown = extractKeywordSuggestions(rec.fixedResume?.markdown || rec.fixedResume?.text || '')
  const merged = [...fromGaps, ...fromMarkdown].map((word) => String(word || '').trim()).filter((word) => word.length >= 4)
  return [...new Set(merged)]
}

function ethicalAssistActions(rec: JobCoachRecord): Array<{ id: string; label: string; onClick: () => void }> {
  const keywords = assistKeywordsFromRecord(rec)
  const bullets = extractResumeBullets(rec.fixedResume?.markdown || rec.fixedResume?.text || '')
  return [
    {
      id: 'copy-bullet',
      label: 'Copy tailored bullet',
      onClick: () => copyText(bullets[0] || keywords.join(', ')),
    },
    {
      id: 'copy-cover',
      label: 'Copy draft note',
      onClick: () => copyText(buildCoverLetterSnippet({
        title: rec.jobTitle,
        company: rec.companyName,
        keywords,
      })),
    },
    {
      id: 'highlight-fields',
      label: 'Highlight matching fields',
      onClick: () => {
        highlightMatchingApplyFields(document, keywords)
      },
    },
  ]
}

function keyFromUrl(url: string): string {
  try {
    const u = new URL(url)
    return u.pathname + u.search
  } catch {
    return url
  }
}

async function loadRecord(): Promise<JobCoachRecord | null> {
  try {
    const current = getCurrentJobUrl()
    const key = getJobCoachKey(current)
    try { console.group('🤖 Coach: loadRecord'); console.log('Current URL:', current, 'Key:', key); console.log('aicorgi:coach-sync load:start', { key, url: current }) } catch {}
    // Primary: direct job key
    const res = await chrome.storage?.local?.get?.([key])
    const resObj: any = (res as any) || {}
    const direct = resObj[key] as JobCoachRecord | undefined
    if (direct) { try { console.log('aicorgi:coach-sync load:directHit', { key, lastCompletedStep: (direct as any)?.lastCompletedStep, updatedAt: (direct as any)?.updatedAt }); console.log('Found direct record for key'); console.groupEnd() } catch {}; return direct }

    // If on a company People page, try alias lookup
    if (window.location.pathname.includes('/company/') && window.location.pathname.includes('/people')) {
      const aliasKey = `jobs_coach_alias:${keyFromUrl(current)}`
      try { console.log('People page detected; checking alias key:', aliasKey) } catch {}
      const aliasRes = await chrome.storage?.local?.get?.([aliasKey])
      const aliasObj: any = (aliasRes as any) || {}
      const canonicalKey = aliasObj[aliasKey] as string | undefined
      if (canonicalKey) {
        try { console.log('Alias points to canonical key:', canonicalKey) } catch {}
        const canon = await chrome.storage?.local?.get?.([canonicalKey])
        const canonObj: any = (canon as any) || {}
        const rec = canonObj[canonicalKey] as JobCoachRecord | undefined
        if (rec) { try { console.log('aicorgi:coach-sync load:aliasHit', { aliasKey, canonicalKey, lastCompletedStep: (rec as any)?.lastCompletedStep, updatedAt: (rec as any)?.updatedAt }); console.log('Loaded canonical record via alias'); console.groupEnd() } catch {}; return rec }
      }
    }
    // Migration: if canonical (li_job:ID) record missing, try to locate legacy records and alias them
    try {
      const u = new URL(current)
      const path = u.pathname
      if (key.includes('jobs_coach:li_job:')) {
        const variants: string[] = [
          `jobs_coach:${path}${u.search}`,
          `jobs_coach:${path}`
        ]
        const legacyRaw: any = await chrome.storage?.local?.get?.(variants as any) as any
        const legacy: any = (legacyRaw === undefined || legacyRaw === null) ? {} : legacyRaw
        for (const v of variants) {
          const rec = legacy[v]
          if (rec) {
            await chrome.storage?.local?.set?.({ [key]: rec } as any)
            try { console.log('aicorgi:coach-sync migrate', { from: v, to: key }); console.log('Migrated legacy coach record to canonical key from', v) } catch {}
            console.groupEnd()
            return rec as JobCoachRecord
          }
        }
      }
    } catch {}
    try { console.log('No coach record found for this URL'); console.groupEnd() } catch {}
    return null
  } catch { return null }
}

async function saveRecord(rec: JobCoachRecord): Promise<void> {
  try {
    const key = getJobCoachKey(rec.jobUrl)
    rec.updatedAt = getNow()
    await chrome.storage?.local?.set?.({ [key]: rec } as any)
    try { console.log('aicorgi:coach-sync save', { key, lastCompletedStep: rec.lastCompletedStep, currentStatus: rec.currentStatus, updatedAt: rec.updatedAt }) } catch {}
    // Create/update alias mapping for People URL to canonical record key
    if (rec.peopleUrl) {
      const aliasKey = `jobs_coach_alias:${keyFromUrl(rec.peopleUrl)}`
      await chrome.storage?.local?.set?.({ [aliasKey]: key } as any)
      try { console.log('🤖 Coach: saved alias', { peopleUrl: rec.peopleUrl, aliasKey, canonicalKey: key }); console.log('aicorgi:coach-sync aliasSaved', { aliasKey, canonicalKey: key }) } catch {}
    }
  } catch {}
}

function createNewRecord(): JobCoachRecord {
  const url = getCurrentJobUrl()
  return {
    jobUrl: url,
    currentStatus: 'in_progress',
    createdAt: getNow(),
    updatedAt: getNow(),
    resumeAvailable: true,
  }
}

function proceedAbandonActions(
  onProceed: () => void,
  onAbandon: () => void,
  proceedLabel: string = 'Proceed',
  abandonLabel: string = 'Abandon',
  extraActions: Array<{ id: string; label: string; onClick: () => void }> = [],
  onBack?: () => void
) {
  const actions: Array<{ id: string; label: string; onClick: () => void }> = []
  
  // Add back button first if provided
  if (onBack) {
    actions.push({ id: 'back', label: 'Back', onClick: onBack })
  }
  
  // Then proceed
  actions.push({ id: 'proceed', label: proceedLabel, onClick: onProceed })
  
  // Then extra actions
  actions.push(...extraActions)
  
  // Finally abandon
  actions.push({ id: 'abandon', label: abandonLabel, onClick: onAbandon })
  
  return actions
}

// Minimal dog speak titles
const Titles: Record<CoachStep, string> = {
  S0_CONSENT: 'Hi fren, shall we fetch?',
  S1_TAILOR: 'Tailor your resume',
  S1_APPLY: 'First boop: Applied?',
  S2_STRATEGY: 'Sniff size → targets',
  S3_PEOPLE: 'Zoomies to People',
  S4_PRIORITIZE: 'Top doggo first',
  S5_EMAIL_SCAN: 'Sniff email',
  S6_MESSAGE: 'Pawlish message',
  S7_EMAIL_GUESS: 'Guess the email',
  S8_FOLLOWUPS: 'Gentle nudges'
}

function say(
  step: CoachStep,
  body: string,
  onProceed: () => void,
  onAbandon: () => void,
  status?: 'fresh' | 'slightly-stale' | 'stale',
  proceedLabel?: string,
  extraActions?: Array<{ id: string; label: string; onClick: () => void }>,
) {
  const renderChipsForS2 = (rec: JobCoachRecord): Node => {
    const frag = document.createDocumentFragment()
    const make = (t: string, cls: string) => {
      const s = document.createElement('span')
      s.className = `chip ${cls}`
      s.textContent = t
      return s
    }
    const size = rec.employeeRange === 'small' ? 'Small company' : (rec.employeeRange === 'large' ? 'Large company' : (rec.employeeRange === 'medium' ? 'Medium company' : 'Company size unknown'))
    frag.appendChild(make(size, 'chip--size'))
    const setLabel = 'Best contacts'
    const setClass = rec.employeeRange === 'large' ? 'chip--recruit' : (rec.employeeRange === 'medium' ? 'chip--mixed' : 'chip--exec')
    frag.appendChild(make(setLabel, setClass))
    const bullets = document.createElement('div')
    bullets.style.marginTop = '4px'
    bullets.style.fontSize = '0.95em'
    let targets = 'Target: C‑level · Managing Partners · VPs' // default medium/unknown
    if (rec.employeeRange === 'large') targets = 'Target: Hiring Managers · Recruiters'
    else if (rec.employeeRange === 'small') targets = 'Target: Owners/Founders · C‑level · Managing Partners · VPs'
    else if (rec.employeeRange === 'medium') targets = 'Target: C‑level · Managing Partners · VPs · Recruiters'
    bullets.textContent = targets
    frag.appendChild(bullets)
    return frag
  }

  const stepOrder: CoachStep[] = ['S0_CONSENT','S1_TAILOR','S1_APPLY','S2_STRATEGY','S4_PRIORITIZE']
  const toNum = (s: CoachStep) => stepOrder.indexOf(s) + 1

  const recPromise = loadRecord()
  recPromise.then((recRaw) => {
    const rec = recRaw || createNewRecord()
    const isCompleted = rec.currentStatus === 'completed'
    // Build freshness description elements only when step is expanded and status is provided
    const buildDescriptionForStep = (s: CoachStep, expanded: boolean): Node | undefined => {
      if (!expanded) return undefined
      // Only the currently expanded step shows the greet + freshness note
      if (s === step) {
        const container = document.createElement('div')
        const greet = document.createTextNode(body)
        container.appendChild(greet)
        if (status === 'fresh' || status === 'slightly-stale' || status === 'stale') {
          const detail = getCurrentFreshnessDetail()
          const ageLabel = detail?.ageLabel
          let text = ''
          if (status === 'fresh') {
            text = `Fresh${ageLabel ? ` — ${ageLabel} old; apply now.` : ' — apply now.'}`
          } else if (status === 'slightly-stale') {
            text = `Slightly stale${ageLabel ? ` — ${ageLabel} old;` : ' —'} tailor your note to stand out.`
          } else {
            if (ageLabel) {
              // 4–13 days, 2–3 weeks, >= 1 month wording tiers
              const hours = detail?.ageHours || 0
              const days = Math.round((hours) / 24)
              if (days >= 30) text = `Stale — ${ageLabel} old; prioritize a warm intro/referral.`
              else if (days >= 14) text = `Stale — ${ageLabel} old; warm intro or referral.`
              else text = `Stale — ${ageLabel} old; try a warm intro.`
            } else {
              text = 'Stale — try warm intro.'
            }
          }
          const pill = document.createElement('div')
          pill.className = 'freshness-note'
          pill.textContent = text
          container.appendChild(pill)
        }
        return container
      }
      return undefined
    }
    const steps: TimelineStep[] = stepOrder.map((s, idx) => {
      const doneIdx = rec.lastCompletedStep ? stepOrder.indexOf(rec.lastCompletedStep) : -1
      const myIdx = idx
      const statusCalc: 'pending' | 'active' | 'done' | 'blocked' =
        myIdx <= doneIdx ? 'done' : (s === step ? 'active' : 'pending')
      const expanded = !isCompleted && (s === step)
      const base: TimelineStep = {
        id: s,
        stepNumber: toNum(s),
        title: (
          s === 'S1_TAILOR'
            ? 'Tailor your resume'
            : s === 'S2_STRATEGY'
            ? 'Company size & who to contact'
            : s === 'S4_PRIORITIZE'
              ? 'Start with the highest title'
              : s === 'S5_EMAIL_SCAN'
                ? 'Look for emails on profile/contact info'
                : s === 'S6_MESSAGE'
                  ? 'Prepare a crisp note and email'
                  : s === 'S7_EMAIL_GUESS'
                    ? 'Guess likely email patterns (if needed)'
                    : s === 'S8_FOLLOWUPS'
                      ? 'Set polite follow-up nudges'
                      : s === 'S1_APPLY'
                        ? 'Apply on LinkedIn (you click)'
                        : 'Get permission to proceed'
        ),
        status: statusCalc,
        expanded,
      }
      if (expanded) {
        if (s === 'S1_TAILOR') {
          const wrapper = document.createElement('div')
          wrapper.style.display = 'flex'
          wrapper.style.flexDirection = 'column'
          wrapper.style.gap = '8px'

          const jdSummary = document.createElement('div')
          jdSummary.className = 'aicorgi-tailor-jd-status'
          jdSummary.style.fontSize = '0.92em'
          jdSummary.style.lineHeight = '1.5'
          jdSummary.style.color = 'hsl(24 15% 30% / 0.85)'
          jdSummary.style.background = 'hsl(28 45% 35% / 0.06)'
          jdSummary.style.borderRadius = '8px'
          jdSummary.style.padding = '8px'
          const hasJd = !!rec.jobDescription?.text
          jdSummary.textContent = hasJd
            ? "Job description fetched. I'll use it to tailor your outreach."
            : "Fetching job description from LinkedIn…"
          wrapper.appendChild(jdSummary)

          const fallbackClass = 'aicorgi-tailor-jd-fallback'
          const fallback = document.createElement('div')
          fallback.className = fallbackClass
          fallback.style.fontSize = '0.85em'
          fallback.style.color = 'hsl(24 15% 30% / 0.85)'
          fallback.style.background = 'hsl(28 45% 35% / 0.06)'
          fallback.style.borderRadius = '8px'
          fallback.style.padding = '8px'
          if (rec.jobDescription?.truncated || !rec.jobDescription) {
            fallback.textContent = rec.jobDescription
              ? 'LinkedIn truncated this description. Expand "Show more" or paste key bullets manually.'
              : "I'm still fetching the job description. If it's hidden, click \"Show more\" on LinkedIn or paste it manually."
            wrapper.appendChild(fallback)
          }

          // Resume status + Open Editor button (dashboard sub-tab)
          const resumeStatus = document.createElement('div')
          resumeStatus.className = 'aicorgi-tailor-resume-status'
          resumeStatus.style.fontSize = '0.92em'
          resumeStatus.style.lineHeight = '1.5'
          resumeStatus.style.color = 'hsl(24 15% 30% / 0.88)'
          resumeStatus.style.background = 'hsl(28 45% 35% / 0.06)'
          resumeStatus.style.borderRadius = '8px'
          resumeStatus.style.padding = '8px'
          resumeStatus.textContent = 'Resume: Not set'
          wrapper.appendChild(resumeStatus)

          const openBtn = document.createElement('button')
          openBtn.type = 'button'
          openBtn.textContent = 'Open Resume Editor'
          openBtn.style.appearance = 'none'
          openBtn.style.background = 'hsl(28 45% 35% / 0.08)'
          openBtn.style.color = 'hsl(24 25% 15% / 0.95)'
          openBtn.style.border = '1px solid hsl(28 45% 35% / 0.25)'
          openBtn.style.borderRadius = '.6em'
          openBtn.style.padding = '.45em .8em'
          openBtn.style.fontWeight = '600'
          openBtn.style.fontSize = '.9em'
          openBtn.style.lineHeight = '1.2'
          openBtn.style.display = 'inline-flex'
          openBtn.style.alignItems = 'center'
          openBtn.style.justifyContent = 'center'
          openBtn.style.alignSelf = 'flex-start'
          openBtn.style.whiteSpace = 'nowrap'
          openBtn.style.cursor = 'pointer'
          openBtn.addEventListener('click', () => {
            const url = getExtensionUrl('jobs.html?tab=resume')
            if (!url) return
            try {
              chrome.runtime?.sendMessage?.({ type: 'OPEN_DASHBOARD_RESUME_TAB', url }, (resp: any) => {
                try {
                  const ok = !!(resp && resp.success)
                  if (!ok) {
                    window.open(url, '_blank', 'noopener')
                  }
                } catch {
                  try { window.open(url, '_blank', 'noopener') } catch {}
                }
              })
            } catch {
              try { window.open(url, '_blank', 'noopener') } catch {}
            }
          })
          wrapper.appendChild(openBtn)

          const row = document.createElement('div')
          row.style.display = 'flex'
          row.style.gap = '8px'
          ;(row.style as any).flexWrap = 'wrap'
          row.setAttribute('role', 'group')
          row.setAttribute('aria-label', 'Resume tools')

          // Proceed gating helpers
          let savedText: string | null = null
          const setProceedState = (ready: boolean) => {
            try { setBubbleActionDisabled('proceed', !ready) } catch {}
          }
          // Default: disabled until we load saved state
          setTimeout(() => setProceedState(false), 0)

          // No inline save; editing happens in Dashboard

          const analyzeBtn = document.createElement('button')
          analyzeBtn.type = 'button'
          analyzeBtn.textContent = 'Analyze resume'
          analyzeBtn.disabled = false
          // Active styling
          analyzeBtn.style.appearance = 'none'
          analyzeBtn.style.background = 'hsl(28 45% 35% / 0.08)'
          analyzeBtn.style.color = 'hsl(24 25% 15% / 0.95)'
          analyzeBtn.style.border = '1px solid hsl(28 45% 35% / 0.25)'
          analyzeBtn.style.borderRadius = '.6em'
          analyzeBtn.style.padding = '.45em .8em'
          analyzeBtn.style.fontWeight = '600'
          analyzeBtn.style.fontSize = '.9em'
          analyzeBtn.style.lineHeight = '1.2'
          analyzeBtn.style.display = 'inline-flex'
          analyzeBtn.style.alignItems = 'center'
          analyzeBtn.style.justifyContent = 'center'
          analyzeBtn.style.alignSelf = 'flex-start'
          analyzeBtn.style.whiteSpace = 'normal'
          analyzeBtn.style.cursor = 'pointer'
          analyzeBtn.style.transition = 'background .12s ease,transform .08s ease'
          
          // Analysis click handler
          analyzeBtn.addEventListener('click', async () => {
            try {
              try {
                console.warn('aicorgi:ui:analyze:click')
              } catch {}
              const resumeText = String(savedText || '')
              const jd = rec.jobDescription
              try {
                const hasEdu = /(^|\n)\s*education\b/i.test(resumeText)
                const hasCert = /certifications?/i.test(resumeText)
                const jdTruncated = !!jd?.truncated
                const inputDiag = {
                  resumeLen: resumeText.length,
                  hasEducation: hasEdu,
                  hasCertifications: hasCert,
                  jdLen: jd?.text ? jd.text.length : 0,
                  jdTruncated,
                  resumeHead: resumeText.slice(0, 120)
                }
                console.warn('aicorgi:diag:analyze:input', inputDiag)
                try { console.warn('aicorgi:diag:analyze:input:json', JSON.stringify(inputDiag)) } catch {}
              } catch {}
              
              if (!resumeText || resumeText.trim().length === 0) {
                results.innerHTML = '<div style="color:#e54b4b;font-size:0.9em">⚠️ Please paste your resume before analyzing.</div>'
                return
              }
              
              if (!jd || !jd.text) {
                results.innerHTML = '<div style="color:#e54b4b;font-size:0.9em">⚠️ Job description not available. Please wait for it to load.</div>'
                return
              }
              
              // Show analyzing state
              analyzeBtn.disabled = true
              analyzeBtn.textContent = 'Analyzing...'
              analyzeBtn.style.cursor = 'wait'
              results.innerHTML = '<div style="display:flex;align-items:center;gap:8px;color:hsl(24 15% 30% / 0.90);font-size:0.95em">🤖 <span>Analyzing your resume...</span></div>'
              
              // Call background to analyze
              try { console.warn('aicorgi:ui:analyze:send', { type: 'ANALYZE_TAILOR_GEMINI' }) } catch {}
              chrome.runtime.sendMessage(
                {
                  type: 'ANALYZE_TAILOR_GEMINI',
                  data: {
                    resume: resumeText,
                    jd: jd.text,
                    tabId: undefined, // Optional tab tracking
                  }
                },
                (response: any) => {
                  try {
                    try {
                      console.warn('aicorgi:ui:analyze:response', {
                        ok: !!(response && response.success),
                        hasResult: !!response?.result,
                        model: response?.result?.model,
                        diag: response?.result?.diag || null,
                        fromCache: response?.result?.fromCache || false,
                      })
                    } catch {}
                    if (response?.success && response?.result) {
                      const { score, gaps, suggestions, fromCache, fixedResume, cacheKey, model, timestamp } = response.result
                      try {
                        const out = (fixedResume && (fixedResume.markdown || fixedResume.text)) ? (fixedResume.markdown || fixedResume.text) : ''
                        const missingEdu = /(Education section (?:is )?missing|not provided)\b[\s\S]*?(original resume)/i.test(out)
                        const missingCert = /(Certifications? section (?:is )?missing|not provided)\b[\s\S]*?(original resume)/i.test(out)
                        const eduHeader = /(\n|^)##\s*Education\b/i.test(out)
                        const skillsHeader = /(\n|^)##\s*Skills\b/i.test(out)
                        const certHeader = /(\n|^)##\s*Certifications\b/i.test(out)
                        const section = (name: string) => {
                          const re = new RegExp(`(?:^|\\n)##\\s*${name}\\b[\\s\\S]*?(?=\\n##\\s*|$)`, 'i')
                          const m = out.match(re)
                          return m ? m[0] : ''
                        }
                        const eduSection = section('Education')
                        const skillsSection = section('Skills')
                        const certSection = section('Certifications')
                        const outDiag = {
                          model,
                          fromCache: !!fromCache,
                          hasFixed: !!out,
                          outLen: out.length,
                          missingEducationPlaceholder: missingEdu,
                          missingCertificationsPlaceholder: missingCert,
                          headersPresent: { education: eduHeader, skills: skillsHeader, certifications: certHeader },
                          sectionsLen: { education: eduSection.length, skills: skillsSection.length, certifications: certSection.length },
                          educationPreview: eduSection.slice(0, 160),
                          score,
                          cacheKey,
                          ts: timestamp
                        }
                        console.warn('aicorgi:diag:analyze:output', outDiag)
                        try { console.warn('aicorgi:diag:analyze:output:json', JSON.stringify(outDiag)) } catch {}
                      } catch {}
                      
                      // Store analysis and fixedResume in rec
                      rec.analysis = { score, gaps, suggestions, model, timestamp, cacheKey }
                      if (fixedResume) {
                        rec.fixedResume = fixedResume
                      }
                      
                      // Store content hash for stale detection
                      rec.contentHash = {
                        resume: resumeText,
                        jd: jd.text,
                      }
                      
                      // Save updated rec
                      try {
                        const jobKey = getJobCoachKey(rec.jobUrl)
                        chrome.storage.local.set({ [jobKey]: rec })
                      } catch {}
                      
                      results.innerHTML = renderCoachAnalysisHtml({
                        score,
                        gaps,
                        suggestions,
                        fromCache,
                        showReady: Boolean(fixedResume && (fixedResume.markdown || fixedResume.text)),
                      })
                      const assistBar = document.createElement('div')
                      assistBar.className = 'aicorgi-assist-toolbar'
                      assistBar.style.display = 'flex'
                      assistBar.style.flexWrap = 'wrap'
                      assistBar.style.gap = '6px'
                      assistBar.style.marginTop = '8px'
                      const copyKw = document.createElement('button')
                      copyKw.type = 'button'
                      copyKw.textContent = 'Copy keywords'
                      copyKw.addEventListener('click', () => copyText((gaps || []).join('\n')))
                      const copyBullet = document.createElement('button')
                      copyBullet.type = 'button'
                      copyBullet.textContent = 'Copy tailored bullet'
                      copyBullet.addEventListener('click', () => {
                        const bullets = extractResumeBullets(fixedResume?.markdown || fixedResume?.text || '')
                        copyText(bullets[0] || '')
                      })
                      assistBar.appendChild(copyKw)
                      assistBar.appendChild(copyBullet)
                      results.appendChild(assistBar)
                      
                      // Enable PDF button if fixedResume exists
                      if (fixedResume && (fixedResume.markdown || fixedResume.text)) {
                        pdfBtn.disabled = false
                        pdfBtn.removeAttribute('aria-disabled')
                        pdfBtn.textContent = 'Preview & Download PDF'
                        pdfBtn.style.background = COACH_EMBER_BUTTON
                        pdfBtn.style.color = '#fff'
                        pdfBtn.style.border = 'none'
                        pdfBtn.style.cursor = 'pointer'
                        
                        // === SAVE TAILORED RESUME TO SUPABASE IMMEDIATELY ===
                        // This ensures the job is tracked as "in progress" right away
                        // Use IIFE to allow async operations in sync callback
                        ;(async () => {
                          try {
                            // Extract jobId from URL
                            let analyzeJobId: string | null = null
                            try {
                              const urlObj = new URL(rec.jobUrl)
                              const currentJobId = urlObj.searchParams.get('currentJobId')
                              if (currentJobId && /^\d+$/.test(currentJobId)) {
                                analyzeJobId = currentJobId
                              } else {
                                const pathMatch = urlObj.pathname.match(/\/jobs\/view\/(\d+)/)
                                if (pathMatch && pathMatch[1]) {
                                  analyzeJobId = pathMatch[1]
                                }
                              }
                            } catch {}
                            
                            // Generate jobKey
                            const analyzeJobKey = analyzeJobId ? `li_job:${analyzeJobId}` : `job_${Date.now()}`
                            console.warn('aicorgi:analyze:save:begin', { analyzeJobKey, analyzeJobId })
                            
                            // Calculate base resume hash for staleness tracking
                            let analyzeBaseResumeHash = ''
                            try {
                              const baseResumeText = savedText || ''
                              analyzeBaseResumeHash = await hashText(baseResumeText)
                            } catch {}
                            
                            const resumeContent = fixedResume.markdown || fixedResume.text || ''
                            
                            // Save to Supabase (fire-and-forget, don't block UI)
                            chrome.runtime.sendMessage({
                              type: 'SAVE_TAILORED_RESUME',
                              data: {
                                jobKey: analyzeJobKey,
                                jobId: analyzeJobId || null,
                                content: resumeContent,
                                title: rec.jobTitle || null,
                                company: rec.companyName || null,
                                jobUrl: rec.jobUrl || null,
                                metadata: {
                                  matchScore: score || null,
                                  skillsGaps: gaps || [],
                                  suggestions: suggestions || [],
                                  baseResumeHash: analyzeBaseResumeHash,
                                  aiModel: model || 'gemini-1.5-flash',
                                  aiModelVersion: '1.0'
                                },
                                status: 'ready'
                              }
                            }, (saveResponse: any) => {
                              try {
                                console.warn('aicorgi:analyze:save:response', { 
                                  ok: !!saveResponse?.success, 
                                  code: saveResponse?.code || null 
                                })
                              } catch {}
                            })
                            
                          // Emit step_completed event for job tracking
                          // This creates an entry in the applied jobs list as "In progress"
                          try {
                            const meta = { jobTitle: rec.jobTitle, companyName: rec.companyName }
                            emitDogEvent({ 
                              type: 'step_completed', 
                              jobKey: analyzeJobKey, 
                              jobId: analyzeJobId || undefined, 
                              jobUrl: rec.jobUrl,
                              title: meta.jobTitle, 
                              company: meta.companyName,
                              payload: { step: 'S1_TAILOR', trigger: 'resume_tailored', matchScore: score }
                            })
                            flushDogEvents()
                            console.warn('aicorgi:analyze:event:emitted', { type: 'step_completed', step: 'S1_TAILOR', analyzeJobKey })
                          } catch {}
                          } catch (saveError) {
                            console.warn('aicorgi:analyze:save:error', saveError)
                            // Don't block UI on save error
                          }
                        })()
                      }
                      
                      // Reset analyze button
                      analyzeBtn.disabled = false
                      analyzeBtn.textContent = 'Re-analyze'
                      analyzeBtn.style.cursor = 'pointer'
                      
                    } else if (response?.rateLimited) {
                      // Rate limited
                      results.innerHTML = `<div style="color:#f6ad55;font-size:0.9em">⏱️ ${escapeCoachHtml(response.error || 'Rate limit reached. Please try again later.')}</div>`
                      analyzeBtn.disabled = false
                      analyzeBtn.textContent = 'Analyze resume'
                      analyzeBtn.style.cursor = 'pointer'
                    } else {
                      // Error
                      const errorMsg = response?.error || 'Analysis failed. Please try again.'
                      results.innerHTML = `<div style="color:#e54b4b;font-size:0.9em">❌ ${escapeCoachHtml(errorMsg)}</div>`
                      analyzeBtn.disabled = false
                      analyzeBtn.textContent = 'Retry analysis'
                      analyzeBtn.style.cursor = 'pointer'
                    }
                  } catch (renderError) {
                    console.error('aicorgi:tailor:render-error', renderError)
                    results.innerHTML = '<div style="color:#e54b4b;font-size:0.9em">❌ Failed to display results. Please try again.</div>'
                    analyzeBtn.disabled = false
                    analyzeBtn.textContent = 'Retry analysis'
                    analyzeBtn.style.cursor = 'pointer'
                  }
                }
              )
              
            } catch (error) {
              console.error('aicorgi:tailor:analyze-error', error)
              results.innerHTML = '<div style="color:#e54b4b;font-size:0.9em">❌ Analysis failed. Please try again.</div>'
              analyzeBtn.disabled = false
              analyzeBtn.textContent = 'Retry analysis'
              analyzeBtn.style.cursor = 'pointer'
            }
          })
          
          row.appendChild(analyzeBtn)

          const pdfBtn = document.createElement('button')
          pdfBtn.type = 'button'
          pdfBtn.textContent = 'Preview & Download PDF (disabled)'
          pdfBtn.disabled = true
          pdfBtn.setAttribute('aria-disabled', 'true')
          pdfBtn.style.appearance = 'none'
          pdfBtn.style.background = 'transparent'
          pdfBtn.style.color = 'hsl(24 10% 50%)'
          pdfBtn.style.border = '1px dashed hsl(28 45% 35% / 0.35)'
          pdfBtn.style.borderRadius = '.6em'
          pdfBtn.style.padding = '.45em .8em'
          pdfBtn.style.fontWeight = '600'
          pdfBtn.style.fontSize = '.9em'
          pdfBtn.style.lineHeight = '1.2'
          pdfBtn.style.display = 'inline-flex'
          pdfBtn.style.alignItems = 'center'
          pdfBtn.style.justifyContent = 'center'
          pdfBtn.style.alignSelf = 'flex-start'
          pdfBtn.style.whiteSpace = 'normal'
          
          // PDF click handler
          pdfBtn.addEventListener('click', async () => {
            try {
              try { console.warn('aicorgi:ui:pdf:click:start') } catch {}
              if (!rec.fixedResume || (!rec.fixedResume.markdown && !rec.fixedResume.text)) {
                alert('No tailored resume available. Please analyze your resume first.')
                return
              }
              
              const content = rec.fixedResume.markdown || rec.fixedResume.text || ''
              try { console.warn('aicorgi:ui:pdf:content', { len: content.length, hasMarkdown: !!rec.fixedResume.markdown }) } catch {}
              
              // Extract jobId from URL
              let jobId: string | null = null
              try {
                const urlObj = new URL(rec.jobUrl)
                const currentJobId = urlObj.searchParams.get('currentJobId')
                if (currentJobId && /^\d+$/.test(currentJobId)) {
                  jobId = currentJobId
                } else {
                  const pathMatch = urlObj.pathname.match(/\/jobs\/view\/(\d+)/)
                  if (pathMatch && pathMatch[1]) {
                    jobId = pathMatch[1]
                  }
                }
              } catch {}
              
              // Generate jobKey
              const jobKey = jobId ? `li_job:${jobId}` : `job_${Date.now()}`
              try { console.warn('aicorgi:ui:pdf:jobKey', { jobKey, jobId }) } catch {}
              
              // Disable button during save
              pdfBtn.disabled = true
              pdfBtn.textContent = 'Saving...'
              pdfBtn.style.cursor = 'wait'
              
              // Calculate base resume hash for staleness tracking
              let baseResumeHash = ''
              try {
                const baseResumeText = savedText || ''
                baseResumeHash = await hashText(baseResumeText)
              } catch {}
              
              // Save to Supabase
              const saveResponse: any = await new Promise((resolve) => {
                chrome.runtime.sendMessage({
                  type: 'SAVE_TAILORED_RESUME',
                  data: {
                    jobKey,
                    jobId: jobId || null,
                    content,
                    metadata: {
                      matchScore: rec.analysis?.score || null,
                      skillsGaps: rec.analysis?.gaps || [],
                      suggestions: rec.analysis?.suggestions || [],
                      baseResumeHash,
                      aiModel: rec.analysis?.model || 'gemini-1.5-flash',
                      aiModelVersion: '1.0'
                    },
                    status: 'ready'
                  }
                }, resolve)
              })
              try { console.warn('aicorgi:ui:pdf:save:response', { ok: !!saveResponse?.success, code: saveResponse?.code || null }) } catch {}
              
              if (!saveResponse.success) {
                const detailed = [
                  saveResponse.error,
                  saveResponse.code ? `code=${saveResponse.code}` : '',
                  saveResponse.details ? `details=${saveResponse.details}` : '',
                  saveResponse.hint ? `hint=${saveResponse.hint}` : ''
                ].filter(Boolean).join(' | ')
                throw new Error(detailed || 'Save failed')
              }
              
              // Open dashboard viewer with tailored tab and job info
              // Use 'open' param for shell navigation, plus job params for the jobs page
              const dashboardParams = new URLSearchParams({
                tab: 'tailored',
                jobKey
              })
              if (jobId) dashboardParams.set('jobId', jobId)
              if (rec.jobTitle) dashboardParams.set('title', rec.jobTitle)
              if (rec.companyName) dashboardParams.set('company', rec.companyName)
              
              const dashboardUrl = getExtensionUrl(`jobs.html?${dashboardParams.toString()}`)
              if (!dashboardUrl) return
              chrome.runtime.sendMessage({
                type: 'OPEN_DASHBOARD_TAB',
                url: dashboardUrl
              })
              try { console.warn('aicorgi:ui:pdf:openDashboard', { url: dashboardUrl }) } catch {}
              
              // Reset button
              pdfBtn.disabled = false
              pdfBtn.textContent = 'Preview & Download PDF'
              pdfBtn.style.cursor = 'pointer'
            } catch (error) {
              console.error('aicorgi:tailor:pdf-save-error', error)
              const msg = error instanceof Error ? error.message : (typeof error === 'string' ? error : JSON.stringify(error))
              alert(`Failed to save tailored resume.\n${msg}`)
              pdfBtn.disabled = false
              pdfBtn.textContent = 'Preview & Download PDF'
              pdfBtn.style.cursor = 'pointer'
            }
          })
          
          row.appendChild(pdfBtn)

          wrapper.appendChild(row)

          const results = document.createElement('div')
          results.style.marginTop = '6px'
          results.style.fontSize = '0.95em'
          results.innerHTML = '<strong>Results (coming soon):</strong> Score, top gaps, suggested bullets.'
          wrapper.appendChild(results)

          // Load saved resume text (cloud first, local fallback) and set initial Proceed gating
          // Also restore PDF button state if fixedResume exists
          try {
            chrome.runtime?.sendMessage?.({ type: 'GET_TAILOR_RESUME' }, (r: any) => {
              try {
                const cloud = (r && r.success) ? String(r.text || '') : ''
                try {
                  console.warn('aicorgi:diag:resume:cloud', {
                    success: !!(r && r.success),
                    len: cloud.length,
                    hasEducation: /(^|\n)\s*education\b/i.test(cloud),
                    hasCertifications: /certifications?/i.test(cloud),
                    updatedAt: r?.updatedAt || null
                  })
                } catch {}
                if (cloud && cloud.trim().length > 0) {
                  savedText = cloud
                  try {
                    // Write to canonical v2 key; also write legacy for one release window
                    chrome.storage?.local?.set?.({ [RESUME_TEXT_KEY]: cloud, [RESUME_TAILOR_KEY]: cloud } as any)
                  } catch {}
                  resumeStatus.textContent = 'Resume: Saved'
                  setProceedState(true)
                  analyzeBtn.disabled = false
                } else {
                  chrome.storage?.local?.get?.([RESUME_TEXT_KEY, RESUME_TAILOR_KEY], (res: any) => {
                    try {
                      const txtV2 = (res || {})[RESUME_TEXT_KEY] as string | undefined
                      const txtV1 = (res || {})[RESUME_TAILOR_KEY] as string | undefined
                      const txt = (typeof txtV2 === 'string' && txtV2.trim().length > 0) ? txtV2 : txtV1
                      try {
                        console.warn('aicorgi:diag:resume:local-fallback', {
                          hasV2: typeof txtV2 === 'string' && txtV2.trim().length > 0,
                          hasV1: typeof txtV1 === 'string' && txtV1.trim().length > 0,
                          len: typeof txt === 'string' ? txt.length : 0,
                          hasEducation: typeof txt === 'string' ? /(^|\n)\s*education\b/i.test(txt) : false,
                          hasCertifications: typeof txt === 'string' ? /certifications?/i.test(txt) : false
                        })
                      } catch {}
                      if (typeof txt === 'string' && txt.trim().length > 0) {
                        savedText = txt
                        resumeStatus.textContent = 'Resume: Saved'
                        setProceedState(true)
                        analyzeBtn.disabled = false
                      } else {
                        setProceedState(false)
                        resumeStatus.textContent = 'Resume: Not set'
                        analyzeBtn.disabled = true
                      }
                    } catch {}
                  })
                }
              } catch {
                chrome.storage?.local?.get?.([RESUME_TEXT_KEY, RESUME_TAILOR_KEY], (res: any) => {
                  try {
                    const txtV2 = (res || {})[RESUME_TEXT_KEY] as string | undefined
                    const txtV1 = (res || {})[RESUME_TAILOR_KEY] as string | undefined
                    const txt = (typeof txtV2 === 'string' && txtV2.trim().length > 0) ? txtV2 : txtV1
                    if (typeof txt === 'string' && txt.trim().length > 0) {
                      savedText = txt
                      resumeStatus.textContent = 'Resume: Saved'
                      setProceedState(true)
                      analyzeBtn.disabled = false
                    } else {
                      setProceedState(false)
                      resumeStatus.textContent = 'Resume: Not set'
                      analyzeBtn.disabled = true
                    }
                  } catch {}
                })
              }
            })
            
            // Restore PDF button and analysis if fixedResume exists
            if (rec.fixedResume && (rec.fixedResume.markdown || rec.fixedResume.text)) {
              pdfBtn.disabled = false
              pdfBtn.removeAttribute('aria-disabled')
              pdfBtn.textContent = 'Preview & Download PDF'
              pdfBtn.style.background = COACH_EMBER_BUTTON
              pdfBtn.style.color = '#fff'
              pdfBtn.style.border = 'none'
              pdfBtn.style.cursor = 'pointer'
              
              // Show existing analysis if available
              if (rec.analysis) {
                const { score, gaps } = rec.analysis
                results.innerHTML = renderCoachAnalysisHtml({ score, gaps })
                analyzeBtn.textContent = 'Re-analyze'
              }
            } else {
              // If fixedResume is missing locally, check backend (Supabase)
              // This handles the case when user navigated away and back after analyzing
              try {
                // Extract jobId from URL (same logic as analyze button)
                let backendJobId: string | null = null
                try {
                  const urlObj = new URL(rec.jobUrl)
                  const currentJobId = urlObj.searchParams.get('currentJobId')
                  if (currentJobId && /^\d+$/.test(currentJobId)) {
                    backendJobId = currentJobId
                  } else {
                    const pathMatch = urlObj.pathname.match(/\/jobs\/view\/(\d+)/)
                    if (pathMatch && pathMatch[1]) {
                      backendJobId = pathMatch[1]
                    }
                  }
                } catch (urlError) {
                  console.warn('aicorgi:tailor:backend-check:url-parse-error', urlError)
                }
                
                if (backendJobId) {
                  const backendJobKey = `li_job:${backendJobId}`
                  try {
                    console.log('aicorgi:tailor:backend-check:start', { backendJobKey, backendJobId })
                  } catch {}
                  
                  chrome.runtime.sendMessage(
                    { type: 'GET_TAILORED_RESUME', data: { jobKey: backendJobKey } },
                    (response: any) => {
                      try {
                        console.log('aicorgi:tailor:backend-check:response', { 
                          success: response?.success, 
                          found: response?.found,
                          hasContent: !!(response?.content)
                        })
                        
                        if (response?.success && response?.found && response?.content) {
                          // Restore fixedResume from backend
                          rec.fixedResume = {
                            text: response.content,
                            markdown: response.content,
                            timestamp: Date.now()
                          }
                          
                          // Restore metadata/analysis if available
                          if (response.metadata) {
                            rec.analysis = {
                              score: response.metadata.matchScore || 0,
                              gaps: response.metadata.skillsGaps || [],
                              suggestions: response.metadata.suggestions || [],
                              model: response.metadata.aiModel || 'gemini-1.5-flash',
                              timestamp: Date.now(),
                              cacheKey: ''
                            }
                          }
                          
                          // Save updated record to local storage
                          try {
                            const storageKey = getJobCoachKey(rec.jobUrl)
                            chrome.storage.local.set({ [storageKey]: rec })
                          } catch (storageError) {
                            console.warn('aicorgi:tailor:backend-check:storage-error', storageError)
                          }
                          
                          // Enable PDF button
                          pdfBtn.disabled = false
                          pdfBtn.removeAttribute('aria-disabled')
                          pdfBtn.textContent = 'Preview & Download PDF'
                          pdfBtn.style.background = COACH_EMBER_BUTTON
                          pdfBtn.style.color = '#fff'
                          pdfBtn.style.border = 'none'
                          pdfBtn.style.cursor = 'pointer'
                          
                          // Show analysis results if available
                          if (rec.analysis) {
                            const { score, gaps } = rec.analysis
                            results.innerHTML = renderCoachAnalysisHtml({ score, gaps })
                            analyzeBtn.textContent = 'Re-analyze'
                          }
                          
                          console.log('aicorgi:tailor:backend-check:restored', { backendJobKey })
                        } else {
                          console.log('aicorgi:tailor:backend-check:not-found', { backendJobKey })
                        }
                      } catch (restoreError) {
                        console.warn('aicorgi:tailor:backend-check:restore-error', restoreError)
                      }
                    }
                  )
                } else {
                  console.log('aicorgi:tailor:backend-check:no-job-id', { jobUrl: rec.jobUrl })
                }
              } catch (fetchError) {
                console.warn('aicorgi:tailor:backend-check:error', fetchError)
              }
            }
          } catch {}

          // Detect saved resume updates from Dashboard and stale analysis
          try {
            chrome.storage.onChanged.addListener((changes, area) => {
              if (area !== 'local') return
              const hasV2 = !!(changes as any)[RESUME_TEXT_KEY]
              const hasV1 = !!(changes as any)[RESUME_TAILOR_KEY]
              if (!hasV2 && !hasV1) return
              const next = hasV2 ? (changes as any)[RESUME_TEXT_KEY]?.newValue : (changes as any)[RESUME_TAILOR_KEY]?.newValue
              savedText = String(next || '')
              const has = savedText.trim().length > 0
              resumeStatus.textContent = has ? 'Resume: Saved' : 'Resume: Not set'
              setProceedState(has)
              analyzeBtn.disabled = !has
              if (rec.contentHash && rec.contentHash.resume && savedText !== rec.contentHash.resume) {
                pdfBtn.disabled = true
                pdfBtn.setAttribute('aria-disabled', 'true')
                pdfBtn.textContent = 'Preview & Download PDF (disabled)'
                pdfBtn.style.background = 'transparent'
                pdfBtn.style.color = 'hsl(24 10% 50%)'
                pdfBtn.style.border = '1px dashed hsl(28 45% 35% / 0.35)'
                pdfBtn.style.cursor = 'not-allowed'
                const staleWarning = results.querySelector('.stale-warning')
                if (!staleWarning && rec.analysis) {
                  const warning = document.createElement('div')
                  warning.className = 'stale-warning'
                  warning.style.padding = '8px'
                  warning.style.background = 'rgba(246,173,85,.10)'
                  warning.style.borderRadius = '8px'
                  warning.style.fontSize = '0.9em'
                  warning.style.color = 'hsl(24 15% 30% / 0.90)'
                  warning.style.marginTop = '8px'
                  warning.innerHTML = '⚠️ <strong>Resume changed.</strong> Click "Re-analyze" to update your tailored version.'
                  results.appendChild(warning)
                }
              }
            })
          } catch {}

          base.descriptionNode = wrapper
        } else if (s === 'S2_STRATEGY') {
          const wrapper = document.createElement('div')
          const direct = document.createElement('div')
          direct.style.marginBottom = '4px'
          direct.style.fontSize = '0.95em'
          if (rec.employeeRange === 'large') direct.textContent = 'This is a large company. Reach out to Hiring Managers and Recruiters.'
          else if (rec.employeeRange === 'small') direct.textContent = 'This is a small team. Reach out to Owners/Founders, C‑level, Managing Partners, or a VP.'
          else if (rec.employeeRange === 'medium' || rec.employeeRange === 'unknown') direct.textContent = 'This is a medium‑sized company. Reach out to C‑level, Managing Partners, VPs, and Recruiters.'
          wrapper.appendChild(direct)
          wrapper.appendChild(renderChipsForS2(rec))
          base.descriptionNode = wrapper
        } else if (s === 'S4_PRIORITIZE') {
          const wrapper = document.createElement('div')
          const p = document.createElement('div')
          p.style.marginBottom = '6px'
          p.style.fontSize = '0.95em'
          p.textContent = 'Work through these quick steps to prioritize outreach:'
          wrapper.appendChild(p)

          const list: Array<{ key: keyof NonNullable<JobCoachRecord['s4Checklist']>; label: string }> = [
            { key: 'foundTwo', label: 'Adjust filters and pick at least two senior profiles' },
            { key: 'sentNotes', label: 'Add them and send a short note (or copy mine)' },
            { key: 'sentRequests', label: 'Confirm you sent the connection requests' }
          ]

          const ensureRec = () => { rec.s4Checklist = rec.s4Checklist || {}; return rec.s4Checklist }
          const isAllChecked = () => {
            const c = rec.s4Checklist || {}
            return !!(c.foundTwo && c.sentNotes && c.sentRequests)
          }

          for (const it of list) {
            const row = document.createElement('div')
            row.className = 'bubble__checkbox'
            const input = document.createElement('input')
            input.type = 'checkbox'
            input.id = `s4-${String(it.key)}`
            input.checked = !!(rec.s4Checklist && (rec.s4Checklist as any)[it.key])
            input.addEventListener('change', async () => {
              const c = ensureRec()
              ;(c as any)[it.key] = input.checked
              await saveRecord(rec)
              try { setBubbleActionDisabled('proceed', !isAllChecked()) } catch {}
            })
            const label = document.createElement('label')
            label.setAttribute('for', input.id)
            label.textContent = it.label
            row.appendChild(input)
            row.appendChild(label)
            wrapper.appendChild(row)
          }

          // Initial gating on render
          setTimeout(() => { try { setBubbleActionDisabled('proceed', !isAllChecked()) } catch {} }, 0)

          base.descriptionNode = wrapper
        } else {
          const custom = buildDescriptionForStep(s, expanded)
          if (custom) base.descriptionNode = custom
        }
      }
      return base
    })

    const node = createTimelineNode(steps, { heading: 'Your plan' })
    const done = steps.filter(s => s.status === 'done').length
    const total = steps.length
    const headerBodyTitle = isCompleted ? `${total}/${total} done — all set` : `${done}/${total} done — next: ${Titles[step]}`
    try { console.log('AICorgi coach:say:header', { isCompleted, done, total, mappedLevel: mapStepsToProbability(Math.min(4, Math.max(0, done))) }) } catch {}

    // Build dog bone hear-back probability indicator to replace header text
    // Mapping: 1→Low, 2–3→Medium, 4→High
    let headerNode: HTMLElement | null = null
    try {
      const level = mapStepsToProbability(Math.min(4, Math.max(0, done)))
      headerNode = createHearBackIndicator(level, done, stepOrder.length, 8)
    } catch {}

    // Inline tertiary action for Step 3 (Company size & who to contact)
    // Show only when Step 3 is completed and user is currently on Step 4
    try {
      if (step === 'S4_PRIORITIZE') {
        // Step numbers shifted with Tailor added: Strategy is now step 4
        const step3Right = node.querySelector('li.timeline__item.status--done[data-step="4"] .timeline__right') as HTMLElement | null
        if (step3Right) {
          const actions = document.createElement('div')
          actions.className = 'timeline__inlineActions'

          const btn = document.createElement('button')
          btn.type = 'button'
          btn.setAttribute('data-action-id', 'reopen-people')
          btn.setAttribute('aria-label', 'Re-open People page')
          btn.textContent = 'Re-open people page'

          const url = rec.peopleUrl || (rec.companySlug ? buildPeopleUrl(rec.companySlug, (rec.keywordSet as any) || 'exec') : null)
          if (url) {
            btn.addEventListener('click', () => { window.open(url, '_blank') })
          } else {
            btn.disabled = true
            btn.title = 'People link unavailable yet'
          }

          actions.appendChild(btn)
          step3Right.appendChild(actions)
        }
      }
    } catch {}

    // Factory to recreate the same coach bubble on reopen
    const reopenFactory = () => {
      ;(async () => {
        try {
          const fresh = (await loadRecord()) || createNewRecord()
          try { console.log('AICorgi coach:reopenFactory:resume', { lastCompletedStep: fresh.lastCompletedStep, status: fresh.currentStatus }) } catch {}
          await resumeFromRecord(fresh)
        } catch {}
      })()
    }

    // Determine if back button should be shown
    const prevStep = getPreviousStepFromCurrent(step)
    const onBack = prevStep ? async () => {
      await goToPreviousStep(step)
    } : undefined

    // When completed, show only extraActions (like View Jobs Applied button), not proceed/abandon buttons
    const actionDefs = isCompleted ? (extraActions || []) : proceedAbandonActions(onProceed, onAbandon, proceedLabel || 'Proceed', 'Abandon', extraActions || [], onBack)
    const actionsForDogSay = actionDefs.map(a => ({ id: a.id, label: a.label, onClick: () => a.onClick() }))
    dogSay(
      { kind: 'custom', node },
      {
        title: rec.jobTitle && rec.companyName ? `${rec.jobTitle} at ${rec.companyName}` : (Titles[step] || 'AICorgi Coach'),
        bodyTitle: headerNode ? undefined : headerBodyTitle,
        bodyTitleNode: headerNode || undefined,
        actions: actionsForDogSay,
        ariaLive: 'polite',
        status,
        snapshotTag: 'coach',
        reopenFactory,
      }
    )
    lastShownCoachKey = computeCoachSelectionKey()
    consentRetryCount = 0
    if (consentRetryId) {
      clearTimeout(consentRetryId)
      consentRetryId = null
    }
  })
}

function computeCoachSelectionKey(): string {
  const sel = hasSelectedJob(document)
  const idPart = sel.jobId ? `jid:${sel.jobId}` : 'jid:none'
  return `${window.location.pathname}${window.location.search}|${idPart}`
}

function abandon(rec: JobCoachRecord, step: CoachStep) {
  rec.currentStatus = 'abandoned'
  rec.abandonedStep = step
  rec.abandonedAt = getNow()
  rec.resumeAvailable = true
}

async function stepConsent(forceRender?: boolean): Promise<void> {
  // Coach initially takes control but may defer based on validation
  setCoachActive(true)
  // Ensure any prior step-specific highlighting is cleared
  disableApplyGlow()
  
  const rec = (await loadRecord()) || createNewRecord()
  // If we already have progress, resume instead of rendering S0 again
  // UNLESS forceRender is true (for back navigation) OR we're navigating back
  if (!forceRender && !isNavigatingBack && rec.lastCompletedStep && rec.lastCompletedStep !== 'S0_CONSENT') {
    await saveRecord(rec)
    return resumeFromRecord(rec)
  }
  await saveRecord(rec)

  // Early guidance: if on Jobs search page with no jobId in URL, show guidance (no buttons)
  // Add a tiny debounce if a left-rail selection exists to allow URL to update.
  const jobIdInfo = getCurrentJobIdFromUrl(document)
  if (isJobsSearchPage() && !jobIdInfo.id) {
    const key = `${window.location.pathname}${window.location.search}`
    const selection = hasSelectedJob(document)
    if (selection.selected) {
      if (guidanceDebounceId) clearTimeout(guidanceDebounceId)
      guidanceDebounceId = setTimeout(() => {
        guidanceDebounceId = null as unknown as number | null
        const again = getCurrentJobIdFromUrl(document)
        if (!again.id && isJobsSearchPage()) {
          if (lastGuidanceKey !== key) {
            console.log('Coach: no jobId in URL → showing guidance (no buttons)')
            dogSay(
              { kind: 'text', text: 'I can\'t find job details on this page. Try selecting a job from the list.' },
              { ariaLive: 'polite', title: 'AICorgi Jobs Assistant', persistAsLast: true, snapshotTag: 'assistant' }
            )
            lastGuidanceKey = key
          }
        }
      }, 250) as unknown as number
      return
    } else {
      if (lastGuidanceKey === key) return
      console.log('Coach: no jobId in URL → showing guidance (no buttons)')
      dogSay(
        { kind: 'text', text: 'I can\'t find job details on this page. Try selecting a job from the list.' },
        { ariaLive: 'polite', title: 'AICorgi Jobs Assistant', persistAsLast: true, snapshotTag: 'assistant' }
      )
      lastGuidanceKey = key
      return
    }
  } else if (jobIdInfo.id) {
    // Clear guidance idempotency once a concrete job id appears
    lastGuidanceKey = null
  }
  // include freshness inline if available
  const f = getCurrentFreshness()
  const greet = 'Hi fren, shall we fetch this jobbo? 🐶'
  const body = greet
  const status = (f?.category === 'fresh' || f?.category === 'slightly-stale' || f?.category === 'stale') ? f!.category : undefined

  console.group('🤖 Coach Job Meta Extraction')
  console.log('Current URL:', window.location.href)
  
  // NEW: Try ID-based extraction with caching first, then fallback to general extraction
  console.log('Job ID info from URL:', jobIdInfo)
  
  let meta: { jobTitle?: string; companyName?: string } = {}
  
  const tryResolve = (): { jobTitle?: string; companyName?: string } => {
    if (jobIdInfo.id) {
      if (lastJobId === jobIdInfo.id && lastJobMeta && isJobMetaValid(lastJobMeta) && !!lastJobMeta.jobTitle) {
        console.log('✅ Using cached job meta:', lastJobMeta)
        return lastJobMeta
      }
      const m = extractJobMetaById(document, jobIdInfo.id)
      // Only cache if we have a title (avoid caching partial left-rail results)
      if (m.jobTitle) {
        lastJobId = jobIdInfo.id
        lastJobMeta = m
        console.log('🔄 Updated cache with new meta (has title):', m)
      } else {
        console.log('⚠️ Not caching incomplete meta (missing title):', m)
      }
      return m
    }
    console.log('❌ No job ID found in URL, skipping ID-based extraction')
    return {}
  }

  // First attempt
  if (jobIdInfo.id) {
    console.log('🔄 Cache miss or invalid, extracting by ID...')
    meta = tryResolve()
  }

  // Retry if invalid: up to 2 more attempts with small delays and a transient observer
  const ensureMeta = async (): Promise<{ jobTitle?: string; companyName?: string }> => {
    if (isJobMetaValid(meta)) return meta

    const detailContainer = document.querySelector('.job-view-layout.jobs-details') || document.querySelector('.jobs-unified-top-card')
    let observer: MutationObserver | null = null

    const wait = (ms: number) => new Promise(res => setTimeout(res, ms))

    for (const delay of [350, 700]) {
      await wait(delay)
      console.log(`⏳ Retry extraction after ${delay}ms`)
      meta = tryResolve()
      if (isJobMetaValid(meta)) break
      if (!observer && detailContainer) {
        observer = new MutationObserver(() => {
          console.log('🔁 Detail container mutated, re-attempting extraction')
          meta = tryResolve()
        })
        observer.observe(detailContainer, { subtree: true, childList: true })
      }
    }
    if (observer) observer.disconnect()
    return meta
  }

  meta = await ensureMeta()
  
  // Fallback to general extraction if ID-based didn't work
  const isIdBasedValid = isJobMetaValid(meta)
  console.log('ID-based extraction valid?', isIdBasedValid, meta)
  
  if (!isIdBasedValid) {
    console.log('🔄 Falling back to general extraction...')
    meta = extractJobMeta(document)
    console.log('General extraction result:', meta)
    // Clear cache since we're using fallback
    lastJobId = null
    lastJobMeta = null
  }
  
  const finalValid = isJobMetaValid(meta)
  console.log('Final meta validation:', finalValid, meta)
  console.groupEnd()
  
  if (meta.jobTitle) rec.jobTitle = meta.jobTitle
  if (meta.companyName) rec.companyName = meta.companyName
  await saveRecord(rec)

  // Validate extraction before proceeding with coaching
  if (!finalValid) {
    console.log('❌ Coach deferring to assistant - insufficient job data')
    setCoachActive(false)
    dogSay(
      {
        kind: 'text',
        text: consentRetryCount < MAX_CONSENT_RETRIES
          ? 'Loading job details…'
          : 'I can see the listing. Click me if the plan does not appear, or pick the job again.',
      },
      { ariaLive: 'polite', title: 'AICorgi Jobs Assistant', persistAsLast: false, snapshotTag: 'assistant' }
    )
    if (consentRetryCount < MAX_CONSENT_RETRIES) {
      consentRetryCount += 1
      if (consentRetryId) clearTimeout(consentRetryId)
      consentRetryId = window.setTimeout(() => { void stepConsent() }, 800) as unknown as number
    }
    return
  }

  const titleStr = meta.jobTitle && meta.companyName ? `${meta.jobTitle} at ${meta.companyName}` : (meta.jobTitle || 'Job details')
  console.log('✅ Coach taking control with title:', titleStr)

  say('S0_CONSENT', body, async () => {
    rec.lastCompletedStep = 'S0_CONSENT'
    await saveRecord(rec)
    stepTailor()
  }, async () => { abandon(rec, 'S0_CONSENT'); await saveRecord(rec); setCoachActive(false) }, status, "Let's go")
}

async function stepApply(): Promise<void> {
  const rec = (await loadRecord()) || createNewRecord()
  const liveMeta = extractJobMeta(document)
  if (liveMeta.jobTitle) rec.jobTitle = liveMeta.jobTitle
  if (liveMeta.companyName) rec.companyName = liveMeta.companyName
  rec.jobUrl = getCurrentJobUrl()
  await saveRecord(rec)

  const checklist = buildApplyCaptureChecklist({
    title: rec.jobTitle,
    company: rec.companyName,
    jobUrl: rec.jobUrl,
    capturedAt: getNow(),
  })
  const capturedLine = checklist
    .filter((row) => row.captured)
    .map((row) => `${row.label}: ${row.value}`)
    .join(' · ')
  const body = capturedLine
    ? `You click LinkedIn Apply. I'll track ${capturedLine}. Confirm only after you submit.`
    : 'You click LinkedIn Apply. Confirm only after you submit — I will capture title and company from this page if they appear.'

  say('S1_APPLY', body, async () => {
    const confirmMeta = extractJobMeta(document)
    if (confirmMeta.jobTitle) rec.jobTitle = confirmMeta.jobTitle
    if (confirmMeta.companyName) rec.companyName = confirmMeta.companyName
    rec.jobUrl = getCurrentJobUrl()
    rec.applied = true
    rec.appliedAt = getNow()
    rec.lastCompletedStep = 'S1_APPLY'
    await saveRecord(rec)
    disableApplyGlow()
    try {
      const jobKey = await DogStateManager.resolveActiveJobKey(document)
      const { id, jobUrl } = resolveJobIdentityForEmit(document, jobKey)
      const meta = id ? extractJobMetaById(document, id) : extractJobMeta(document)
      console.warn('aicorgi:dog:event:prepare', { type: 'step_completed', step: 'S1_APPLY', jobKey, jobId: id, jobUrl, title: meta.jobTitle, company: meta.companyName })
      await emitDogEvent({ type: 'step_completed', jobKey, jobId: id || undefined, jobUrl, title: meta.jobTitle, company: meta.companyName, payload: { step: 'S1_APPLY' } })
      console.warn('aicorgi:dog:event:after', { type: 'step_completed', step: 'S1_APPLY' })
      try { await flushDogEvents() } catch {}
    } catch {}
    stepStrategy()
  }, async () => { abandon(rec, 'S1_APPLY'); await saveRecord(rec); disableApplyGlow() }, undefined, "I've applied", ethicalAssistActions(rec))
  enableApplyGlow()
  const keywords = assistKeywordsFromRecord(rec)
  if (keywords.length > 0) {
    highlightMatchingApplyFields(document, keywords)
  }
}

async function stepTailor(): Promise<void> {
  const rec = (await loadRecord()) || createNewRecord()
  const jd = rec.jobDescription
  const bodyText = jd?.text
    ? "Paste once, then we'll personalize your outreach. I fetched the JD for you."
    : "Paste once, then we'll personalize your outreach."

  const onProceed = async () => {
    try {
      const res = await chrome.storage?.local?.get?.([RESUME_TEXT_KEY, RESUME_TAILOR_KEY])
      const txtV2 = (res || {})[RESUME_TEXT_KEY] as string | undefined
      const txtV1 = (res || {})[RESUME_TAILOR_KEY] as string | undefined
      const txt = (typeof txtV2 === 'string' && txtV2.trim().length > 0) ? txtV2 : txtV1
      const ok = typeof txt === 'string' && txt.trim().length > 0
      if (!ok) {
        try { setBubbleActionDisabled('proceed', true) } catch {}
        return
      }
    } catch {}
    rec.lastCompletedStep = 'S1_TAILOR'
    await saveRecord(rec)
    stepApply()
  }

  say('S1_TAILOR', bodyText, onProceed, async () => { abandon(rec, 'S1_TAILOR'); await saveRecord(rec) }, getCurrentFreshness()?.category as any, 'Save & continue')

  const timelineNode = document.querySelector('[data-step="2"] .timeline-step__content') as HTMLElement | null
  if (timelineNode) {
    const existing = timelineNode.querySelector('.aicorgi-tailor-jd-status') as HTMLElement | null
    const host = existing || document.createElement('div')
    host.className = 'aicorgi-tailor-jd-status'
    host.textContent = jd?.text
      ? 'Job description fetched. I\'ll use it to tailor your outreach.'
      : 'Fetching job description from LinkedIn…'
    host.style.fontSize = '0.92em'
    host.style.lineHeight = '1.5'
    host.style.color = 'hsl(24 15% 30% / 0.85)'
    host.style.background = 'hsl(28 45% 35% / 0.06)'
    host.style.borderRadius = '8px'
    host.style.padding = '8px'
    if (!existing) {
      timelineNode.insertBefore(host, timelineNode.firstChild)
    }
    const fallbackClass = 'aicorgi-tailor-jd-fallback'
    const existingFallback = timelineNode.querySelector(`.${fallbackClass}`) as HTMLElement | null
    if ((!jd || jd.truncated) && !existingFallback) {
      const fallback = document.createElement('div')
      fallback.className = fallbackClass
      fallback.style.fontSize = '0.85em'
      fallback.style.color = 'hsl(24 15% 30% / 0.85)'
      fallback.style.background = 'hsl(28 45% 35% / 0.06)'
      fallback.style.borderRadius = '8px'
      fallback.style.padding = '8px'
      fallback.textContent = jd
        ? 'LinkedIn truncated this description. Expand "Show more" or paste key bullets manually.'
        : "I'm still fetching the job description. If it's hidden, click \"Show more\" on LinkedIn or paste it manually."
      host.insertAdjacentElement('afterend', fallback)
    } else if (jd && !jd.truncated && existingFallback) {
      existingFallback.remove()
    }
  }
}

async function stepStrategy(): Promise<void> {
  // Leaving S1 → ensure glow is removed
  disableApplyGlow()
  const rec = (await loadRecord()) || createNewRecord()
  // Try to read employee range from the jobs page
  console.group('🏢 Coach S2: Strategy (size → targets)')
  const { range, text } = extractEmployeeRangeFromAbout(document)
  console.log('Extractor result:', { range, text })
  rec.employeeRange = range
  rec.employeeCountText = text
  // Try to detect company slug here (merge S3 into S2)
  try {
    let slug: string | null = null
    const a = document.querySelector('a[data-view-name="job-details-about-company-name-link"]') as HTMLAnchorElement | null
    if (a?.getAttribute('href')) slug = extractCompanySlugFromHref(a.getAttribute('href')!)
    if (!slug) {
      const guess = document.querySelector('a[href*="/company/"]') as HTMLAnchorElement | null
      slug = extractCompanySlugFromHref(guess?.getAttribute('href') || '')
    }
    if (slug) rec.companySlug = slug
  } catch {}
  await saveRecord(rec)
  try {
    const jobKey = await DogStateManager.resolveActiveJobKey(document)
    // Dedupe: only emit S2 once per jobKey
    let already = false
    try {
      const state = await DogStateManager.get()
      const coachState: any = (state.jobs?.[jobKey]?.coach as any) || {}
      // Read both legacy flat flag and canonical nested map for back-compat
      already = coachState?.emittedS2 === true || coachState?._emitted?.S2_STRATEGY === true
    } catch {}
    if (!already) {
      const idInfo = getCurrentJobIdFromUrl(document)
      const id = idInfo.id
      const jobUrl = id ? `https://www.linkedin.com/jobs/view/${id}/` : window.location.href
      console.warn('aicorgi:dog:event:prepare', { type: 'step_completed', step: 'S2_STRATEGY', jobKey, jobId: id, jobUrl, employeeRange: rec.employeeRange })
      await emitDogEvent({ type: 'step_completed', jobKey, jobId: id, jobUrl, payload: { step: 'S2_STRATEGY', employeeRange: rec.employeeRange } })
      console.warn('aicorgi:dog:event:after', { type: 'step_completed', step: 'S2_STRATEGY' })
      try {
        const cur = await DogStateManager.get()
        const coach = (cur.jobs?.[jobKey]?.coach || {}) as any
        coach.updatedAt = Date.now()
        // Track dedupe marker in a nested map to avoid type errors
        coach._emitted = { ...(coach._emitted || {}), S2_STRATEGY: true }
        // Also set legacy flat flag for robustness with any older readers
        coach.emittedS2 = true
        await DogStateManager.updateJob(jobKey, { coach })
      } catch {}
    } else {
      // Reduce console noise: log once per jobKey behind debug logger
      try {
        ;(window as any).__s2DedupeLogged = (window as any).__s2DedupeLogged || new Set<string>()
        const logged: Set<string> = (window as any).__s2DedupeLogged
        if (!logged.has(jobKey)) {
          logger.debug('aicorgi:dog:dedupe', { step: 'S2_STRATEGY', jobKey })
          logged.add(jobKey)
        }
      } catch {}
    }
  } catch {}

  const proceedLabel = rec.companySlug
    ? (rec.employeeRange === 'large' ? 'Open People with recruiter/hiring manager titles' : (rec.employeeRange === 'medium' || rec.employeeRange === 'unknown' ? 'Open People with mixed titles' : 'Open People with exec titles'))
    : 'Continue'

  const extraActions = rec.companySlug
    ? []
    : [{ id: 'open-company', label: 'Open company page', onClick: () => {
         const link = document.querySelector('a[href*="/company/"]') as HTMLAnchorElement | null
         if (link) window.open(link.href, '_blank')
       }}]

  say('S2_STRATEGY', 'Targets shift by company size.', async () => {
    rec.keywordSet = (rec.employeeRange === 'large') ? 'recruit' : (rec.employeeRange === 'medium' || rec.employeeRange === 'unknown') ? 'mixed' : 'exec'
    console.log('Keyword set selected:', rec.keywordSet)
    rec.lastCompletedStep = 'S2_STRATEGY'
    if (rec.companySlug) {
      const url = buildPeopleUrl(rec.companySlug, (rec.keywordSet as any) || 'exec')
      console.log('People URL:', url)
      rec.peopleUrl = url
          try {
            // Precreate alias for People URL based on current job
            const jobKey = await DogStateManager.resolveActiveJobKey(document)
            const peopleKey = DogStateManager.computePeopleKey(document)
            if (peopleKey) {
              await DogStateManager.mapPeopleToJob(peopleKey, jobKey)
              try { if ((window as any).__aicorgiDebug || localStorage.getItem('aicorgi_debug') === '1') console.log('🤖 Coach alias.precreate', { peopleKey, jobKey }) } catch {}
            }
          } catch {}
      window.open(url, '_blank')
    }
    await saveRecord(rec)
    console.groupEnd()
    stepPrioritize()
  }, async () => { abandon(rec, 'S2_STRATEGY'); await saveRecord(rec) }, undefined, proceedLabel, extraActions)
}

function buildPeopleUrl(slug: string, keywordSet: 'exec' | 'mixed' | 'recruit' | 'custom' = 'exec'): string {
  const exec = 'owner, founder, cofounder, ceo, cto, president, managing partner, vp'
  const mixed = 'ceo, cto, managing partner, vp, recruiter, talent acquisition'
  const recruit = 'hiring manager, engineering manager, product design manager, recruiter, talent acquisition, technical recruiter, recruiting partner'
  const q = encodeURIComponent(keywordSet === 'exec' ? exec : (keywordSet === 'mixed' ? mixed : recruit))
  return `https://www.linkedin.com/company/${slug}/people/?keywords=${q}`
}

// Removed stepPeople flow; logic folded into stepStrategy().

async function stepPrioritize(): Promise<void> {
  const rec = (await loadRecord()) || createNewRecord()
  const introNote = `Hi there — I just applied for ${rec.jobTitle || 'the role'} at ${rec.companyName || 'your company'}. I build ${'impactful frontends'}. Open to a quick 10‑min chat?`
  // Highlight S4 targets (People card + filters)
  highlightS4Targets()
  // Attempt early company website extraction and persist cross-tab
  try {
    const info = extractCompanyWebsiteInfo(document)
    if (info.domain && !rec.websiteDomain) {
      rec.websiteDomain = info.domain
      await saveRecord(rec)
    }
    const payload: any = {
      websiteUrl: info.websiteUrl || (info.domain ? `https://${info.domain}` : undefined),
      domain: info.domain,
      universalName: info.universalName,
      companyUrn: info.companyUrn,
      source: 'auto',
      fetchedAt: Date.now()
    }
    const updates: Record<string, any> = {}
    const mapByUniversalNameKey = 'li_company_website_by_universalName'
    const mapByCompanyUrnKey = 'li_company_website_by_companyUrn'
    const needUni = !!info.universalName
    const needUrn = !!info.companyUrn
    if (needUni || needUrn) {
      const existing = await chrome.storage?.local?.get?.([mapByUniversalNameKey, mapByCompanyUrnKey])
      if (needUni && info.universalName) {
        const mapUni = (existing?.[mapByUniversalNameKey] as Record<string, any>) || {}
        mapUni[info.universalName] = payload
        updates[mapByUniversalNameKey] = mapUni
      }
      if (needUrn && info.companyUrn) {
        const mapUrn = (existing?.[mapByCompanyUrnKey] as Record<string, any>) || {}
        mapUrn[info.companyUrn] = payload
        updates[mapByCompanyUrnKey] = mapUrn
      }
      if (Object.keys(updates).length) {
        await chrome.storage?.local?.set?.(updates)
      }
    }
  } catch {}
  say('S4_PRIORITIZE', 'Start with the highest title — prioritize key profiles.', async () => {
    try {
      logger.debug('coach:s4:clickDone:beforeSave', {
        lastCompletedStep: rec.lastCompletedStep,
        currentStatus: rec.currentStatus
      })
    } catch {}
    rec.lastCompletedStep = 'S4_PRIORITIZE'
    rec.currentStatus = 'completed'
    await saveRecord(rec)
    try {
      logger.debug('coach:s4:clickDone:afterSave', {
        key: getJobCoachKey(rec.jobUrl),
        lastCompletedStep: rec.lastCompletedStep,
        currentStatus: rec.currentStatus,
        updatedAt: rec.updatedAt
      })
    } catch {}
    clearS4Targets()
    try { markTimelineStepDoneAndCollapse(5) } catch {}
    // Don't hide footer if user has applied - we want to show "View Applications" button
    if (rec.applied !== true) {
      try { hideBubbleFooter() } catch {}
    }
    try { startConfettiCelebration({ durationMs: 800 }) } catch {}
    try { await simulateDogBarkPattern() } catch {}
    try {
      const jobKey = await DogStateManager.resolveActiveJobKey(document)
      const { id, jobUrl } = resolveJobIdentityForEmit(document, jobKey)
      const meta = id ? extractJobMetaById(document, id) : extractJobMeta(document)
      logger.debug('analytics:prepare', { type: 'step_completed', step: 'S4_PRIORITIZE', jobKey, jobId: id, jobUrl, title: meta.jobTitle, company: meta.companyName })
      await emitDogEvent({ type: 'step_completed', jobKey, jobId: id || undefined, jobUrl, title: meta.jobTitle, company: meta.companyName, payload: { step: 'S4_PRIORITIZE' } })
      logger.debug('analytics:prepare', { type: 'job_completed', jobKey, jobId: id, jobUrl })
      await emitDogEvent({ type: 'job_completed', jobKey, jobId: id || undefined, jobUrl, title: meta.jobTitle, company: meta.companyName })
      try {
        logger.debug('analytics:flush:begin')
        await flushDogEvents()
        logger.debug('analytics:flush:requested')
      } catch (e) {
        try { logger.debug('analytics:flush:error', { error: (e as any)?.message || String(e) }) } catch {}
      }
    } catch {}
    // Force immediate UI refresh in this tab; storage listener handles cross-tab
    try {
      await resumeFromRecord(rec)
      logger.debug('coach:s4:resume:state', { currentStatus: rec.currentStatus })
    } catch {}
    setCoachActive(false)
  }, async () => { abandon(rec, 'S4_PRIORITIZE'); await saveRecord(rec) }, undefined, 'Done', [
    { id: 'copy-note', label: 'Copy intro note', onClick: () => {
      try { copyText(introNote) } catch {}
      try {
        setBubbleActionLabel('copy-note', 'Copied!')
        setBubbleActionDisabled('copy-note', true)
        setTimeout(() => {
          try { setBubbleActionLabel('copy-note', 'Copy intro note') } catch {}
          try { setBubbleActionDisabled('copy-note', false) } catch {}
        }, 1500)
      } catch {}
    } }
  ])
}

async function stepEmailScan(): Promise<void> {
  const rec = (await loadRecord()) || createNewRecord()
  // Ensure any S4 highlight is cleared
  clearS4Targets()
  const emails = findEmailsInDocument(document)
  let found = emails
  if (found.length === 0) {
    const more = findEmailsInContactInfo(document)
    found = more
  }
  if (found.length > 0) {
    rec.emailsFound = Array.from(new Set([...(rec.emailsFound || []), ...found]))
  }
    await saveRecord(rec)
    
    // Add View Jobs Applied button if job has been successfully applied
    const extraActions = rec.applied === true
      ? [{
          id: 'view-applications',
          label: 'View Jobs Applied',
          onClick: () => {
            try {
              chrome.runtime.sendMessage({ type: 'OPEN_JOBS_APPLICATIONS_TAB' }, () => {})
            } catch (e) {
              try { console.error('Failed to open applications tab:', e) } catch {}
            }
          }
        }]
      : []
    
    say('S5_EMAIL_SCAN', found.length ? 'Email found. Time to reach out.' : 'No email yet—check Contact info if available.', async () => {
    rec.lastCompletedStep = 'S5_EMAIL_SCAN'
    await saveRecord(rec)
    stepMessage()
  }, async () => { abandon(rec, 'S5_EMAIL_SCAN'); await saveRecord(rec) }, undefined, undefined, extraActions)
}

async function stepMessage(): Promise<void> {
  const rec = (await loadRecord()) || createNewRecord()
  const leader = `Hi ${'{firstName}'} — I saw your work on ${'{initiative}'}. My ${'{skill}'} shipped ${'{result}'}. I applied for ${rec.jobTitle || 'the role'}; would love to contribute to ${'{teamGoal}'}.`
  const recruiter = `Applied for ${rec.jobTitle || 'the role'} — ${'{stack}'}, ${'{impact}'}, ${'{link}'} (sample). Open to a quick screen?`
  say('S6_MESSAGE', 'Personalize in 1–2 lines; copy a ready note.', async () => {
    rec.templatesCopied = Array.from(new Set([...(rec.templatesCopied || []), 'email', 'note']))
    rec.lastCompletedStep = 'S6_MESSAGE'
    await saveRecord(rec)
    stepEmailGuess()
  }, async () => { abandon(rec, 'S6_MESSAGE'); await saveRecord(rec) }, undefined, 'Done', [
    { id: 'copy-leader', label: 'Copy leader note', onClick: () => copyText(leader) },
    { id: 'copy-recruiter', label: 'Copy recruiter note', onClick: () => copyText(recruiter) }
  ])
}

async function stepEmailGuess(): Promise<void> {
  const rec = (await loadRecord()) || createNewRecord()
  // Try to learn company website when on company page
  try {
    const host = extractCompanyWebsiteFromCompanyPage(document)
    if (host) rec.websiteDomain = host
    await saveRecord(rec)
  } catch {}
  say('S7_EMAIL_GUESS', 'No email? I can suggest likely patterns.', async () => {
    rec.emailPatternsTried = Array.from(new Set([...(rec.emailPatternsTried || []), 'firstname@domain', 'firstname.lastname@domain']))
    rec.lastCompletedStep = 'S7_EMAIL_GUESS'
    await saveRecord(rec)
    stepFollowups()
  }, async () => { abandon(rec, 'S7_EMAIL_GUESS'); await saveRecord(rec) })
}

async function stepFollowups(): Promise<void> {
  const rec = (await loadRecord()) || createNewRecord()
  say('S8_FOLLOWUPS', 'Set gentle nudges for Day2/Day4/Day7.', async () => {
    rec.lastCompletedStep = 'S8_FOLLOWUPS'
    rec.currentStatus = 'completed'
    await saveRecord(rec)
    try {
      const jobKey = await DogStateManager.resolveActiveJobKey(document)
      const id = getCurrentJobIdFromUrl(document).id
      const meta = extractJobMeta(document)
      await emitDogEvent({ type: 'job_completed', jobKey, jobId: id, title: meta.jobTitle, company: meta.companyName })
    } catch {}
    setCoachActive(false)
  }, async () => { abandon(rec, 'S8_FOLLOWUPS'); await saveRecord(rec) })
}

export function mountJobsCoach(): void {
  try {
    registerCoachResume(() => {
      void (async () => {
        const rec = (await loadRecord()) || createNewRecord()
        await resumeFromRecord(rec)
      })()
    })
    // NEW: Coach will validate before taking control (moved inside stepConsent)
    // setCoachActive(true) // REMOVED - now conditional in stepConsent

    // Keep freshness computed for S0/S1 copy
    observeJobFreshness(() => { /* no-op, cache updates inside helper */ })

    if (isJobsSearchPage() || isJobsViewPage()) {
      try { console.log('🤖 Coach: mount at Jobs page') } catch {}
      startJobDescriptionWatcher()
      ;(async () => {
        const rec = (await loadRecord()) || createNewRecord()
        await saveRecord(rec)
        await resumeFromRecord(rec)
      })()
      // Observe selection and detail changes to re-run consent when a job becomes selected/rendered
      try {
        let lastKey: string | null = null
        let debounceId: number | null = null
        const debounce = (fn: () => void, ms = 300) => { if (debounceId) clearTimeout(debounceId); debounceId = setTimeout(fn, ms) as unknown as number }

        const triggerIfChanged = (reason: string) => {
          // Skip if we're currently navigating back (prevents mutation observers from overriding back navigation)
          if (isNavigatingBack) {
            return
          }
          const key = computeCoachSelectionKey()
          if (!shouldRecheckCoach(lastKey, key, lastShownCoachKey === key, isBubbleVisible())) {
            return
          }
          if (lastKey !== key) lastShownCoachKey = null
          lastKey = key
          lastJobDescription = null
          scheduleJobDescriptionExtraction(`job-change:${reason}`, 200)
          console.log('🤖 Coach: re-check consent due to', reason, 'key:', key)
          debounce(() => stepConsent(), 300)
        }

        // Left-rail selection mutations
        const listContainer = document.querySelector('.jobs-search__results-list, ul.jobs-search-results__list, .scaffold-layout__list, #main') || document.body
        const listObserver = new MutationObserver((mutations) => {
          for (const m of mutations) {
            if (m.type === 'attributes') {
              const name = (m.attributeName || '').toLowerCase()
              if (name === 'data-selected' || name === 'aria-current' || name === 'class') { triggerIfChanged('left-rail selection change'); break }
            } else if (m.type === 'childList') { triggerIfChanged('left-rail childList change'); break }
          }
        })
        listObserver.observe(listContainer, { subtree: true, attributes: true, attributeFilter: ['data-selected', 'aria-current', 'class'], childList: true })

        // Detail pane mutations
        const detailContainer = document.querySelector('.scaffold-layout__detail, .jobs-search__job-details, .two-pane-serp-page__detail-view, #job-details') || document.body
        const detailObserver = new MutationObserver(() => triggerIfChanged('detail pane mutation'))
        detailObserver.observe(detailContainer, { subtree: true, childList: true })
      } catch {}

      // Live refresh: re-render coach bubble on cross-tab coach state updates
      try {
        let refreshDebounceId: number | null = null
        let lastSeenUpdatedAt: number | null = null
        chrome.storage.onChanged.addListener((changes, area) => {
          if (area !== 'local') return
          const keys = Object.keys(changes)
          const canonicalKey = getJobCoachKey(getCurrentJobUrl())
          const touched = keys.some(k => k === canonicalKey)
          try {
            console.log('AICorgi coach:onChanged:touch', { area, changedKeys: keys, canonicalKey })
            keys.forEach((k) => {
              const ch: any = (changes as any)[k]
              if (ch && k === canonicalKey) {
                console.log('AICorgi coach:onChanged:newVal', { key: k, old: ch.oldValue?.updatedAt, new: ch.newValue?.updatedAt, step: ch.newValue?.lastCompletedStep, status: ch.newValue?.currentStatus })
              }
            })
          } catch {}
          if (!touched) return
          try {
            const ch: any = (changes as any)[canonicalKey]
            const newAt = ch?.newValue?.updatedAt || null
            if (lastSeenUpdatedAt && newAt && newAt <= lastSeenUpdatedAt) {
              console.log('AICorgi coach:onChanged:dedupe', { canonicalKey, newAt, lastSeenUpdatedAt })
              return
            }
            if (newAt) lastSeenUpdatedAt = newAt
          } catch {}
          if (refreshDebounceId) clearTimeout(refreshDebounceId)
          refreshDebounceId = setTimeout(async () => {
            try {
              // Skip resume if we're currently navigating back (prevents storage listener from overriding back navigation)
              if (isNavigatingBack) {
                console.log('AICorgi coach:onChanged:skip resume (isNavigatingBack=true)', { canonicalKey })
                return
              }
              const rec = (await loadRecord()) || createNewRecord()
              try { console.log('AICorgi coach:onChanged:refresh:calling resumeFromRecord', { lastCompletedStep: rec?.lastCompletedStep, status: rec?.currentStatus }) } catch {}
              await resumeFromRecord(rec)
            } catch {}
          }, 500) as unknown as number
        })
        try { console.log('AICorgi coach:onChanged:listener:registered', { page: 'jobs' }) } catch {}
      } catch {}
    } else if (window.location.pathname.includes('/company/') && window.location.pathname.includes('/people')) {
      try { console.log('🤖 Coach: mount at Company People page → resume from S4') } catch {}
      try {
        // Ensure dog scope exists; auto-mount if missing
        const hasHost = !!document.getElementById(COMPANY_DOG_HOST_ID)
        if (!hasHost) {
          console.log('🤖 Coach: no company dog host detected → auto-mounting')
          // Lazy import to avoid circular dependency concerns in bundling
          // Import path is static for Rollup; safe to import at top if needed
          // Using dynamic require-like pattern isn't available; call global if exposed
          try {
            mountCompanyDog()
          } catch (e) { console.warn('Coach: failed to mount CompanyDog (static path)', e) }
        }
      } catch {}
      ;(async () => { const rec = (await loadRecord()) || createNewRecord(); await saveRecord(rec); await resumeFromRecord(rec) })()
      // Register the same onChanged listener for sync while on People pages
      try {
        let refreshDebounceId: number | null = null
        let lastSeenUpdatedAt: number | null = null
        chrome.storage.onChanged.addListener((changes, area) => {
          if (area !== 'local') return
          const keys = Object.keys(changes)
          const canonicalKey = getJobCoachKey(getCurrentJobUrl())
          const touched = keys.some(k => k === canonicalKey)
          try {
            console.log('aicorgi:coach-sync onChanged', { area, keys })
            keys.forEach((k) => {
              const ch: any = (changes as any)[k]
              if (ch && k === canonicalKey) {
                console.log('aicorgi:coach-sync change', { key: k, old: ch.oldValue?.updatedAt, new: ch.newValue?.updatedAt, step: ch.newValue?.lastCompletedStep })
              }
            })
          } catch {}
          if (!touched) return
          try {
            const ch: any = (changes as any)[canonicalKey]
            const newAt = ch?.newValue?.updatedAt || null
            if (lastSeenUpdatedAt && newAt && newAt <= lastSeenUpdatedAt) {
              console.log('aicorgi:coach-sync dedupe', { canonicalKey, newAt, lastSeenUpdatedAt })
              return
            }
            if (newAt) lastSeenUpdatedAt = newAt
          } catch {}
          if (refreshDebounceId) clearTimeout(refreshDebounceId)
          refreshDebounceId = setTimeout(async () => {
            try {
              // Skip resume if we're currently navigating back (prevents storage listener from overriding back navigation)
              if (isNavigatingBack) {
                console.log('aicorgi:coach-sync:skip resume (isNavigatingBack=true)', { canonicalKey })
                return
              }
              const rec = (await loadRecord()) || createNewRecord()
              try { console.log('aicorgi:coach-sync refresh', { lastCompletedStep: rec?.lastCompletedStep, status: rec?.currentStatus }) } catch {}
              await resumeFromRecord(rec)
            } catch {}
          }, 500) as unknown as number
        })
        try { console.log('aicorgi:coach-sync listener:registered', { page: 'people' }) } catch {}
      } catch {}
    } else if (window.location.pathname.includes('/in/')) {
      try { console.log('🤖 Coach: mount at Profile page → coach flow ends at S4') } catch {}
      setCoachActive(false)
    }
  } catch (e) {
    console.warn('AICorgi: Jobs coach failed to mount', e)
  }
}

let jdObserver: MutationObserver | null = null
let lastJobDescription: string | null = null
let jdDebounceId: number | null = null

function scheduleJobDescriptionExtraction(reason: string, delay = 200): void {
  if (jdDebounceId) clearTimeout(jdDebounceId)
  jdDebounceId = window.setTimeout(async () => {
    try {
      const payload = extractLinkedInJobDescription(document)
      const rec = (await loadRecord()) || createNewRecord()
      if (payload && payload.text) {
        if (payload.text !== lastJobDescription) {
          lastJobDescription = payload.text
          rec.jobDescription = payload
          await saveRecord(rec)
          try { console.log('aicorgi:jd:extraction:update', { reason, length: payload.text.length, truncated: payload.truncated }) } catch {}
          await DogStateManager.updateJob(await DogStateManager.resolveActiveJobKey(document), {
            jobDescription: payload
          })
          try { setBubbleActionDisabled('proceed', payload.text.trim().length === 0) } catch {}
        }
      } else {
        lastJobDescription = null
        rec.jobDescription = undefined
        await saveRecord(rec)
        try { console.log('aicorgi:jd:extraction:fallback', { reason }) } catch {}
      }
      // Skip resume if we're currently navigating back (prevents job description extraction from overriding back navigation)
      if (!isNavigatingBack) {
        await resumeFromRecord(rec)
      }
    } catch (error) {
      console.warn('aicorgi:jd:extraction:exception', error)
    }
  }, delay)
}

function startJobDescriptionWatcher(): void {
  try {
    if (jdObserver) jdObserver.disconnect()
    const detail = document.querySelector('.jobs-description__container, .jobs-description__content, .scaffold-layout__detail, .jobs-search__job-details, .two-pane-serp-page__detail-view, #main') || document.body
    scheduleJobDescriptionExtraction('initial', 100)
    jdObserver = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'childList' || m.type === 'attributes') {
          scheduleJobDescriptionExtraction('mutation', 250)
          break
        }
      }
    })
    jdObserver.observe(detail, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'aria-expanded', 'data-test-jobs-description__content', 'data-test-description'] })
  } catch (error) {
    console.warn('aicorgi:jd:watcher:error', error)
  }
}



