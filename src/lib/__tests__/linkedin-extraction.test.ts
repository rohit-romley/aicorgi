import { afterEach, describe, expect, it } from 'vitest'
import {
  extractJobMeta,
  getCurrentJobIdFromUrl,
  hasSelectedJob,
} from '@/lib/linkedin-extraction'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('getCurrentJobIdFromUrl', () => {
  it('reads currentJobId from a search-results URL', () => {
    window.history.replaceState({}, '', '/jobs/search-results/?currentJobId=4457164633&keywords=developer')
    expect(getCurrentJobIdFromUrl(document)).toEqual({ id: '4457164633', source: 'query' })
  })

  it('reads jobId when LinkedIn omits currentJobId', () => {
    window.history.replaceState({}, '', '/jobs/search-results/?keywords=developer&jobId=998877')
    expect(getCurrentJobIdFromUrl(document).id).toBe('998877')
  })

  it('reads the selected card id when the URL has no job param', () => {
    window.history.replaceState({}, '', '/jobs/search-results/?keywords=developer')
    document.body.innerHTML = `
      <li class="jobs-search-results__list-item--active" data-occludable-job-id="112233">
        <a href="/jobs/view/112233">Senior Analyst Developer</a>
      </li>
    `
    const resolved = getCurrentJobIdFromUrl(document)
    expect(resolved.id).toBe('112233')
    expect(hasSelectedJob(document)).toEqual({ selected: true, jobId: '112233' })
  })
})

describe('extractJobMeta', () => {
  it('reads title and company from document.title on hashed LinkedIn jobs pages', () => {
    const previous = document.title
    document.title = 'Staff Software Developer | Clio | LinkedIn'
    document.body.innerHTML = '<main></main>'
    expect(extractJobMeta(document)).toEqual({
      jobTitle: 'Staff Software Developer',
      companyName: 'Clio',
    })
    document.title = previous
  })

  it('reads title and company from the modern jobs detail pane', () => {
    document.body.innerHTML = `
      <div class="scaffold-layout__detail">
        <h1 class="t-24 t-bold inline">Senior Analyst Developer</h1>
        <a href="/company/asset-inventories/">Asset Inventories</a>
        <button class="jobs-apply-button">Easy Apply</button>
      </div>
    `
    expect(extractJobMeta(document)).toEqual({
      jobTitle: 'Senior Analyst Developer',
      companyName: 'Asset Inventories',
    })
  })
})
