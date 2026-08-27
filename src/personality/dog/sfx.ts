import {
  COMPANY_DOG_HOST_ID,
  JOBS_DOG_HOST_ID,
  LEGACY_COMPANY_DOG_HOST_ID,
  LEGACY_JOBS_DOG_HOST_ID,
} from '@/lib/dog-hosts'

function findCorgiElement(): HTMLElement | null {
  try {
    // Jobs dog host
    const jobsHost = document.getElementById(JOBS_DOG_HOST_ID)
      || document.getElementById(LEGACY_JOBS_DOG_HOST_ID)
    if (jobsHost && (jobsHost as any).shadowRoot) {
      const sr = (jobsHost as any).shadowRoot as ShadowRoot
      const el = sr.querySelector('.corgi') as HTMLElement | null
      if (el) return el
    }
  } catch {}
  try {
    // Company dog host
    const companyHost = document.getElementById(COMPANY_DOG_HOST_ID)
      || document.getElementById(LEGACY_COMPANY_DOG_HOST_ID)
    if (companyHost && (companyHost as any).shadowRoot) {
      const sr = (companyHost as any).shadowRoot as ShadowRoot
      const el = sr.querySelector('.corgi') as HTMLElement | null
      if (el) return el
    }
  } catch {}
  try {
    // Fallback: any corgi in DOM
    const any = document.querySelector('.container--dock-br .corgi, .corgi') as HTMLElement | null
    if (any) return any
  } catch {}
  return null
}

function wait(ms: number): Promise<void> { return new Promise(res => setTimeout(res, ms)) }

export async function simulateDogBarkPattern(): Promise<void> {
  try {
    const corgi = findCorgiElement()
    if (!corgi) return
    const mk = () => new MouseEvent('click', { bubbles: true, cancelable: true, view: window })
    corgi.dispatchEvent(mk())
    await wait(200)
    corgi.dispatchEvent(mk())
    await wait(500)
    corgi.dispatchEvent(mk())
    await wait(200)
    corgi.dispatchEvent(mk())
  } catch {}
}


