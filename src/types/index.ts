export interface JobDescriptionSection {
  heading: string
  text: string
  html?: string
}

export interface JobDescriptionExtract {
  text: string
  html?: string
  sections?: JobDescriptionSection[]
  truncated?: boolean
  updatedAt: number
}

export type { JobCoachRecord, CoachStep, CoachStatus } from './coaching'
