// Dog state manager for cross-page/tab synchronization on LinkedIn
// Uses chrome.storage.local as the canonical source of truth with
// optional background broadcast to reduce latency.

import { getCurrentJobIdFromUrl, type JobAgeCategory } from '@/lib/linkedin-extraction'

export type DogExpression = 'happy' | 'think' | 'speak' | string

export interface DogGlobalState {
  visible: boolean
  expression?: DogExpression
  reducedMotion?: boolean
  lastBarkAt?: number
}

export interface DogPerJobState {
  jobKey: string
  jobUrl?: string
  jobId?: string
  title?: string
  company?: string
  postedText?: string
  freshnessCategory?: JobAgeCategory
  jobDescription?: {
    text: string
    html?: string
    sections?: Array<{ heading: string; text: string; html?: string }>
    truncated?: boolean
    updatedAt?: number
  }
  lastSpokenKey?: string
  lastSpokenAt?: number
  coach?: {
    currentStep?: string
    lastCompletedStep?: string
    updatedAt?: number
  }
}

export interface DogStateV1 {
  global: DogGlobalState
  jobs: Record<string, DogPerJobState>
  aliases: Record<string, string> // peopleKey -> jobKey
  updatedAt: number
  lastJobKey?: string
}

const STORAGE_KEY = 'dog_state_v1'

const initialState: DogStateV1 = {
  global: {
    visible: true,
    expression: 'happy'
  },
  jobs: {},
  aliases: {},
  updatedAt: Date.now()
}

function isDebug(): boolean {
  try {
    // localStorage gate or global flag
    // eslint-disable-next-line no-restricted-globals
    return (typeof localStorage !== 'undefined' && localStorage.getItem('mockaccino_debug') === '1')
      || (typeof window !== 'undefined' && (window as any).__mockaccinoDebug === true)
  } catch { return false }
}

function dlog(...args: any[]): void {
  try { if (isDebug()) console.log('🐶 DogState', ...args) } catch {}
}

function deepMerge<T extends object>(base: T, update: Partial<T>): T {
  const out: any = Array.isArray(base) ? [...(base as any)] : { ...(base as any) }
  for (const [k, v] of Object.entries(update)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof (out as any)[k] === 'object') {
      ;(out as any)[k] = deepMerge((out as any)[k], v as any)
    } else {
      ;(out as any)[k] = v
    }
  }
  return out
}

export class DogStateManager {
  static async get(): Promise<DogStateV1> {
    try {
      const obj = await chrome.storage?.local?.get?.([STORAGE_KEY])
      const state = (obj && obj[STORAGE_KEY as keyof typeof obj]) as DogStateV1 | undefined
      const ret = state || { ...initialState }
      dlog('get', { updatedAt: ret.updatedAt, visible: ret.global.visible, jobs: Object.keys(ret.jobs).length, aliases: Object.keys(ret.aliases).length, lastJobKey: ret.lastJobKey })
      return ret
    } catch {
      return { ...initialState }
    }
  }

  static async set(next: DogStateV1, options: { broadcast?: boolean } = { broadcast: true }): Promise<void> {
    try {
      next.updatedAt = Date.now()
      dlog('set.begin', { updatedAt: next.updatedAt, visible: next.global.visible, jobs: Object.keys(next.jobs).length, aliases: Object.keys(next.aliases).length, lastJobKey: next.lastJobKey, broadcast: options.broadcast === true })
      await chrome.storage?.local?.set?.({ [STORAGE_KEY]: next } as any)
      if (options.broadcast) {
        try {
          await chrome.runtime?.sendMessage?.({ type: 'DOG_STATE_PUSH', data: { state: next } })
          dlog('set.broadcast.sent', { updatedAt: next.updatedAt })
        } catch (e) { dlog('set.broadcast.error', e) }
      }
    } catch {}
  }

  static async patch(patch: Partial<DogStateV1>, options?: { broadcast?: boolean }): Promise<DogStateV1> {
    const cur = await DogStateManager.get()
    dlog('patch.apply', { keys: Object.keys(patch || {}), broadcast: options?.broadcast })
    const next = deepMerge(cur, patch)
    await DogStateManager.set(next, options)
    return next
  }

  static async setVisible(visible: boolean): Promise<void> {
    dlog('setVisible', { visible })
    await DogStateManager.patch({ global: { visible } })
  }

