// Speech/Thought Bubble API for the corgi rendered inside a ShadowRoot.
// This is adapted from the standalone Lottie-dog repo to work within
// our extension by scoping DOM queries via the shadow root.

import { COMPANY_DOG_HOST_ID, JOBS_DOG_HOST_ID } from '@/lib/dog-hosts'
import { isAssignableResourceUrl } from '@/lib/extension-url'
import { q, setDogScope } from './scope'
import logger from '@/lib/logger'

export type BubbleContent =
  | { kind: 'text'; text: string }
  | { kind: 'image'; src: string; alt: string; width?: number; height?: number }
  | { kind: 'custom'; node: Node }

export interface BubbleAction {
  id: string
  label: string
  onClick: (event: MouseEvent) => void
  disabled?: boolean
}

export interface BubbleCheckbox {
  id: string
  label: string
  checked?: boolean
  onChange?: (checked: boolean) => void
}

export interface DogSayOptions {
  actions?: BubbleAction[]
  checkboxes?: BubbleCheckbox[]
  timeoutMs?: number
  ariaLive?: 'off' | 'polite' | 'assertive'
  replaceIfVisible?: boolean
  title?: string
  bodyTitle?: string
  // Optional pre-built node to render as the body title (e.g., progress indicator)
  bodyTitleNode?: HTMLElement
  // Optional status to style the bubble via data attribute
  // Used for job freshness coaching: 'fresh' | 'slightly-stale' | 'stale'
  status?: 'fresh' | 'slightly-stale' | 'stale'
  // If false, do not persist this bubble as the "last" snapshot (e.g., assistant fallbacks)
  persistAsLast?: boolean
  // Optional tag to differentiate sources; 'coach' snapshots can be preferred for reopen
  snapshotTag?: 'coach' | 'assistant' | 'general' | 'login-cta'
  // Optional factory to recreate the bubble when content is non-serializable (e.g., custom node)
  reopenFactory?: () => void
}

interface PendingItem {
  content: BubbleContent
  options: DogSayOptions
}

let currentBubbleElement: HTMLElement | null = null
let currentHideTimerId: number | null = null
const pendingQueue: PendingItem[] = []

// Keep a lightweight snapshot of the last bubble that was shown so we can
// re-open it later on click. Do NOT serialize functions (actions/checkboxes).
type SaveableBubbleContent =
  | { kind: 'text'; text: string }
  | { kind: 'image'; src: string; alt: string; width?: number; height?: number }

type SaveableDogSayOptions = Pick<DogSayOptions,
  'timeoutMs' | 'ariaLive' | 'title' | 'bodyTitle' | 'status' | 'snapshotTag'
>

let lastBubbleSnapshot: { content: SaveableBubbleContent; options: SaveableDogSayOptions } | null = null
let lastCoachSnapshot: { content: SaveableBubbleContent; options: SaveableDogSayOptions } | null = null
let lastCoachReopener: (() => void) | null = null
let currentShownMeta: { title?: string; tag?: 'coach' | 'assistant' | 'general' | 'login-cta' } | null = null

// Lightweight registry of current footer action buttons by id
const currentFooterButtons: Map<string, HTMLButtonElement> = new Map()

const TARGET_BUBBLE_WIDTH_PX = 640
const MIN_LAYOUT_WIDTH_PX = 240
const VIEWPORT_TOP_MARGIN_PX = 8
const HEIGHT_MULTIPLIER = 2.2
const VIEWPORT_RATIO = 0.6
const MIN_AVAILABLE_HEIGHT_PX = 80

function getBubbleScale(bubble: HTMLElement): number {
  try {
    const cs = window.getComputedStyle(bubble)
    const raw = cs.getPropertyValue('--bubble-scale').trim()
    const parsed = parseFloat(raw)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1
  } catch {
    return 1
  }
}

function applyConstantWidth(bubble: HTMLElement): void {
  const scale = getBubbleScale(bubble)
  const layoutWidth = Math.max(MIN_LAYOUT_WIDTH_PX, Math.round(TARGET_BUBBLE_WIDTH_PX / scale))
  bubble.style.setProperty('--bubble-layout-width', `${layoutWidth}px`)
}

