export const JOBS_DOG_HOST_ID = 'aicorgi-jobs-dog-host'
export const COMPANY_DOG_HOST_ID = 'aicorgi-company-dog-host'
export const LEGACY_JOBS_DOG_HOST_ID = 'mockaccino-jobs-dog-host'
export const LEGACY_COMPANY_DOG_HOST_ID = 'mockaccino-company-dog-host'

/**
 * Drop leftover dog hosts before mounting.
 * After an extension reload the old host stays in the page, but its
 * content-script world is dead — so the Corgi remains and the plan cannot attach.
 */
export function replaceDogHost(id: string, legacyIds: string[] = []): HTMLElement {
  for (const legacy of legacyIds) {
    document.getElementById(legacy)?.remove()
  }
  document.getElementById(id)?.remove()
  const host = document.createElement('div')
  host.id = id
  return host
}

export function shouldRecheckCoach(
  previousKey: string | null,
  nextKey: string,
  alreadyShownForKey: boolean,
  bubbleVisible: boolean
): boolean {
  if (nextKey !== previousKey) return true
  if (alreadyShownForKey) return false
  return !bubbleVisible
}
