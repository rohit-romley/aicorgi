import dogCss from '@/personality/dog/dog.css?inline'
import tokensCss from '@/lib/theme-tokens.css?inline'
import { setDogScope } from '@/personality/dog/scope'
import { dogSay, isBubbleVisible, showLastBubble, reopenHiddenBubble } from '@/personality/dog/bubble'
import { initBark, bark } from '@/personality/dog/audio'
import { emitBarkLines } from '@/personality/dog/bark'
import logger from '@/lib/logger'
import DogStateManager from '@/lib/dog-state'
import { emitDogEvent } from '@/lib/dog-analytics'
import { COMPANY_DOG_HOST_ID, LEGACY_COMPANY_DOG_HOST_ID, replaceDogHost } from '@/lib/dog-hosts'

const HOST_ID = COMPANY_DOG_HOST_ID
let companyDogMounted = false

function dbgGroup(label: string, fn: () => void) {
  try { console.group(label); fn(); console.groupEnd(); } catch { try { fn() } catch {} }
}

function dlog(...args: any[]) {
  try { if ((window as any).__mockaccinoDebug === true || localStorage.getItem('mockaccino_debug') === '1') console.log(...args) } catch {}
}

export function isCompanyPeoplePage(): boolean {
  try {
    const { pathname, search } = window.location
    const ok = pathname.includes('/company/') && pathname.includes('/people')
    dbgGroup('🐶 CompanyDog: page detection', () => {
      dlog('pathname:', pathname)
      dlog('search:', search)
      dlog('detected isCompanyPeoplePage =', ok)
    })
    return ok
  } catch {
    return false
  }
}