function applyVerticalMaxHeight(bubble: HTMLElement): void {
  const head = getCorgiHeadElement()
  if (!head) return
  const body = bubble.querySelector('.bubble__body') as HTMLElement | null
  if (!body) return
  try {
    const headRect = head.getBoundingClientRect()
    let netScale = 1
    try {
      const rect = bubble.getBoundingClientRect()
      const ow = bubble.offsetWidth || 1
      netScale = rect.width / ow
      if (!Number.isFinite(netScale) || netScale <= 0) netScale = 1
    } catch {
      netScale = getBubbleScale(bubble) || 1
    }
    const availableVisualPxBase = Math.max(
      MIN_AVAILABLE_HEIGHT_PX,
      Math.floor(headRect.top - VIEWPORT_TOP_MARGIN_PX)
    )
    const visualCapPx = Math.min(
      Math.floor(window.innerHeight * VIEWPORT_RATIO),
      Math.floor(availableVisualPxBase * HEIGHT_MULTIPLIER)
    )
    const availableLayoutPx = Math.floor(visualCapPx / (netScale || 1))

    const header = bubble.querySelector('.bubble__header') as HTMLElement | null
    const footer = bubble.querySelector('.bubble__footer') as HTMLElement | null
    const headerH = header?.offsetHeight ?? 0
    const footerH = footer?.offsetHeight ?? 0
    const internalPadding = 4

    const bodyMax = Math.max(
      MIN_AVAILABLE_HEIGHT_PX,
      availableLayoutPx - headerH - footerH - internalPadding
    )
    body.style.maxHeight = `${bodyMax}px`
    body.style.minHeight = ''
    body.style.overflowY = 'auto'
    bubble.style.maxHeight = ''
    bubble.style.overflowY = ''
  } catch {}
}

function recalcBubbleDimensions(b: HTMLElement): void {
  applyConstantWidth(b)
  applyVerticalMaxHeight(b)
}

function recoverDogScope(): void {
  const host = document.getElementById(JOBS_DOG_HOST_ID)
    || document.getElementById(COMPANY_DOG_HOST_ID)
  const root = host && host.shadowRoot
  if (root) setDogScope(root)
}

function getCorgiHeadElement(): HTMLElement | null {
  const existing = q('.corgi .head')
  if (existing) return existing
  recoverDogScope()
  return q('.corgi .head')
}

function clearHideTimer(): void {
  if (currentHideTimerId !== null) {
    try { logger.log('aicorgi:bubble hide:timer:clear', { id: currentHideTimerId }) } catch {}
    clearTimeout(currentHideTimerId)
    currentHideTimerId = null
  }
}

function createBubbleElement(): HTMLElement {
  const bubble = document.createElement('div')
  bubble.className = 'bubble'
  bubble.setAttribute('role', 'group')
  bubble.setAttribute('aria-label', 'Dog says')
  bubble.setAttribute('data-anchor', 'head-top')

  // Ensure theme tokens exist within the ShadowRoot by copying from document root
  try {
    const docStyle = window.getComputedStyle(document.documentElement)
    const host = q('.corgi') as HTMLElement | null
    const keys = ['--ui-success','--ui-error','--clean-white','--clean-green-primary','--coffee-interactive-focus']
    if (host) {
      for (const k of keys) {
        const v = docStyle.getPropertyValue(k)
        if (v && v.trim().length > 0) {
          host.style.setProperty(k, v.trim())
        }
      }
    }
  } catch {}

  const header = document.createElement('div')
  header.className = 'bubble__header'

  const close = document.createElement('button')
  close.type = 'button'
  close.className = 'bubble__close'
  close.setAttribute('aria-label', 'Close')
  close.textContent = '×'
  close.addEventListener('click', (ev) => {
    try { ev.stopPropagation() } catch {}
    try {
      if (currentBubbleElement) {
        currentBubbleElement.setAttribute('hidden', '')
        currentBubbleElement.setAttribute('data-hidden', '1')
        const header = currentBubbleElement.querySelector('.bubble__title') as HTMLElement | null
        const t = currentShownMeta?.title || header?.textContent || undefined
        const tag = currentShownMeta?.tag || 'general'
        logger.log('aicorgi:bubble close:hidden', { title: t, tag })
      }
    } catch {}
  })
  header.appendChild(close)
  bubble.appendChild(header)

  const body = document.createElement('div')
  body.className = 'bubble__body bubble__content'
  bubble.appendChild(body)

  const tail = document.createElement('div')
  tail.className = 'bubble__tail'
  bubble.appendChild(tail)

  // Prevent bubble clicks from bubbling up to the corgi click handler
  try {
    bubble.addEventListener('click', (ev) => {
      try { ev.stopPropagation() } catch {}
      try { (ev as any).stopImmediatePropagation?.() } catch {}
      try { logger.log('aicorgi:bubble click:stop') } catch {}
    })
  } catch {}

  return bubble
}

