import { afterEach, describe, expect, it } from 'vitest'
import { WEB_DEMO_RUNTIME_ID, ensureWebChrome, isWebDemo } from '@/lib/ensure-web-chrome'

const host = chrome as unknown as {
  storage?: unknown
  runtime?: { id?: string; sendMessage?: unknown; onMessage?: unknown; getURL?: unknown; lastError?: unknown }
  tabs?: unknown
}

const savedStorage = host.storage
const savedRuntime = host.runtime
const savedTabs = host.tabs

afterEach(() => {
  host.storage = savedStorage
  host.runtime = savedRuntime
  host.tabs = savedTabs
})

describe('ensureWebChrome', () => {
  it('leaves a real extension storage API alone', () => {
    expect(ensureWebChrome()).toBe(false)
    expect(isWebDemo()).toBe(false)
  })

  it('patches a browser chrome object that has no storage', async () => {
    delete host.storage
    host.runtime = { id: 'not-an-extension' }
    expect(ensureWebChrome()).toBe(true)
    expect(isWebDemo()).toBe(true)
    expect(chrome.runtime.id).toBe(WEB_DEMO_RUNTIME_ID)
    await chrome.storage.local.set({ hello: 'world' })
    const stored = await chrome.storage.local.get(['hello'])
    expect(stored.hello).toBe('world')
  })
})
