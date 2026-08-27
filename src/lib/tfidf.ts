/**
 * Tiny offline TF-IDF used when Gemini is down.
 * Ranks job-description tokens so generic “team / benefits / looking” filler
 * loses to distinctive skills.
 */

const STOP = new Set([
  'about', 'after', 'also', 'been', 'being', 'could', 'from', 'have', 'into', 'just',
  'like', 'make', 'more', 'most', 'other', 'over', 'some', 'such', 'than', 'that',
  'their', 'them', 'then', 'there', 'these', 'they', 'this', 'through', 'very',
  'what', 'when', 'where', 'which', 'while', 'will', 'with', 'would', 'your',
  'and', 'the', 'for', 'are', 'but', 'not', 'you', 'all', 'any', 'can', 'our',
])

const GENERIC_JOB_CORPUS = [
  'we are looking for a team player to join our growing company',
  'competitive salary and benefits remote hybrid office culture',
  'equal opportunity employer please apply today and grow with us',
  'work with stakeholders across the business in a fast paced environment',
]

export type TfidfOptions = {
  maxTerms?: number
  extraCorpus?: string[]
}

export function tokenizeForTfidf(text: string): string[] {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/g, ' ')
    .split(/\s+/)
    .map((word) => word.replace(/^[.-]+|[.-]+$/g, ''))
    .filter((word) => word.length >= 4 && !STOP.has(word))
}

export function tfidfTerms(document: string, options: TfidfOptions = {}): string[] {
  const maxTerms = options.maxTerms ?? 40
  const tokens = tokenizeForTfidf(document)
  const termFrequency = new Map<string, number>()
  for (const token of tokens) {
    termFrequency.set(token, (termFrequency.get(token) || 0) + 1)
  }

  const corpus = [document, ...GENERIC_JOB_CORPUS, ...(options.extraCorpus || [])]
  const tokenizedCorpus = corpus.map((entry) => new Set(tokenizeForTfidf(entry)))
  const unique = [...termFrequency.keys()]
  const ranked = unique.map((term) => {
    const docsWithTerm = tokenizedCorpus.filter((set) => set.has(term)).length
    const idf = Math.log((tokenizedCorpus.length + 1) / (docsWithTerm + 1)) + 1
    return { term, score: (termFrequency.get(term) || 0) * idf }
  })

  ranked.sort((left, right) => right.score - left.score)
  return ranked.slice(0, maxTerms).map((entry) => entry.term)
}
