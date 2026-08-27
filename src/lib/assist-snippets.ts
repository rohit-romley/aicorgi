/**
 * Pulls paste-ready pieces from a tailored resume so the user can copy them.
 * The extension never pastes into LinkedIn for the user.
 */

export function extractKeywordSuggestions(markdown: string): string[] {
  const section = sectionAfterHeading(markdown, /keywords to add if true/i)
  if (!section) return []
  return section
    .split('\n')
    .map((line) => line.replace(/^\s*[-*]\s+/, '').trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'))
}

export function extractSummarySnippet(markdown: string): string {
  const section = sectionAfterHeading(markdown, /^summary$/i)
  if (!section) return ''
  return stripMarkdown(section).trim()
}

export function extractResumeBullets(markdown: string): string[] {
  const seen = new Set<string>()
  const bullets: string[] = []
  for (const line of String(markdown || '').split('\n')) {
    const heading = line.replace(/^#+\s*/, '').trim()
    if (/keywords to add if true/i.test(heading)) break
    const match = line.match(/^\s*[-*]\s+(.+\S)\s*$/)
    if (!match) continue
    const text = stripMarkdown(match[1]).trim()
    if (!text || seen.has(text.toLowerCase())) continue
    seen.add(text.toLowerCase())
    bullets.push(text)
  }
  return bullets
}

export function buildCoverLetterSnippet(input: {
  title?: string
  company?: string
  summary?: string
  keywords?: string[]
}): string {
  const role = input.title ? `the ${input.title} role` : 'this role'
  const at = input.company ? ` at ${input.company}` : ''
  const emphasis = input.summary
    ? stripMarkdown(input.summary)
    : 'I tailored my resume to this posting and can walk through the overlap.'
  const keywordLine = input.keywords && input.keywords.length > 0
    ? ` I can speak to ${input.keywords.slice(0, 4).join(', ')} if useful.`
    : ''
  return `Hi — I'm applying for ${role}${at}. ${emphasis}${keywordLine}\n\nYou click Apply; this note is only a draft for you to edit.`
}

function sectionAfterHeading(markdown: string, heading: RegExp): string {
  const lines = String(markdown || '').split('\n')
  let start = -1
  for (let index = 0; index < lines.length; index += 1) {
    const headingText = lines[index].replace(/^#+\s*/, '').trim()
    if (heading.test(headingText)) {
      start = index + 1
      break
    }
  }
  if (start < 0) return ''
  const collected: string[] = []
  for (let index = start; index < lines.length; index += 1) {
    if (/^#+\s+/.test(lines[index])) break
    collected.push(lines[index])
  }
  return collected.join('\n').trim()
}

function stripMarkdown(value: string): string {
  return String(value || '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[#_]/g, '')
    .trim()
}