function renderBubbleContents(bubble: HTMLElement, contentSpec: BubbleContent, options: DogSayOptions): void {
  const header = bubble.querySelector('.bubble__header') as HTMLElement | null
  if (!header) return

  const existingTitle = header.querySelector('.bubble__title') as HTMLElement | null
  if (options && options.title) {
    const titleText = options.title
    let titleEl = existingTitle
    if (!titleEl) {
      titleEl = document.createElement('span')
      titleEl.className = 'bubble__title'
      titleEl.id = 'bubble-title'
      const closeBtn = header.querySelector('.bubble__close')
      if (closeBtn && closeBtn.parentElement === header) {
        header.insertBefore(titleEl, closeBtn)
      } else {
        header.appendChild(titleEl)
      }
    }
    titleEl.textContent = titleText
    bubble.removeAttribute('aria-label')
    bubble.setAttribute('aria-labelledby', titleEl.id)
  } else if (existingTitle) {
    existingTitle.remove()
    bubble.removeAttribute('aria-labelledby')
    if (!bubble.hasAttribute('aria-label')) {
      bubble.setAttribute('aria-label', 'Dog says')
    }
  }

  const content = bubble.querySelector('.bubble__body') as HTMLElement | null
  if (!content) return
  content.innerHTML = ''

  const ariaLive = options.ariaLive ?? 'polite'
  content.setAttribute('aria-live', ariaLive)

  if (options.bodyTitleNode) {
    const wrapper = document.createElement('div')
    wrapper.className = 'bubble__bodyTitle'
    wrapper.setAttribute('role', 'heading')
    wrapper.setAttribute('aria-level', '3')
    wrapper.appendChild(options.bodyTitleNode)
    content.appendChild(wrapper)
  } else if (options.bodyTitle) {
    const bodyTitle = document.createElement('div')
    bodyTitle.className = 'bubble__bodyTitle'
    bodyTitle.setAttribute('role', 'heading')
    bodyTitle.setAttribute('aria-level', '3')
    bodyTitle.textContent = options.bodyTitle
    content.appendChild(bodyTitle)
  }

  if (contentSpec.kind === 'text') {
    const textNode = document.createTextNode(contentSpec.text)
    content.appendChild(textNode)
  } else if (contentSpec.kind === 'image') {
    const img = document.createElement('img')
    if (isAssignableResourceUrl(contentSpec.src)) img.src = contentSpec.src
    img.alt = contentSpec.alt
    if (contentSpec.width) img.width = contentSpec.width
    if (contentSpec.height) img.height = contentSpec.height
    content.appendChild(img)
  } else if (contentSpec.kind === 'custom') {
    content.appendChild(contentSpec.node)
  }

  if (options.checkboxes && options.checkboxes.length > 0) {
    for (const checkbox of options.checkboxes) {
      const input = document.createElement('input')
      input.type = 'checkbox'
      input.id = `bubble-checkbox-${checkbox.id}`
      input.checked = !!checkbox.checked
      input.addEventListener('change', () => {
        checkbox.onChange?.(input.checked)
      })

      const label = document.createElement('label')
      label.setAttribute('for', input.id)
      label.textContent = checkbox.label

      const row = document.createElement('div')
      row.className = 'bubble__checkbox'
      row.appendChild(input)
      row.appendChild(label)
      content.appendChild(row)
    }
  }

  const existingFooter = bubble.querySelector('.bubble__footer') as HTMLElement | null
  if (options.actions && options.actions.length > 0) {
    const footer = existingFooter ?? (() => {
      const f = document.createElement('div')
      f.className = 'bubble__footer'
      const a = document.createElement('div')
      a.className = 'bubble__actions'
      f.appendChild(a)
      const tail = bubble.querySelector('.bubble__tail')
      if (tail && tail.parentElement === bubble) {
        bubble.insertBefore(f, tail)
      } else {
        bubble.appendChild(f)
      }
      return f
    })()
    const actions = footer.querySelector('.bubble__actions') as HTMLElement
    actions.innerHTML = ''
    currentFooterButtons.clear()
    for (const action of options.actions) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.textContent = action.label
      btn.setAttribute('data-action-id', action.id)
      btn.addEventListener('click', (ev) => action.onClick(ev))
      if (action.disabled) {
        try { btn.disabled = true } catch {}
        try { btn.setAttribute('aria-disabled', 'true') } catch {}
      }
      actions.appendChild(btn)
      currentFooterButtons.set(action.id, btn)
    }
  } else if (existingFooter) {
    existingFooter.remove()
  }
}

