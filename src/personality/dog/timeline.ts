export type TimelineStatus = 'pending' | 'active' | 'done' | 'blocked'

export interface TimelineStep {
  id: string
  stepNumber: number
  title: string
  description?: string
  /** Optional rich node to render inside the description area. When provided,
   * it takes precedence over `description`. This enables micro-bullets, chips,
   * and inline links without changing consumer CSS contracts. */
  descriptionNode?: Node
  status?: TimelineStatus
  /** When true, the step renders its description inline (no <details>),
   * effectively making it the only expanded item in a focused flow. */
  expanded?: boolean
  /** Optional custom label for the disclosure summary when not expanded. */
  summaryLabel?: string
}

export interface TimelineOptions {
  heading?: string
}

export function createTimelineNode(steps: TimelineStep[], options: TimelineOptions = {}): HTMLElement {
  const wrapper = document.createElement('div')

  if (options.heading) {
    const h = document.createElement('div')
    h.className = 'timeline__heading'
    h.setAttribute('role', 'heading')
    h.setAttribute('aria-level', '3')
    h.textContent = options.heading
    wrapper.appendChild(h)
  }

  const list = document.createElement('ol')
  list.className = 'timeline'
  list.setAttribute('role', 'list')
  wrapper.appendChild(list)

  const ordered = [...steps].sort((a, b) => a.stepNumber - b.stepNumber)

  ordered.forEach((step, index) => {
    const isFirst = index === 0
    const isLast = index === ordered.length - 1
    const status = step.status ?? 'pending'

    const item = document.createElement('li')
    item.className = `timeline__item status--${status}`
    item.setAttribute('role', 'listitem')
    item.setAttribute('data-step', String(step.stepNumber))
    if (status === 'active') {
      item.setAttribute('aria-current', 'step')
    }

    const left = document.createElement('div')
    left.className = 'timeline__left'

    const marker = document.createElement('div')
    marker.className = 'timeline__marker'
    marker.textContent = String(step.stepNumber)
    left.appendChild(marker)

    if (!isFirst) {
      const topLine = document.createElement('div')
      topLine.className = 'timeline__line timeline__line--top'
      marker.appendChild(topLine)
    }
    if (!isLast) {
      const bottomLine = document.createElement('div')
      bottomLine.className = 'timeline__line timeline__line--bottom'
      marker.appendChild(bottomLine)
    }

    const right = document.createElement('div')
    right.className = 'timeline__right'

    const title = document.createElement('div')
    title.className = 'timeline__title'
    title.textContent = step.title
    right.appendChild(title)

    const hasRich = !!step.descriptionNode
    const hasText = !!(step.description && step.description.trim().length > 0)

    if (step.expanded && (hasRich || hasText)) {
      const body = document.createElement('div')
      body.className = 'timeline__description'
      if (hasRich) body.appendChild(step.descriptionNode as Node)
      else body.textContent = step.description as string
      item.className += ' is-expanded'
      right.appendChild(body)
    } else if (hasRich || hasText) {
      const details = document.createElement('details')
      details.className = 'timeline__details'
      const summary = document.createElement('summary')
      summary.className = 'timeline__summary'
      summary.textContent = step.summaryLabel || 'Details'
      const body = document.createElement('div')
      body.className = 'timeline__description'
      if (hasRich) body.appendChild(step.descriptionNode as Node)
      else body.textContent = step.description as string
      details.appendChild(summary)
      details.appendChild(body)
      right.appendChild(details)
    }

    item.appendChild(left)
    item.appendChild(right)
    list.appendChild(item)
  })

  return wrapper
}