  static async setExpression(expression: DogExpression): Promise<void> {
    dlog('setExpression', { expression })
    const cur = await DogStateManager.get()
    await DogStateManager.set({
      ...cur,
      global: { ...cur.global, expression }
    })
  }

  static computeJobKey(doc: Document = document): string {
    try {
      const { id } = getCurrentJobIdFromUrl(doc)
      if (id) return `li_job:${id}`
      const key = `url:${doc.location?.pathname || ''}${doc.location?.search || ''}`
      dlog('computeJobKey.fallback', { key })
      return key
    } catch {
      return `url:${(typeof window !== 'undefined' && window.location?.pathname) || ''}`
    }
  }

  static computePeopleKey(doc: Document = document): string | null {
    try {
      const { pathname } = doc.location || window.location
      if (!pathname.includes('/company/') || !pathname.includes('/people')) return null
      const k = `people:${pathname}`
      dlog('computePeopleKey', { key: k })
      return k
    } catch {
      return null
    }
  }

  static async mapPeopleToJob(peopleKey: string, jobKey: string): Promise<void> {
    const cur = await DogStateManager.get()
    if (cur.aliases[peopleKey] === jobKey) return
    cur.aliases[peopleKey] = jobKey
    dlog('alias.map', { peopleKey, jobKey })
    await DogStateManager.set(cur)
  }

  static async resolveActiveJobKey(doc: Document = document): Promise<string> {
    const peopleKey = DogStateManager.computePeopleKey(doc)
    if (peopleKey) {
      const cur = await DogStateManager.get()
      const alias = cur.aliases[peopleKey]
      if (alias) { dlog('resolveActiveJobKey.alias', { peopleKey, alias }); return alias }
    }
    return DogStateManager.computeJobKey(doc)
  }

  static async updateJob(jobKey: string, update: Partial<DogPerJobState>): Promise<DogPerJobState> {
    const cur = await DogStateManager.get()
    const existing = cur.jobs[jobKey] || { jobKey }
    const nextJob = deepMerge(existing, update)
    cur.jobs[jobKey] = nextJob
    // Track last active job for rehydration on company People pages
    cur.lastJobKey = jobKey
    dlog('updateJob', { jobKey, fields: Object.keys(update || {}), freshness: (update as any)?.freshnessCategory, lastSpokenKey: (update as any)?.lastSpokenKey })
    await DogStateManager.set(cur)
    return nextJob
  }

  static async getMostRecentJobKey(): Promise<string | null> {
    try {
      const cur = await DogStateManager.get()
      let bestKey: string | null = null
      let bestTs = -1
      for (const [k, v] of Object.entries(cur.jobs)) {
        const ts = (v.lastSpokenAt || 0)
        if (ts > bestTs) { bestTs = ts; bestKey = k }
      }
      return bestKey
    } catch {
      return null
    }
  }

  static async setLastJobKey(jobKey: string): Promise<void> {
    const cur = await DogStateManager.get()
    if (cur.lastJobKey === jobKey) return
    await DogStateManager.set({ ...cur, lastJobKey: jobKey })
  }

  static subscribe(callback: (state: DogStateV1) => void): () => void {
    const handler = (changes: { [key: string]: chrome.storage.StorageChange }, area: string) => {
      if (area !== 'local') return
      const change = changes[STORAGE_KEY]
      if (!change) return
      const next = (change.newValue as DogStateV1) || { ...initialState }
      dlog('storage.onChanged', { from: change.oldValue?.updatedAt, to: next.updatedAt, visible: next.global.visible })
      try { callback(next) } catch {}
    }
    try { chrome.storage?.onChanged?.addListener(handler) } catch {}

    // Also listen for background broadcast (optional fast path)
    const messageHandler = (msg: any) => {
      try {
        if (msg && msg.type === 'DOG_STATE_APPLY' && msg.data?.state) {
          dlog('runtime.apply', { updatedAt: msg.data.state.updatedAt, visible: msg.data.state.global?.visible })
          callback(msg.data.state as DogStateV1)
        }
      } catch {}
    }
    try { chrome.runtime?.onMessage?.addListener(messageHandler) } catch {}

    return () => {
      try { chrome.storage?.onChanged?.removeListener(handler) } catch {}
      try { chrome.runtime?.onMessage?.removeListener(messageHandler) } catch {}
    }
  }
}

export default DogStateManager


