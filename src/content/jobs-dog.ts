import dogCss from '@/personality/dog/dog.css?inline'
import { setDogScope } from '@/personality/dog/scope'
import tokensCss from '@/lib/theme-tokens.css?inline'
import { dogSay, isBubbleVisible, showLastBubble, reopenHiddenBubble } from '@/personality/dog/bubble'
import { setExpression } from '@/personality/dog/expression'
import { initBark, bark } from '@/personality/dog/audio'
import { emitBarkLines } from '@/personality/dog/bark'
import { parseJobAgeFromText, categorizeJobAge, hasSelectedJob } from '@/lib/linkedin-extraction'
import { findPostedTimeText } from '@/lib/jobs-posted-time'
import { JOBS_COACH_ENABLED } from './runtime-flags'
import { requestCoachResume } from './coach-bridge'
import DogStateManager from '@/lib/dog-state'
import { extractJobMeta, getCurrentJobIdFromUrl } from '@/lib/linkedin-extraction'
import { JOBS_DOG_HOST_ID, LEGACY_JOBS_DOG_HOST_ID, replaceDogHost } from '@/lib/dog-hosts'
// import { emitDogEvent } from '@/lib/dog-analytics'
import logger from '@/lib/logger'
// Coach is disabled; dog relies solely on freshness

const HOST_ID = JOBS_DOG_HOST_ID
let jobsDogMounted = false

export function isJobsSearchPage(): boolean {
  try {
    const { pathname } = window.location
    // Support both legacy and current LinkedIn jobs search paths
    return pathname.includes('/jobs/search-results') || pathname.includes('/jobs/search')
  } catch {
    return false
  }
}

export function isJobsViewPage(): boolean {
  try {
    const { pathname } = window.location
    return pathname.includes('/jobs/view/')
  } catch {
    return false
  }
}

