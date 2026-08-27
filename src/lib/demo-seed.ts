import { LABELED_SAMPLE_RESUME } from '@/lib/labeled-sample-resume'
import { getResumeText, saveResumeText, saveTailoredResume } from '@/lib/job-store'
import { isWebDemo } from '@/lib/ensure-web-chrome'
import type { JobCoachRecord } from '@/types/coaching'

const DEMO_JOB_KEY = 'li_job:4457164633'
const DEMO_COACH_KEY = 'jobs_coach:li_job:4457164633'

const DEMO_TAILORED = `# Tailored Resume

## Summary
Resume aligned to this role. Emphasized: **operations, scorecards, writing**.

${LABELED_SAMPLE_RESUME}

## Keywords to add if true
- stakeholder
- onsite
- typescript
`

/**
 * Seeds labeled sample data for the public dashboard demo.
 * Skips when a real resume is already stored.
 */
export async function seedDemoIfNeeded(): Promise<boolean> {
  if (!isWebDemo()) return false
  const existing = await getResumeText()
  if (existing.trim()) return false

  await saveResumeText(LABELED_SAMPLE_RESUME)

  const now = Date.now()
  const coach: JobCoachRecord = {
    jobUrl: 'https://www.linkedin.com/jobs/view/4457164633',
    jobTitle: 'Senior Project Manager',
    companyName: 'Envest Corp.',
    applied: true,
    appliedAt: now,
    lastCompletedStep: 'S1_APPLY',
    currentStatus: 'in_progress',
    createdAt: now,
    updatedAt: now,
    resumeAvailable: true,
    analysis: {
      score: 18,
      gaps: ['stakeholder', 'onsite'],
      suggestions: ['Lead with operations scorecards.', 'Keep every bullet factual.'],
      model: 'local-fallback',
      timestamp: now,
      cacheKey: 'demo',
    },
    fixedResume: {
      markdown: DEMO_TAILORED,
      text: DEMO_TAILORED,
      timestamp: now,
    },
  }
  await chrome.storage.local.set({ [DEMO_COACH_KEY]: coach })
  await saveTailoredResume({
    jobKey: DEMO_JOB_KEY,
    jobId: '4457164633',
    content: DEMO_TAILORED,
    title: 'Senior Project Manager',
    company: 'Envest Corp.',
    jobUrl: coach.jobUrl,
    metadata: {
      matchScore: 18,
      skillsGaps: ['stakeholder', 'onsite'],
      suggestions: coach.analysis?.suggestions || [],
    },
    status: 'ready',
  })
  return true
}
