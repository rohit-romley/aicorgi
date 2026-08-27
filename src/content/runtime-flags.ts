// Lightweight runtime coordination flags for content scripts

declare global {
  interface Window {
    __aicorgiCoachActive?: boolean
  }
}

export function isCoachActive(): boolean {
  try { return !!(window as any).__aicorgiCoachActive } catch { return false }
}

export function setCoachActive(active: boolean): void {
  try {
    ;(window as any).__aicorgiCoachActive = !!active
    const ev = new CustomEvent('aicorgi:coach-active', { detail: { active: !!active } })
    window.dispatchEvent(ev)
  } catch {}
}

export const JOBS_COACH_ENABLED = true
export const FRESHNESS_ENABLED = false