function ensureBubble(): HTMLElement | null {
  let bubble = currentBubbleElement
  if (bubble && bubble.isConnected) {
    try { logger.log('aicorgi:bubble ensure:reuse') } catch {}
    return bubble
  }

  const head = getCorgiHeadElement()
  if (!head) {
    try {
      const cntCorgi = document.querySelectorAll('.corgi').length
      const cntHead = document.querySelectorAll('.corgi .head').length
      logger.warn('aicorgi:bubble ensure:missingHead', { cntCorgi, cntHead })
    } catch {}
    return null
  }

  bubble = createBubbleElement()
  head.appendChild(bubble)
  try { logger.log('aicorgi:bubble ensure:create:done') } catch {}
  ;(bubble.style as any).setProperty?.('--bubble-offset-x', '56px')
  bubble.removeAttribute('aria-hidden')
  currentBubbleElement = bubble
  return bubble
}

function toSaveableSnapshot(content: BubbleContent, options: DogSayOptions): { content: SaveableBubbleContent; options: SaveableDogSayOptions } | null {
  try {
    if (content?.kind === 'text') {
      return { content: { kind: 'text', text: content.text }, options: {
        timeoutMs: options.timeoutMs,
        ariaLive: options.ariaLive,
        title: options.title,
        bodyTitle: options.bodyTitle,
        status: options.status
      } }
    }
    if (content?.kind === 'image') {
      return { content: {
        kind: 'image',
        src: content.src,
        alt: content.alt,
        width: content.width,
        height: content.height
      }, options: {
        timeoutMs: options.timeoutMs,
        ariaLive: options.ariaLive,
        title: options.title,
        bodyTitle: options.bodyTitle,
        status: options.status
      } }
    }
  } catch {}
  return null
}