export function mountJobsDog(): void {
  try {
    const onSearch = isJobsSearchPage()
    const onView = isJobsViewPage()
    let ilog = (...args: any[]) => { try { if ((window as any).__mockaccinoDebug || localStorage.getItem('mockaccino_debug') === '1') logger.log('🐶 JDog', ...args) } catch {} }
    logger.log('mockaccino:jdog mount:start', { onSearch, onView, href: location.href })
    if (!onSearch && !onView) return
    if (jobsDogMounted) {
      const existing = document.getElementById(HOST_ID)
      if (existing && existing.shadowRoot) setDogScope(existing.shadowRoot)
      return
    }

    const host = replaceDogHost(HOST_ID, [LEGACY_JOBS_DOG_HOST_ID])
    host.style.position = 'fixed'
    host.style.right = '24px'
    host.style.bottom = '64px'
    host.style.zIndex = '2147483640'
    document.body.appendChild(host)
    jobsDogMounted = true

    const shadow = host.attachShadow({ mode: 'open' })
    setDogScope(shadow)
    const instanceId = Math.random().toString(36).slice(2, 6).toUpperCase()
    ilog = (...args: any[]) => { try { if ((window as any).__mockaccinoDebug || localStorage.getItem('mockaccino_debug') === '1') logger.log(`🐶 JDog#${instanceId}`, ...args) } catch {} }
    logger.log('mockaccino:jdog mount:shadow', { instanceId })
    ;(window as any).__mockaccinoDumpDog = async () => { try { const s = await DogStateManager.get(); logger.log({ dogState: s, now: Date.now() }) } catch (e) { logger.log('dumpDog error', e) } }
    ;(window as any).__mockaccinoSetVisible = async (v: boolean) => { try { await DogStateManager.setVisible(!!v); logger.log('setVisible ok', v) } catch (e) { logger.log('setVisible error', e) } }

    // Inject tokens first so variables exist for all subsequent styles
    const tokenEl = document.createElement('style')
    tokenEl.textContent = tokensCss
    shadow.appendChild(tokenEl)
    logger.log('mockaccino:jdog mount:tokensInjected')

    const styleEl = document.createElement('style')
    styleEl.textContent = dogCss
    shadow.appendChild(styleEl)
    logger.log('mockaccino:jdog mount:dogCssInjected')

    const container = document.createElement('div')
    container.id = 'dog-container'
    container.className = 'container container--dock-br'

    const corgi = document.createElement('div')
    corgi.className = 'corgi corgi--small corgi--happy corgi--left'
    corgi.setAttribute('data-expression', 'happy')
    corgi.innerHTML = `
      <div class="head">
        <div class="ear ear--r"></div>
        <div class="ear ear--l"></div>
        <div class="eye eye--left"></div>
        <div class="eye eye--right"></div>
        <div class="brow brow--left"></div>
        <div class="brow brow--right"></div>
        <div class="face">
          <div class="face__white">
            <div class=" face__orange face__orange--l"></div>
            <div class=" face__orange face__orange--r"></div>
          </div>
        </div>
        <div class="face__curve"></div>
        <div class="mouth">
          <div class="nose"></div>
          <div class="mouth__left">
            <div class="mouth__left--round"></div>
            <div class="mouth__left--sharp"></div>
          </div>
          <div class="lowerjaw">
            <div class="lips"></div>
            <div class="tongue test"></div>
          </div>
          <div class="snout"></div>
        </div>
      </div>
      <div class="neck__back"></div>
      <div class="neck__front"></div>
      <div class="body"><div class="body__chest"></div></div>
      <div class="foot foot__left foot__front foot__1"></div>
      <div class="foot foot__right foot__front foot__2"></div>
      <div class="foot foot__left foot__back foot__3"></div>
      <div class="foot foot__right foot__back foot__4"></div>
      <div class="tail test"></div>
    `
    container.appendChild(corgi)
    shadow.appendChild(container)
    logger.log('mockaccino:jdog mount:containerAppended')

    // Debounced updater to read current job posted time and speak status
    let lastSpokenForUrl: string | null = null
    let debounceId: number | null = null

    const findPostedText = (): string | null => {
      try {
        const selection = hasSelectedJob(document)
        logger.group('🐶 Dog: findPostedText')
        logger.log('URL:', window.location.href)
        logger.log('Selected by URL?', !!selection.jobId, 'jobId:', selection.jobId)
        const result = findPostedTimeText(document, selection.jobId)
        if (result) return result
      } catch {}
      logger.groupEnd()
      return null
    }

    const getSelectionSignature = (): string => {
      try {
        const selected = document.querySelector('[data-selected="true"], li[aria-current="true"], .jobs-search-results__list-item--active, .jobs-search-results__list-item--selected') as HTMLElement | null
        if (!selected) return ''
        const id = selected.getAttribute('data-occludable-job-id')
          || selected.getAttribute('data-job-id')
          || selected.getAttribute('data-id')
          || selected.querySelector?.('[data-job-id]')?.getAttribute('data-job-id')
        if (id) return `id:${id}`
        const title = selected.querySelector?.('a.job-card-container__link, a[href*="/jobs/view/"]')?.textContent?.trim()
        if (title) return `title:${title}`
        const txt = (selected.textContent || '').trim().slice(0, 140)
        return `txt:${txt}`
      } catch { return '' }
    }

    // Retry handling for selected-but-no-raw cases
    let retryId: number | null = null
    let retryCount = 0
    const MAX_RETRY = 6
    const RETRY_DELAY = 600
    const resetRetry = () => { if (retryId) { clearTimeout(retryId); retryId = null }; retryCount = 0 }
    const scheduleRetry = () => {
      if (retryCount >= MAX_RETRY) return
      if (retryId) clearTimeout(retryId)
      retryCount++
      retryId = setTimeout(speakForCurrentJob, RETRY_DELAY) as unknown as number
    }

    const shouldShowAssistantMessage = (): boolean => {
      const raw = findPostedText()
      const sel = hasSelectedJob(document)
      return !raw && !sel.selected
    }

    const speakForCurrentJob = async () => {
      if (JOBS_COACH_ENABLED) { try { logger.log('mockaccino:jdog freshness:retired') } catch {}; return }
      const sel = hasSelectedJob(document)
      const jobKey = await DogStateManager.resolveActiveJobKey(document)
      const urlKey = jobKey + '|' + (sel.jobId ? `jid:${sel.jobId}` : getSelectionSignature())
      if (lastSpokenForUrl === urlKey) { ilog('speak.skipped', { reason: 'dedupe', urlKey }); return }
      const raw = findPostedText()
      
      logger.group('🐶 Dog: speakForCurrentJob')
      logger.log('Computed raw posted text:', raw)
      if (!raw) {
        // Handle no job found case
        const selInfo = hasSelectedJob(document)
        logger.log('No raw; hasSelection?', selInfo.selected)
        if (!selInfo.selected) {
          dogSay(
            { kind: 'text', text: 'I can\'t find job details on this page. Try selecting a job from the list.' },
            { ariaLive: 'polite', title: 'Mockaccino Jobs Assistant' }
          )
          lastSpokenForUrl = urlKey
          resetRetry()
        } else {
          // Selected by URL/left-rail but details not resolved yet → transient loading
          dogSay(
            { kind: 'text', text: 'Loading job details…' },
            { ariaLive: 'polite', title: 'Mockaccino Jobs Assistant' }
          )
          // Do NOT cache urlKey for loading; allow retries
          if (retryCount < MAX_RETRY) {
            scheduleRetry()
          } else {
            dogSay(
              { kind: 'text', text: 'Job selected, but LinkedIn hasn\'t exposed posted time yet. I\'ll keep watching…' },
              { ariaLive: 'polite', title: 'Mockaccino Jobs Assistant' }
            )
            // Cache once we fall back to neutral so we don't spam; mutations will reset
            lastSpokenForUrl = urlKey
          }
        }
        logger.groupEnd(); return
      }
      const parsed = parseJobAgeFromText(raw)
      const category = categorizeJobAge(parsed?.ageHours, parsed?.raw)
      ilog('freshness', { parsed, category })
      if (category === 'unknown') return

      // Freshness bubble retired; coach owns user guidance
      try { logger.log('mockaccino:jdog freshness:retired:skip-bubble', { category }) } catch {}
      lastSpokenForUrl = urlKey
      resetRetry()
      ilog('state.persist', { jobKey, lastSpokenKey: urlKey })
      try {
        const meta = extractJobMeta(document)
        await DogStateManager.updateJob(jobKey, {
          jobKey,
          jobUrl: window.location.pathname + window.location.search,
          jobId: getCurrentJobIdFromUrl(document).id,
          title: meta.jobTitle,
          company: meta.companyName,
          postedText: parsed?.raw,
          freshnessCategory: category,
          lastSpokenKey: urlKey,
          lastSpokenAt: Date.now()
        })
        // freshness_seen event retired
      } catch {}
      logger.groupEnd()
    }

    const scheduleSpeak = () => {
      if (JOBS_COACH_ENABLED) return
      if (debounceId) clearTimeout(debounceId)
      // Keep debounce aligned with tests; coach listener will re-trigger after deferral
      debounceId = setTimeout(speakForCurrentJob, 800) as unknown as number
    }

    // No product login. Coach owns guidance on this page.

    // Optional show/hide toggle for Jobs page
    const toggle = document.createElement('button')
    toggle.type = 'button'
    toggle.className = 'dog-toggle'
    toggle.setAttribute('aria-controls', 'dog-container')
    toggle.setAttribute('role', 'switch')
    toggle.setAttribute('aria-checked', 'true')
    toggle.setAttribute('aria-label', 'Toggle dog visibility')
    toggle.textContent = ''
    shadow.appendChild(toggle)

    const updateToggleUI = (isVisible: boolean) => {
      toggle.setAttribute('aria-checked', isVisible ? 'true' : 'false')
    }

    const setVisible = (visible: boolean) => {
      if (visible) {
        container.removeAttribute('hidden')
      } else {
        container.setAttribute('hidden', '')
      }
      updateToggleUI(visible)
    }

    // Load persisted visibility (default true), rehydrate from state, and subscribe for cross-tab updates
    ;(async () => {
      try {
        const state = await DogStateManager.get()
        setVisible(!!state.global.visible)
        // Rehydrate using current job key to avoid duplicate speak after reload
        const jobKey = await DogStateManager.resolveActiveJobKey(document)
        const job = state.jobs[jobKey]
        if (job?.lastSpokenKey) {
          lastSpokenForUrl = job.lastSpokenKey
        }
        // Track last active job
        await DogStateManager.setLastJobKey(jobKey)
        // Subscribe to state changes
        DogStateManager.subscribe((next) => {
          const before = !container.hasAttribute('hidden')
          setVisible(!!next.global.visible)
          const after = !container.hasAttribute('hidden')
          if (before !== after) ilog('visibility.update', { from: before, to: after })
        })
      } catch {
        setVisible(true)
      }
    })()

    toggle.addEventListener('click', async () => {
      const isHidden = container.hasAttribute('hidden')
      ilog('toggle.click', { nextVisible: isHidden })
      setVisible(isHidden)
      try {
        await DogStateManager.setVisible(isHidden)
        ilog('toggle.state.write.ok')
      } catch {}
    })

    // Prime audio on first gesture
    shadow.addEventListener('pointerdown', () => { try { logger.log('mockaccino:jdog prime:pointerdown') } catch {}; initBark() }, { once: true } as any)

    corgi.addEventListener('click', (ev) => {
      try { logger.log('mockaccino:jdog click:start') } catch {}
      try {
        const target = ev.target as Element
        if (target && target.closest('.bubble')) { logger.log('mockaccino:jdog click:skip:insideBubble'); return }
      } catch {}
      try { logger.log('mockaccino:jdog click:bark:call') } catch {}
      bark()
      try { logger.log('mockaccino:jdog barkLines:emit') } catch {}
      emitBarkLines()

      // If a bubble is already visible, no-op per requirement
      const visible = isBubbleVisible()
      try { logger.log('mockaccino:jdog click:bubble', { visible }) } catch {}
      if (visible) return

      // Try to reopen a hidden bubble first (soft hide)
      try { logger.log('mockaccino:jdog click:reopenHidden:attempt') } catch {}
      if (reopenHiddenBubble()) return

      // Try to reopen the last bubble if available
      const reopened = showLastBubble()
      try { logger.log('mockaccino:jdog click:showLastBubble', { reopened }) } catch {}
      if (reopened) return

      // Under coach, reopen or start the plan instead of the old assistant fallback
      if (JOBS_COACH_ENABLED) {
        try { logger.log('mockaccino:jdog click:resume-coach') } catch {}
        requestCoachResume()
        return
      }

      // Otherwise only show assistant message if no job info found (do not persist as last)
      if (shouldShowAssistantMessage()) {
        try { logger.log('mockaccino:jdog click:fallback:assistant') } catch {}
        dogSay(
          { kind: 'text', text: 'I can\'t find job details on this page. Try selecting a job from the list.' },
          { ariaLive: 'polite', title: 'Mockaccino Jobs Assistant', persistAsLast: false, snapshotTag: 'assistant' }
        )
      }
      // If job found, let existing freshness coaching handle it via scheduleSpeak
    })

    setExpression('happy')

    // Initial and SPA navigation updates for freshness coaching
    scheduleSpeak()
    let lastUrl = window.location.href
    setInterval(() => {
      const now = window.location.href
      if (now !== lastUrl) {
        lastUrl = now
        lastSpokenForUrl = null
        resetRetry()
        scheduleSpeak()
      }
    }, 800)

    // Observe selection changes in the left rail (search results) to refresh freshness on selection
    try {
      const listContainer = document.querySelector('.jobs-search__results-list, ul.jobs-search-results__list, .scaffold-layout__list, #main') || document.body
      const observer = new MutationObserver((mutations) => {
        for (const m of mutations) {
          if (m.type === 'attributes') {
            const name = (m.attributeName || '').toLowerCase()
            if (name === 'data-selected' || name === 'aria-current' || name === 'class') {
              lastSpokenForUrl = null
              resetRetry()
              scheduleSpeak()
              break
            }
          } else if (m.type === 'childList') {
            lastSpokenForUrl = null
            resetRetry()
            scheduleSpeak()
            break
          }
        }
      })
      observer.observe(listContainer, { subtree: true, attributes: true, attributeFilter: ['data-selected', 'aria-current', 'class'], childList: true })
    } catch {}

    // Observe the detail pane for late loads/updates
    try {
      const detailContainer = document.querySelector('.scaffold-layout__detail, .jobs-search__job-details, .two-pane-serp-page__detail-view, #job-details') || document.body
      const detailObserver = new MutationObserver(() => {
        lastSpokenForUrl = null
        resetRetry()
        scheduleSpeak()
      })
      detailObserver.observe(detailContainer, { subtree: true, childList: true })
    } catch {}
  } catch (e) {
    // fail-safe: do not crash the page
    console.warn('Mockaccino: Failed to mount jobs dog', e)
  }
}