export function mountCompanyDog(): void {
  try {
    if (!isCompanyPeoplePage()) return
    logger.log('mockaccino:cdog mount:start', { href: location.href })
    if (companyDogMounted) {
      const existing = document.getElementById(HOST_ID)
      if (existing && existing.shadowRoot) setDogScope(existing.shadowRoot)
      dlog('🐶 CompanyDog: already mounted this session, skipping')
      return
    }

    dbgGroup('🐶 CompanyDog: start mounting', () => {
      const host = replaceDogHost(HOST_ID, [LEGACY_COMPANY_DOG_HOST_ID])
      host.style.position = 'fixed'
      host.style.right = '24px'
      host.style.bottom = '64px'
      host.style.zIndex = '2147483640'
      if (!document.body) { dlog('⚠️ document.body not ready'); return }
      document.body.appendChild(host)
      companyDogMounted = true
      dlog('Inserted host:', !!host)

      const shadow = host.attachShadow({ mode: 'open' })
      setDogScope(shadow)
      dlog('Shadow attached and scope set')
      logger.log('mockaccino:cdog mount:shadow')

      const tokenEl = document.createElement('style')
      tokenEl.textContent = tokensCss
      shadow.appendChild(tokenEl)
      dlog('Tokens CSS injected')
      logger.log('mockaccino:cdog mount:tokensInjected')

      const styleEl = document.createElement('style')
      styleEl.textContent = dogCss
      shadow.appendChild(styleEl)
      dlog('Dog CSS injected')
      logger.log('mockaccino:cdog mount:dogCssInjected')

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
      dlog('Container + corgi appended:', !!shadow.querySelector('#dog-container .corgi'))
      logger.log('mockaccino:cdog mount:containerAppended')

      // Apply global visibility and subscribe for updates
      const setVisible = (visible: boolean) => {
        if (visible) container.removeAttribute('hidden')
        else container.setAttribute('hidden', '')
      }
      ;(async () => {
        try {
          const state = await DogStateManager.get()
          setVisible(!!state.global.visible)
          DogStateManager.subscribe((next) => {
            const before = !container.hasAttribute('hidden')
            setVisible(!!next.global.visible)
            const after = !container.hasAttribute('hidden')
            try { if ((window as any).__mockaccinoDebug || localStorage.getItem('mockaccino_debug') === '1') console.log('🐶 CompanyDog visibility.update', { from: before, to: after }) } catch {}
          })
          // Re-associate this People page to last known job if alias missing
          const peopleKey = DogStateManager.computePeopleKey(document)
          if (peopleKey) {
            const cur = await DogStateManager.get()
            const hasAlias = !!cur.aliases[peopleKey]
            dlog('People alias check', { peopleKey, hasAlias, lastJobKey: cur.lastJobKey })
            if (!hasAlias) {
              // Try alias from lastJobKey
              const lastKey = cur.lastJobKey
              if (lastKey) {
                dlog('Mapping people → last jobKey', { peopleKey, lastKey })
                await DogStateManager.mapPeopleToJob(peopleKey, lastKey)
              } else {
                // Try referrer extraction
                try {
                  const ref = document.referrer || ''
                  let refJobId: string | null = null
                  const mQuery = ref.match(/[?&]currentJobId=(\d+)/)
                  const mPath = ref.match(/\/jobs\/view\/(\d+)/)
                  refJobId = (mQuery && mQuery[1]) || (mPath && mPath[1]) || null
                  if (refJobId) {
                    const jobKey = `li_job:${refJobId}`
                    dlog('Mapping people → referrer jobKey', { peopleKey, jobKey })
                    await DogStateManager.mapPeopleToJob(peopleKey, jobKey)
                    await DogStateManager.setLastJobKey(jobKey)
                  }
                } catch {}
              }
            }
            // Ensure coach (jobs_coach) alias is set for this People URL to the last active job
            try {
              const state2 = await DogStateManager.get()
              const last = state2.lastJobKey
              dlog('Coach alias ensure', { lastJobKey: last })
              if (last && last.startsWith('li_job:')) {
                const jobId = last.split(':')[1]
                if (jobId) {
                  const canonicalCoachKey = `jobs_coach:li_job:${jobId}`
                  const peopleUrl = window.location.pathname + window.location.search
                  const aliasKey = `jobs_coach_alias:${peopleUrl}`
                  const got = await chrome.storage?.local?.get?.([aliasKey])
                  const existing = (got as any)?.[aliasKey]
                  if (!existing) {
                    await chrome.storage?.local?.set?.({ [aliasKey]: canonicalCoachKey } as any)
                    dlog('Coach alias set', { aliasKey, canonicalCoachKey })
                  } else {
                    dlog('Coach alias exists', { aliasKey, canonicalCoachKey: existing })
                  }
                } else {
                  dlog('Coach alias skipped: no jobId parsed from lastJobKey')
                }
              } else {
                dlog('Coach alias skipped: lastJobKey missing or not li_job:*')
              }
            } catch {}
          }
        } catch { setVisible(true) }
      })()

      // Additional probe: log current coach state snapshot on any click (gated by debug)
      try {
        const handler = async () => {
          try {
            const jobKey = await DogStateManager.resolveActiveJobKey(document)
            const cur = await DogStateManager.get()
            const coach = (cur.jobs?.[jobKey]?.coach || {}) as any
            dlog('People page: coach snapshot', { jobKey, coach })
          } catch {}
        }
        document.addEventListener('click', handler, { capture: true } as any)
      } catch {}

      // Neutral greeting; coach will replace with timeline if active
      try {
        dlog('Calling dogSay neutral greeting')
        dogSay(
          { kind: 'text', text: 'On the People page. I can help you continue outreach steps.' },
          { ariaLive: 'polite', title: 'Mockaccino Coach' }
        )
        dlog('dogSay executed')
        ;(async () => {
          try {
            const peopleKey = DogStateManager.computePeopleKey(document)
            const jobKey = await DogStateManager.getMostRecentJobKey()
            if (peopleKey && jobKey) await DogStateManager.mapPeopleToJob(peopleKey, jobKey)
            try { console.warn('mockaccino:dog:event', { type: 'people_page_opened', jobKey }) } catch {}
            await emitDogEvent({ type: 'people_page_opened', jobKey: jobKey || undefined })
          } catch {}
        })()
      } catch (e) { console.error('🐶 CompanyDog: dogSay error', e) }

      // Prime audio on first gesture
      shadow.addEventListener('pointerdown', () => initBark(), { once: true } as any)
      logger.log('mockaccino:cdog prime:pointerdown')

      // Click to bark + reopen last bubble when closed (no-op if already visible)
      corgi.addEventListener('click', (ev) => {
        try { logger.log('mockaccino:cdog click:start') } catch {}
        try {
          const target = ev.target as Element
          if (target && target.closest('.bubble')) { logger.log('mockaccino:cdog click:skip:insideBubble'); return }
        } catch {}
        try {
          logger.log('mockaccino:cdog click:bark:call')
          bark()
          logger.log('mockaccino:cdog barkLines:emit')
          emitBarkLines()
        } catch {}
        const visible = isBubbleVisible()
        try { logger.log('mockaccino:cdog click:bubble', { visible }) } catch {}
        if (visible) return
        try { logger.log('mockaccino:cdog click:reopenHidden:attempt') } catch {}
        if (reopenHiddenBubble()) return
        const reopened = showLastBubble()
        try { logger.log('mockaccino:cdog click:showLastBubble', { reopened }) } catch {}
        if (reopened) return
        // Otherwise, remain silent here; People page will get guidance via coach/neutrals
      })

      const z = getComputedStyle(host).zIndex
      dlog('Mount summary:', { hostExists: !!document.getElementById(HOST_ID), shadowOk: !!shadow, containerOk: !!shadow.querySelector('#dog-container'), zIndex: z })
    })
  } catch (e) {
    console.warn('Mockaccino: Company dog injector error', e)
  }
}


