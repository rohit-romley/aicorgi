import { isCompanyPeoplePage, mountCompanyDog } from './company-dog'
import { mountJobsCoach } from './jobs-coach'
import { isJobsSearchPage, isJobsViewPage, mountJobsDog } from './jobs-dog'
import { JOBS_COACH_ENABLED } from './runtime-flags'
import logger from '@/lib/logger'

function mountForCurrentPage(): void {
  if (!window.location.hostname.includes('linkedin.com')) return

  if (isJobsSearchPage() || isJobsViewPage()) {
    logger.log('aicorgi:router mount jobs dog')
    mountJobsDog()
    if (JOBS_COACH_ENABLED) mountJobsCoach()
    return
  }

  if (isCompanyPeoplePage()) {
    logger.log('aicorgi:router mount company dog')
    mountCompanyDog()
    if (JOBS_COACH_ENABLED) mountJobsCoach()
  }
}

export function startContentRouter(): void {
  mountForCurrentPage()

  let lastUrl = window.location.href
  window.setInterval(() => {
    const now = window.location.href
    if (now === lastUrl) return
    lastUrl = now
    mountForCurrentPage()
  }, 800)
}
