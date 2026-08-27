// Minimal environment-aware logger
// - Dev: passes through to console
// - Prod: debug/info/log/trace/group/time are no-ops; warn/error pass through

type AnyFn = (...args: any[]) => void

const isDev = typeof import.meta !== 'undefined' && (import.meta as any).env && (import.meta as any).env.DEV === true

function isRuntimeDebugEnabled(): boolean {
  try {
    // Allow forcing logs in production via localStorage or a global flag
    // This is safe in content scripts and extension pages. For service worker,
    // localStorage is not available, so the try/catch will return false there.
    if (typeof window !== 'undefined') {
      const flag = (window as any).__mockaccinoDebug
      if (flag === true) return true
      try {
        const ls = window.localStorage?.getItem?.('mockaccino_debug')
        if (ls === '1') return true
      } catch {}
    }
  } catch {}
  return false
}

const safeConsole: Console = ((): Console => {
  try { return console } catch { return {} as unknown as Console }
})()

const noop: AnyFn = () => {}

const pass: AnyFn = (...args: any[]) => {
  try { (safeConsole.log || noop)(...args) } catch {}
}

const enabled = isDev || isRuntimeDebugEnabled()

export const logger = {
  // Verbose levels
  debug: enabled ? ((...args: any[]) => { try { (safeConsole.debug || safeConsole.log || noop)(...args) } catch {} }) : noop,
  info: enabled ? ((...args: any[]) => { try { (safeConsole.info || safeConsole.log || noop)(...args) } catch {} }) : noop,
  log: enabled ? ((...args: any[]) => { try { (safeConsole.log || noop)(...args) } catch {} }) : noop,
  trace: enabled ? ((...args: any[]) => { try { (safeConsole.trace || safeConsole.log || noop)(...args) } catch {} }) : noop,

  // Grouping & timing helpers
  group: enabled ? ((...args: any[]) => { try { (safeConsole.group || pass)(...args) } catch {} }) : noop,
  groupCollapsed: enabled ? ((...args: any[]) => { try { (safeConsole.groupCollapsed || pass)(...args) } catch {} }) : noop,
  groupEnd: enabled ? (() => { try { (safeConsole.groupEnd || noop)() } catch {} }) : noop,
  time: enabled ? ((label?: string) => { try { (safeConsole.time || noop)(label) } catch {} }) : noop,
  timeEnd: enabled ? ((label?: string) => { try { (safeConsole.timeEnd || noop)(label) } catch {} }) : noop,

  // Always-on important levels
  warn: ((...args: any[]) => { try { (safeConsole.warn || pass)(...args) } catch {} }),
  error: ((...args: any[]) => { try { (safeConsole.error || pass)(...args) } catch {} }),
}

export default logger


