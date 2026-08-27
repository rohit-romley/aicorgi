/**
 * Offline resume/JD match used when the analyze edge function is unreachable
 * or rejects the request. Same response shape as aicorgi-analyze.
 */
const STOP = new Set([
  'about', 'after', 'also', 'been', 'being', 'could', 'from', 'have', 'into', 'just',
  'like', 'make', 'more', 'most', 'other', 'over', 'some', 'such', 'than', 'that',
  'their', 'them', 'then', 'there', 'these', 'they', 'this', 'through', 'very',
  'what', 'when', 'where', 'which', 'while', 'will', 'with', 'would', 'your',
  'and', 'the', 'for', 'are', 'but', 'not', 'you', 'all', 'any', 'can', 'our',
])

export type LocalAnalyzeResult = {
  score: number
  gaps: string[]
  suggestions: string[]
  termsCovered: string[]
  fixedResume: {
    markdown: string
    text: string
  }
  diag: {
    aiProvider: 'fallback'
    style: string
  }
}

function keywords(text: string): string[] {
  const words = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length >= 4 && !STOP.has(word))
  return [...new Set(words)].slice(0, 40)
}

export function localAnalyze(resume: string, jd: string, style = 'standard'): LocalAnalyzeResult {
  const jdTerms = keywords(jd)
  const resumeLower = resume.toLowerCase()
  const termsCovered = jdTerms.filter((term) => resumeLower.includes(term))
  const gaps = jdTerms.filter((term) => !resumeLower.includes(term)).slice(0, 8)
  const score = jdTerms.length === 0
    ? 50
    : Math.round((termsCovered.length / jdTerms.length) * 100)

  const emphasis = termsCovered.slice(0, 8).join(', ')
  const markdown = [
    '# Tailored Resume',
    '',
    emphasis
      ? `## Summary\nResume aligned to this role. Emphasized: **${emphasis}**.`
      : '## Summary\nResume prepared for this application.',
    '',
    resume.trim(),
    '',
    gaps.length ? `## Keywords to add if true\n- ${gaps.join('\n- ')}` : '',
  ].filter(Boolean).join('\n')

  return {
    score,
    gaps,
    suggestions: [
      'Lead with the skills that appear in the job description.',
      'Keep every bullet factual — do not invent experience.',
      style === 'concise'
        ? 'Shorten bullets to one or two lines.'
        : 'Mirror the job wording where it matches your work.',
    ],
    termsCovered,
    fixedResume: {
      markdown,
      text: markdown.replace(/[#*_]/g, ''),
    },
    diag: { aiProvider: 'fallback', style },
  }
}
