// Lightweight runtime coordination flags for content scripts

declare global {
  interface Window {
    __mockaccinoCoachActive?: boolean
  }
}

export function isCoachActive(): boolean {
  try { return !!(window as any).__mockaccinoCoachActive } catch { return false }
}

export function setCoachActive(active: boolean): void {
  try {
    ;(window as any).__mockaccinoCoachActive = !!active
    const ev = new CustomEvent('mockaccino:coach-active', { detail: { active: !!active } })
    window.dispatchEvent(ev)
  } catch {}
}

export const JOBS_COACH_ENABLED = true
export const FRESHNESS_ENABLED = false


