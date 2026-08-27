import { annotate } from 'rough-notation'
import type { RoughAnnotation } from 'rough-notation/lib/model'

export type AnnotationKind = 'box' | 'circle' | 'highlight' | 'underline' | 'bracket'

export type AnnotateOptions = {
  type?: AnnotationKind
  color?: string
  strokeWidth?: number
  padding?: number
  animationDuration?: number
  iterations?: number
  group?: string
  scrollIntoView?: boolean
}

type TrackedAnnotation = {
  element: Element
  group: string
  options: Required<Pick<AnnotateOptions, 'type' | 'color' | 'strokeWidth' | 'padding' | 'animationDuration' | 'iterations'>>
  annotation: RoughAnnotation | null
}

const EMBER = '#dd8448'
const tracked: TrackedAnnotation[] = []
let scrollHideTimeout: ReturnType<typeof setTimeout> | null = null
let scrollHandler: (() => void) | null = null
let redrawing = false

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

function resolveOptions(options: AnnotateOptions = {}): TrackedAnnotation['options'] {
  const type = options.type || 'box'
  const padding = options.padding ?? (type === 'circle' ? 12 : 8)
  const animationDuration = prefersReducedMotion()
    ? 0
    : (options.animationDuration ?? 400)
  return {
    type,
    color: options.color || EMBER,
    strokeWidth: options.strokeWidth ?? 3,
    padding,
    animationDuration,
    iterations: options.iterations ?? 2,
  }
}

function removeSvg(annotation: RoughAnnotation | null): void {
  if (!annotation) return
  try {
    annotation.hide()
    const annotationEl = annotation as RoughAnnotation & { _svg?: SVGElement; remove?: () => void }
    if (annotationEl._svg && annotationEl._svg.parentNode) {
      annotationEl._svg.parentNode.removeChild(annotationEl._svg)
    }
    if (typeof annotationEl.remove === 'function') {
      annotationEl.remove()
    }
  } catch {
    // LinkedIn can detach nodes mid-draw.
  }
}

function drawOne(item: TrackedAnnotation, animate: boolean): void {
  if (!item.element.isConnected) return
  removeSvg(item.annotation)
  try {
    const duration = animate ? item.options.animationDuration : 0
    const annotation = annotate(item.element as HTMLElement, {
      type: item.options.type,
      color: item.options.color,
      strokeWidth: item.options.strokeWidth,
      padding: item.options.padding,
      animationDuration: duration,
      iterations: item.options.iterations,
      multiline: true,
    })
    annotation.show()
    item.annotation = annotation

    const annotationEl = annotation as RoughAnnotation & { _svg?: SVGElement }
    if (annotationEl._svg) {
      const svg = annotationEl._svg
      const rect = item.element.getBoundingClientRect()
      const docTop = rect.top + window.scrollY - item.options.padding
      const docLeft = rect.left + window.scrollX - item.options.padding
      document.body.appendChild(svg)
      svg.style.position = 'absolute'
      svg.style.top = `${docTop}px`
      svg.style.left = `${docLeft}px`
      svg.style.zIndex = '2147483630'
      svg.style.pointerEvents = 'none'
    }
  } catch {
    item.annotation = null
  }
}

function hideSvgs(): void {
  for (const item of tracked) {
    const annotationEl = item.annotation as (RoughAnnotation & { _svg?: SVGElement }) | null
    if (annotationEl && annotationEl._svg) {
      annotationEl._svg.style.display = 'none'
    }
  }
}

function redrawAll(): void {
  redrawing = true
  for (const item of [...tracked]) {
    if (!item.element.isConnected) {
      removeSvg(item.annotation)
      const index = tracked.indexOf(item)
      if (index >= 0) tracked.splice(index, 1)
      continue
    }
    drawOne(item, false)
  }
  redrawing = false
  if (tracked.length === 0) detachScroll()
}

function attachScroll(): void {
  if (scrollHandler) return
  scrollHandler = () => {
    hideSvgs()
    if (scrollHideTimeout) clearTimeout(scrollHideTimeout)
    scrollHideTimeout = setTimeout(() => {
      redrawAll()
    }, 300)
  }
  window.addEventListener('scroll', scrollHandler, { capture: true, passive: true })
}

function detachScroll(): void {
  if (scrollHideTimeout) {
    clearTimeout(scrollHideTimeout)
    scrollHideTimeout = null
  }
  if (scrollHandler) {
    window.removeEventListener('scroll', scrollHandler, { capture: true })
    scrollHandler = null
  }
}

function dropTracked(predicate: (item: TrackedAnnotation) => boolean): void {
  for (let index = tracked.length - 1; index >= 0; index -= 1) {
    const item = tracked[index]
    if (!predicate(item)) continue
    removeSvg(item.annotation)
    tracked.splice(index, 1)
  }
  if (tracked.length === 0) {
    document.querySelectorAll('svg.rough-annotation').forEach((svg) => svg.remove())
    detachScroll()
  }
}

export function annotateElement(
  element: Element | null | undefined,
  options: AnnotateOptions = {}
): boolean {
  if (!element || !element.isConnected) return false
  const group = options.group || 'default'
  dropTracked((item) => item.element === element)
  const item: TrackedAnnotation = {
    element,
    group,
    options: resolveOptions(options),
    annotation: null,
  }
  tracked.push(item)
  if (options.scrollIntoView && !redrawing) {
    try {
      element.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })
    } catch {
      // Some LinkedIn panes ignore scrollIntoView.
    }
  }
  const delay = options.scrollIntoView && !redrawing && !prefersReducedMotion() ? 300 : 0
  if (delay > 0) {
    setTimeout(() => {
      if (tracked.includes(item)) drawOne(item, true)
    }, delay)
  } else {
    drawOne(item, true)
  }
  attachScroll()
  return true
}

export function clearPageAnnotations(group?: string): void {
  if (group) {
    dropTracked((item) => item.group === group)
    return
  }
  dropTracked(() => true)
}

export function countPageAnnotations(group?: string): number {
  if (!group) return tracked.length
  return tracked.filter((item) => item.group === group).length
}