export function dogSay(content: BubbleContent, options: DogSayOptions = {}): void {
  const lock = (window as any).__aicorgiBubbleLock
  if (lock && options.snapshotTag !== 'login-cta') return
  const replaceIfVisible = options.replaceIfVisible !== false

  if (currentBubbleElement && currentBubbleElement.isConnected && !replaceIfVisible) {
    try { logger.log('aicorgi:bubble show:queued', { hasPending: pendingQueue.length }) } catch {}
    pendingQueue.push({ content, options })
    return
  }

  const bubble = ensureBubble()
  if (!bubble) return

  renderBubbleContents(bubble, content, options)

  // Save snapshot for later reopen if content is serializable
  const snap = toSaveableSnapshot(content, options)
  if (snap) {
    const persist = options.persistAsLast !== false
    if (persist) {
      lastBubbleSnapshot = snap
    }
    if (options.snapshotTag === 'coach') {
      lastCoachSnapshot = snap
    }
    try { logger.log('aicorgi:bubble last:set', { kind: snap.content.kind, title: snap.options.title, status: snap.options.status, persist, tag: options.snapshotTag || 'general' }) } catch {}
  } else if (options.snapshotTag === 'coach' && typeof options.reopenFactory === 'function') {
    // Non-serializable coach bubble: keep a reopener factory
    lastCoachReopener = options.reopenFactory
    try { logger.log('aicorgi:bubble last:set', { kind: 'custom', title: options.title, persist: false, tag: 'coach:factory' }) } catch {}
  }

  // Track currently shown bubble meta for close logging
  currentShownMeta = { title: options.title, tag: options.snapshotTag || 'general' }

  // Apply status attribute for variant styling if provided
  if (options.status) {
    bubble.setAttribute('data-age', options.status)
  } else {
    bubble.removeAttribute('data-age')
  }

  try {
    const rect = bubble.getBoundingClientRect()
    const margin = 8
    const cs = window.getComputedStyle(bubble)
    const current = parseFloat(cs.getPropertyValue('--bubble-offset-x')) || 0
    let adjust = 0
    if (rect.right > window.innerWidth - margin) {
      adjust = Math.min(0, (window.innerWidth - margin) - rect.right)
    } else if (rect.left < margin) {
      adjust = Math.max(0, margin - rect.left)
    }
    bubble.style.setProperty('--bubble-offset-x', `${current + adjust}px`)
  } catch {}

  recalcBubbleDimensions(bubble)
  try { logger.log('aicorgi:bubble show:displayed') } catch {}

  const onViewportChange = () => {
    if (!currentBubbleElement || !currentBubbleElement.isConnected) return
    try {
      const rect = currentBubbleElement.getBoundingClientRect()
      const margin = 8
      const cs = window.getComputedStyle(currentBubbleElement)
      const current = parseFloat(cs.getPropertyValue('--bubble-offset-x')) || 0
      let adjust = 0
      if (rect.right > window.innerWidth - margin) {
        adjust = Math.min(0, (window.innerWidth - margin) - rect.right)
      } else if (rect.left < margin) {
        adjust = Math.max(0, margin - rect.left)
      }
      currentBubbleElement.style.setProperty('--bubble-offset-x', `${current + adjust}px`)
    } catch {}
    recalcBubbleDimensions(currentBubbleElement)
  }
  window.addEventListener('resize', onViewportChange)
  window.addEventListener('scroll', onViewportChange, true)
  ;(bubble as any).__onViewportChange = onViewportChange

  clearHideTimer()
  if (typeof options.timeoutMs === 'number' && options.timeoutMs > 0) {
    try { logger.log('aicorgi:bubble hide:timer:set', { ms: options.timeoutMs }) } catch {}
    currentHideTimerId = window.setTimeout(() => {
      dogHide('timer')
    }, options.timeoutMs)
  }
}

export function setBubbleLock(lock: 'login-cta' | null): void {
  ;(window as any).__aicorgiBubbleLock = lock
}

export type HideReason =
  | 'timer'
  | 'session-ok:init'
  | 'session-ok:broadcast'
  | 'dashboard'
  | 'toggle-visibility'
  | 'navigate'
  | 'unknown'

export function dogHide(reason: HideReason = 'unknown'): void {
  try { logger.log('aicorgi:bubble hide:invoke', { reason, queueLen: pendingQueue.length }) } catch {}
  clearHideTimer()

  const next = pendingQueue.shift()
  if (next) {
    const bubble = ensureBubble()
    if (!bubble) return
    renderBubbleContents(bubble, next.content, next.options)
    // Update snapshot on queued show as well
    const snap = toSaveableSnapshot(next.content, next.options)
    if (snap) {
      lastBubbleSnapshot = snap
      try { logger.log('aicorgi:bubble last:set') } catch {}
    }
    if (next.options.status) {
      bubble.setAttribute('data-age', next.options.status)
    } else {
      bubble.removeAttribute('data-age')
    }
    if (typeof next.options.timeoutMs === 'number' && next.options.timeoutMs > 0) {
      currentHideTimerId = window.setTimeout(() => {
        dogHide()
      }, next.options.timeoutMs)
    }
    return
  }

  if (currentBubbleElement && currentBubbleElement.parentElement) {
    try {
      const header = currentBubbleElement.querySelector('.bubble__title') as HTMLElement | null
      const title = currentShownMeta?.title || header?.textContent || undefined
      const tag = currentShownMeta?.tag || 'general'
      logger.log('aicorgi:bubble close:removed', { title, tag })
    } catch {}
    const handler = (currentBubbleElement as any).__onViewportChange as
      | ((this: Window, ev: Event) => any)
      | undefined
    if (handler) {
      window.removeEventListener('resize', handler)
      window.removeEventListener('scroll', handler, true)
    }
    currentBubbleElement.parentElement.removeChild(currentBubbleElement)
    try { logger.log('aicorgi:bubble hide:removed') } catch {}
  }
  currentBubbleElement = null
  currentShownMeta = null
}

/**
 * Toggle disabled state for a footer action button by its data-action-id.
 * Safe no-op if bubble/actions are not available.
 */
