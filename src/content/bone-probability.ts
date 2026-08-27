// Helper to render hear-back probability using dog bones
// Probability levels: 1 => Low, 2 => Medium, 3 => High

import { getExtensionUrl } from '@/lib/extension-url'

export type ProbabilityLevel = 1 | 2 | 3

function getLabel(level: ProbabilityLevel): 'Low' | 'Medium' | 'High' {
  if (level <= 1) return 'Low'
  if (level === 2) return 'Medium'
  return 'High'
}

function clampToLevel(value: number): ProbabilityLevel {
  if (!Number.isFinite(value)) return 1
  if (value <= 1) return 1
  if (value >= 3) return 3
  return 2
}

export function createHearBackIndicator(
  levelIn: number,
  stepsDoneIn?: number,
  totalStepsIn: number = 4,
  totalBones: number = 8
): HTMLElement {
  const level = clampToLevel(levelIn)
  const label = getLabel(level)

  const container = document.createElement('div')
  container.className = 'bone-probability'
  container.style.display = 'flex'
  container.style.flexDirection = 'column'
  container.style.alignItems = 'flex-start'
  container.style.gap = '6px'

  // Progressbar wrapper for ARIA
  const bar = document.createElement('div')
  bar.setAttribute('role', 'progressbar')
  bar.setAttribute('aria-valuemin', '0')
  bar.setAttribute('aria-valuemax', String(totalBones))
  bar.setAttribute('aria-label', 'Hear-back probability')
  bar.setAttribute('aria-valuetext', label)
  bar.style.display = 'flex'
  bar.style.alignItems = 'center'
  bar.style.gap = '6px'
  ;(bar.style as any).flexWrap = 'wrap'

  const BONE_URL = getExtensionUrl('icons/dog-bone-small-24.svg')

  const safeSteps = Number.isFinite(stepsDoneIn as number) ? Math.max(0, Math.min(totalStepsIn, stepsDoneIn as number)) : undefined
  const filledCount = typeof safeSteps === 'number'
    ? Math.max(0, Math.min(totalBones, Math.round((safeSteps / Math.max(1, totalStepsIn)) * totalBones)))
    : Math.max(0, Math.min(totalBones, Math.round((level / 3) * totalBones)))

  try { console.log('Mockaccino bone:indicator', { levelIn, stepsDoneIn, totalStepsIn, totalBones, filledCount, label }) } catch {}

  bar.setAttribute('aria-valuenow', String(filledCount))

  for (let i = 0; i < totalBones; i++) {
    const filled = i < filledCount
    const img = document.createElement('img')
    if (BONE_URL) img.src = BONE_URL
    img.alt = ''
    img.setAttribute('aria-hidden', 'true')
    img.draggable = false
    img.width = 18
    img.height = 18
    // slight alternating rotation
    const rot = i % 2 === 0 ? -8 : 8
    img.style.transform = `rotate(${rot}deg)`
    img.style.transformOrigin = '50% 50%'
    if (filled) {
      // Color filled bones by probability
      const tintClass = level === 1 ? 'bone--low' : (level === 2 ? 'bone--med' : 'bone--high')
      img.className = `${tintClass}`
      img.style.filter = `${img.style.filter || ''}`.trim() || 'drop-shadow(0 1px 1px rgba(0,0,0,0.25))'
      if (i === filledCount - 1) {
        img.className += ' animate-[bone-pop_300ms_ease-out]'
      }
    } else {
      img.style.filter = 'grayscale(1) opacity(0.35)'
    }
    bar.appendChild(img)
  }

  const txt = document.createElement('span')
  txt.className = 'bone-probability__label'
  txt.textContent = `Hear-back probability: ${label}`
  // Subtle color by level
  txt.style.fontWeight = '600'
  txt.style.fontSize = '.95rem'
  if (level === 1) {
    txt.style.color = 'hsl(0deg 0% 40%)'
  } else if (level === 2) {
    txt.style.color = 'hsl(38deg 60% 38%)'
  } else {
    txt.style.color = 'hsl(142deg 45% 28%)'
  }

  container.appendChild(bar)
  container.appendChild(txt)
  return container
}

export function mapStepsToProbability(done: number): ProbabilityLevel {
  // Clamp to first 4 foundational steps mapping → 1,2,3
  if (!Number.isFinite(done) || done <= 1) return 1
  if (done >= 4) return 3
  return 2
}


