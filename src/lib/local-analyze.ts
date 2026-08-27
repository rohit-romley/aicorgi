/**
 * Offline resume/JD match used when the analyze edge function is unreachable
 * or rejects the request. Same response shape as aicorgi-analyze.
 * JD terms are ranked with a tiny TF-IDF so generic posting filler drops out.
 */
import { tfidfTerms } from '@/lib/tfidf'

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

export function localAnalyze(resume: string, jd: string, style = 'standard'): LocalAnalyzeResult {
  const jdTerms = tfidfTerms(jd, { maxTerms: 40 })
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
