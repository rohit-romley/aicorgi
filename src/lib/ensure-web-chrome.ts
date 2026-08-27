/**
 * Lets the Jobs dashboard run as a public web demo when Chrome extension
 * APIs are absent. Regular Chrome pages already have a `chrome` object
 * without `storage` — we patch that object instead of replacing it.
 */

export const WEB_DEMO_RUNTIME_ID = 'aicorgi-web-demo'

type StorageMap = Record<string, unknown>

type ChromeLike = {
  storage?: {
    local?: {
      get: (keys: string[] | null) => Promise<StorageMap>
      set: (values: StorageMap) => Promise<void>
      remove: (keys: string | string[]) => Promise<void>
    }
  }
  runtime?: {
    id?: string
    sendMessage?: (...args: unknown[]) => Promise<unknown>
    onMessage?: { addListener: () => void; removeListener: () => void }
    getURL?: (path: string) => string
    lastError?: unknown
  }
  tabs?: { create: (opts?: unknown) => Promise<unknown> }
}

const memory: StorageMap = {}

function storageApi() {
  return {
    get: async (keys: string[] | null) => {
      if (keys === null) return { ...memory }
      const out: StorageMap = {}
      for (const key of keys) {
        if (key in memory) out[key] = memory[key]
      }
      return out
    },
    set: async (values: StorageMap) => {
      Object.assign(memory, values)
    },
    remove: async (keys: string | string[]) => {
      const list = Array.isArray(keys) ? keys : [keys]
      for (const key of list) delete memory[key]
    },
  }
}

function attachDemoRuntime(target: ChromeLike): void {
  const local = storageApi()
  target.storage = { local }
  target.runtime = {
    id: WEB_DEMO_RUNTIME_ID,
    sendMessage: async () => ({ success: true }),
    onMessage: {
      addListener: () => undefined,
      removeListener: () => undefined,
    },
    getURL: (path: string) => `./${path}`,
    lastError: undefined,
  }
  target.tabs = {
    create: async () => undefined,
  }
}

export function isWebDemo(): boolean {
  try {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('demo') === '1') {
      return true
    }
  } catch {
    // URLSearchParams can throw on odd locations in tests.
  }
  const runtimeId = (globalThis as { chrome?: ChromeLike }).chrome?.runtime?.id
  return runtimeId === WEB_DEMO_RUNTIME_ID
}

export function ensureWebChrome(): boolean {
  const existing = (globalThis as { chrome?: ChromeLike }).chrome
  if (existing && existing.storage && existing.storage.local && typeof existing.storage.local.get === 'function') {
    return false
  }

  if (existing) {
    try {
      attachDemoRuntime(existing)
      return true
    } catch {
      // chrome may be a frozen host object
    }
  }

  const shim: ChromeLike = {}
  attachDemoRuntime(shim)
  try {
    Object.defineProperty(globalThis, 'chrome', {
      value: shim,
      writable: true,
      configurable: true,
    })
    return true
  } catch {
    ;(globalThis as { chrome?: ChromeLike }).chrome = shim
    return true
  }
}
