import { getExtensionUrl } from '@/lib/extension-url'
import logger from '@/lib/logger'
import { emitBarkLines } from './bark'

let barkAudio: HTMLAudioElement | null = null
let audioCtx: AudioContext | null = null

export function initBark(): void {
  if (barkAudio) return
  try {
    const resolvedSrc = getExtensionUrl('media/dog-bark.mp3')
    if (!resolvedSrc) return
    logger.log('mockaccino:audio initBark:start', { resolvedSrc })
    const a = new Audio(resolvedSrc)
    a.preload = 'auto'
    a.volume = 0.7
    try {
      a.oncanplaythrough = () => { try { logger.log('mockaccino:audio oncanplaythrough', { readyState: a.readyState, src: a.src }) } catch {} }
      a.onerror = (e) => { try { logger.warn('mockaccino:audio onerror', { src: a.src, error: (e as any)?.message }) } catch {} }
    } catch {}
    barkAudio = a
  } catch {}
}

export async function bark(): Promise<void> {
  if (!barkAudio) initBark()
  try {
    if (barkAudio) {
      logger.log('mockaccino:audio bark:start', { readyState: barkAudio.readyState, currentTime: barkAudio.currentTime, src: barkAudio.src, visibility: document.visibilityState, userActive: (navigator as any)?.userActivation?.isActive, hasBeenActive: (navigator as any)?.userActivation?.hasBeenActive })
      barkAudio.currentTime = 0
      await barkAudio.play()
      try { logger.log('mockaccino:audio bark:play:resolved') } catch {}
      return
    }
  } catch (err) {
    try { logger.warn('mockaccino:audio bark:play:rejected', { error: String(err) }) } catch {}
  }

  try {
    const Ctor: any = (window as any).AudioContext || (window as any).webkitAudioContext
    if (!audioCtx) audioCtx = Ctor ? new Ctor() : null
    if (!audioCtx) return
    const ctx = audioCtx
    try { logger.log('mockaccino:audio fallback:oscillator:start') } catch {}
    const duration = 0.12
    const t0 = ctx.currentTime

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'square'
    osc.frequency.value = 650
    gain.gain.setValueAtTime(0.001, t0)
    gain.gain.exponentialRampToValueAtTime(0.2, t0 + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(t0)
    osc.stop(t0 + duration)
  } catch (e) { try { logger.warn('mockaccino:audio fallback:oscillator:error', { error: String(e) }) } catch {} }
}

export async function bark4Times(): Promise<void> {
  for (let i = 0; i < 4; i++) {
    await bark()
    emitBarkLines()
    if (i < 3) {
      // 300ms delay between barks
      await new Promise(resolve => setTimeout(resolve, 300))
    }
  }
}


