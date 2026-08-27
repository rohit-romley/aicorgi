/**
 * Honest copy for keyword-overlap scores.
 * Low percentages are expected on long job posts; the number is not a hireability verdict.
 */
export function matchScoreLabel(score: number): string {
  return `${Math.round(score)}% keyword overlap`
}

export function matchScoreExplanation(score: number): string {
  const extra = score < 16
    ? 'This one is in that range.'
    : 'Higher just means more overlapping tokens, not a hireability verdict.'
  return `Match = keyword overlap with this job description. 5–15% is normal. ${extra} Focus on “Keywords to add if true” below.`
}
