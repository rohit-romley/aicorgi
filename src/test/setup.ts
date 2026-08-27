import '@testing-library/jest-dom'

const memory: Record<string, unknown> = {}

const mockChrome = {
  storage: {
    local: {
      get: async (keys: string[] | null) => {
        if (keys === null) return { ...memory }
        const out: Record<string, unknown> = {}
        for (const key of keys) {
          if (key in memory) out[key] = memory[key]
        }
        return out
      },
      set: async (values: Record<string, unknown>) => {
        Object.assign(memory, values)
      },
      remove: async (keys: string | string[]) => {
        const list = Array.isArray(keys) ? keys : [keys]
        for (const key of list) delete memory[key]
      },
    },
  },
  runtime: {
    id: 'aicorgi',
    sendMessage: async () => ({ success: true }),
    onMessage: {
      addListener: () => undefined,
      removeListener: () => undefined,
    },
    getURL: (path: string) => `chrome-extension://aicorgi/${path}`,
    lastError: undefined as chrome.runtime.LastError | undefined,
  },
  tabs: {
    create: async () => undefined,
  },
}

Object.defineProperty(global, 'chrome', {
  value: mockChrome,
  writable: true,
})
