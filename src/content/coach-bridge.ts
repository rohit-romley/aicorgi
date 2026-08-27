let resumeCoach: (() => void) | null = null

export function registerCoachResume(fn: (() => void) | null): void {
  resumeCoach = fn
}

export function requestCoachResume(): void {
  if (resumeCoach) resumeCoach()
}
