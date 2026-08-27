export const JOBS_DOG_HOST_ID = 'aicorgi-jobs-dog-host'
export const COMPANY_DOG_HOST_ID = 'aicorgi-company-dog-host'

/**
 * Drop leftover dog hosts before mounting.
 * After an extension reload the old host stays in the page, but its
 * content-script world is dead — so the Corgi remains and the plan cannot attach.
 */
export function replaceDogHost(id: string, extraIds: string[] = []): HTMLElement {
  const suffix = id.endsWith('-jobs-dog-host')
    ? '-jobs-dog-host'
    : id.endsWith('-company-dog-host')
      ? '-company-dog-host'
      : null
  if (suffix) {
    document.querySelectorAll(`[id$="${suffix}"]`).forEach((node) => node.remove())
  }
  for (const extra of extraIds) {
    document.getElementById(extra)?.remove()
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