export function setBubbleActionDisabled(actionId: string, disabled: boolean): void {
  try {
    const btn = currentFooterButtons.get(actionId)
    if (!btn) return
    btn.disabled = !!disabled
    if (disabled) {
      btn.setAttribute('aria-disabled', 'true')
    } else {
      btn.removeAttribute('aria-disabled')
    }
  } catch {}
}

/**
 * Update the visible label of a footer action button by its data-action-id.
 * Safe no-op if bubble/actions are not available.
 */
export function setBubbleActionLabel(actionId: string, label: string): void {
  try {
    const btn = currentFooterButtons.get(actionId)
    if (!btn) return
    btn.textContent = label
  } catch {}
}

export function isBubbleVisible(): boolean {
  try {
    const el = currentBubbleElement
    if (!el || !el.isConnected) { try { logger.log('aicorgi:bubble visible:check', { visible: false, reason: 'disconnected' }) } catch {}; return false }
    const cs = getComputedStyle(el)
    const rect = el.getBoundingClientRect()
    const isShown = cs.display !== 'none' && cs.visibility !== 'hidden' && rect.width > 0 && rect.height > 0
    try { logger.log('aicorgi:bubble visible:check', { visible: isShown, display: cs.display, visibility: cs.visibility, w: rect.width, h: rect.height }) } catch {}
    return isShown
  } catch { return false }
}

export function getLastBubble(): { content: SaveableBubbleContent; options: SaveableDogSayOptions } | null {
  return lastBubbleSnapshot
}

export function reopenHiddenBubble(): boolean {
  try {
    const el = currentBubbleElement
    if (!el) return false
    if (!el.hasAttribute('hidden')) return false
    el.removeAttribute('hidden')
    el.removeAttribute('data-hidden')
    try { logger.log('aicorgi:bubble reopen:hidden:success') } catch {}
    return true
  } catch { return false }
}

export function showLastBubble(): boolean {
  if (isBubbleVisible()) return false
  // Prefer coach snapshot when available
  const chosen = lastCoachSnapshot || lastBubbleSnapshot
  if (!chosen) {
    if (lastCoachReopener) {
      try { logger.log('aicorgi:bubble last:show:attempt', { title: undefined, source: 'coach:factory' }) } catch {}
      try { lastCoachReopener() } catch {}
      try { logger.log('aicorgi:bubble last:show:success', { title: undefined, source: 'coach:factory' }) } catch {}
      return true
    }
    return false
  }
  try {
    try { logger.log('aicorgi:bubble last:show:attempt', { title: chosen.options.title, source: (lastCoachSnapshot && chosen === lastCoachSnapshot) ? 'coach' : 'general' }) } catch {}
    dogSay(chosen.content as BubbleContent, { ...chosen.options, replaceIfVisible: true })
    try { logger.log('aicorgi:bubble last:show:success', { title: chosen.options.title, source: (lastCoachSnapshot && chosen === lastCoachSnapshot) ? 'coach' : 'general' }) } catch {}
    return true
  } catch {
    return false
  }
}



/**
 * Mark a timeline step as done and collapse it inside the current bubble.
 * Safe no-op when the bubble or step item is not present.
 */
export function markTimelineStepDoneAndCollapse(stepNumber: number): void {
  try {
    if (!currentBubbleElement || !currentBubbleElement.isConnected) return
    const root = currentBubbleElement
    const item = root.querySelector(`li.timeline__item[data-step="${String(stepNumber)}"]`) as HTMLElement | null
    if (!item) return
    try { item.classList.remove('status--active') } catch {}
    try { item.classList.add('status--done') } catch {}
    try { item.removeAttribute('aria-current') } catch {}
    try { item.classList.remove('is-expanded') } catch {}
    const desc = item.querySelector('.timeline__description') as HTMLElement | null
    if (desc) {
      try { desc.style.display = 'none' } catch {}
    }
  } catch {}
}

/**
 * Hide the bubble footer (actions area) for the currently shown bubble.
 * Safe no-op if missing.
 */
export function hideBubbleFooter(): void {
  try {
    if (!currentBubbleElement || !currentBubbleElement.isConnected) return
    const footer = currentBubbleElement.querySelector('.bubble__footer') as HTMLElement | null
    if (footer) {
      footer.style.display = 'none'
      footer.setAttribute('aria-hidden', 'true')
    }
  } catch {}
}

