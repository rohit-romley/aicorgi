export type DogEventType =
  | 'job_started'
  | 'job_viewed'
  | 'coach_consent'
  | 'step_completed'
  | 'job_abandoned'
  | 'job_completed'
  | 'freshness_seen'
  | 'people_page_opened'
  | 'assistant_message_shown'

export interface DogAnalyticsEvent {
  type: DogEventType
  userId?: string
  jobKey?: string
  jobUrl?: string
  jobId?: string
  title?: string
  company?: string
  payload?: unknown
  ts?: number
}

/** Local-only: do not upload coach events. */
export async function emitDogEvent(_evt: DogAnalyticsEvent): Promise<void> {
  return
}

export async function flushDogEvents(): Promise<void> {
  return
}
