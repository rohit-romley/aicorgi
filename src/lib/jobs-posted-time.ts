import { hasSelectedJob } from './linkedin-extraction'

/**
 * Extract posted-time text for the currently selected job.
 * - If jobId provided (preferred), scope queries to that job (left-rail card, then right-pane).
 * - Otherwise, fall back to left-rail selected item.
 * Returns a human-readable text like "1 day ago", "Active 2 days ago", or "Posted on 2025-09-22".
 */
export function findPostedTimeText(doc: Document = document, jobId?: string): string | null {
  try {
    const selection = hasSelectedJob(doc)
    const selected = doc.querySelector('[data-selected="true"], li[aria-current="true"], .jobs-search-results__list-item--active, .jobs-search-results__list-item--selected')

    const readFromElement = (el: Element | null): string | null => {
      const e = el as HTMLElement | null
      if (!e) return null
      const aria = e.getAttribute('aria-label') || ''
      if (aria.trim()) return aria.trim()
      const txt = (e.textContent || '').trim()
      if (txt) return txt
      const dt = e.getAttribute('datetime')
      if (dt) return `Posted on ${dt}`
      return null
    }

    // 1) If we have a URL jobId (either parameter or via selection), anchor extraction to that ID
    const effectiveJobId = jobId || selection.jobId
    if (effectiveJobId) {
      // Left-rail card for job
      const card = doc.querySelector(`[data-job-id="${effectiveJobId}"] , [data-occludable-job-id="${effectiveJobId}"]`) as HTMLElement | null
      if (card) {
        const timeEl = card.querySelector('time[datetime], .job-search-card__listdate, .job-search-card__listdate--new, .job-card-container__metadata-item, .posted-time-ago__text, [data-test*="posted" i]')
        const fromCard = readFromElement(timeEl)
        if (fromCard) return fromCard
      }

      // Right-pane/detail root candidates
      const detailCandidates = [
        '.jobs-unified-top-card',
        '[data-testid="job-details-jobs-unified-top-card__primary-description"]',
        '.job-details-jobs-unified-top-card__container--two-pane',
        '.job-details-jobs-unified-top-card__title-container',
        '.scaffold-layout__detail',
        '.jobs-search__job-details',
        '.two-pane-serp-page__detail-view',
        '#job-details'
      ]
      let detail: HTMLElement | null = null
      for (const sel of detailCandidates) {
        const el = doc.querySelector(sel) as HTMLElement | null
        if (el) { detail = el; break }
      }
      if (detail && !detail.matches('.jobs-unified-top-card')) {
        const narrowed = detail.querySelector('.jobs-unified-top-card') as HTMLElement | null
        if (narrowed) detail = narrowed
      }
      if (detail) {
        const jobLink = detail.querySelector(`a[href*="/jobs/view/${effectiveJobId}"]`)
        const scoped = (jobLink && jobLink.closest('.jobs-unified-top-card')) || detail
        const timeEl = scoped.querySelector?.('time[datetime], .posted-time-ago__text, [data-test*="posted" i], [data-testid*="posted" i], .jobs-unified-top-card__posted-date, .jobs-unified-top-card__subtitle-secondary-grouping, span.t-black--light')
        const fromDetail = readFromElement(timeEl)
        if (fromDetail) return fromDetail
        // Regex scan for text-only patterns
        const candidates = Array.from(scoped.querySelectorAll('span,div,li')) as HTMLElement[]
        for (const el of candidates) {
          const t = (el.textContent || '').trim()
          if (/(^|\b)(active\s+)?(\d+)\s*(minute|minutes|min|mins|hour|hours|hr|hrs|day|days|week|weeks|wk|wks|month|months|mo|mos|year|years|yr|yrs)\s+ago\b/i.test(t)
            || /(just posted|posted today|yesterday)/i.test(t)
            || /posted\s+on\s+/i.test(t)
          ) {
            return t
          }
        }
      }
    }

    // 2) No URL jobId: fall back to left-rail selected item (search pages)
    if (!effectiveJobId && selected) {
      const dateEl = selected.querySelector('time[datetime], .job-search-card__listdate, .job-search-card__listdate--new, .job-card-container__metadata-item, .posted-time-ago__text, [data-test*="posted" i]')
      const fromSelected = readFromElement(dateEl)
      if (fromSelected) return fromSelected
      const tSel = (selected.textContent || '').trim()
      if (tSel) return tSel
    }

    // 3) No generic time fallback when not anchored; avoid false positives
    return null
  } catch {
    return null
  }
}


