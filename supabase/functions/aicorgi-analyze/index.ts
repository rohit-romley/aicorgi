const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const STOP = new Set([
  'about', 'after', 'also', 'been', 'being', 'could', 'from', 'have', 'into', 'just',
  'like', 'make', 'more', 'most', 'other', 'over', 'some', 'such', 'than', 'that',
  'their', 'them', 'then', 'there', 'these', 'they', 'this', 'through', 'very',
  'what', 'when', 'where', 'which', 'while', 'will', 'with', 'would', 'your',
  'and', 'the', 'for', 'are', 'but', 'not', 'you', 'all', 'any', 'can', 'our',
])

function keywords(text: string): string[] {
  const words = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length >= 4 && !STOP.has(word))
  return [...new Set(words)].slice(0, 40)
}

function fallbackAnalyze(resume: string, jd: string, style: string) {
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
      style === 'concise' ? 'Shorten bullets to one or two lines.' : 'Mirror the job’s wording where it matches your work.',
    ],
    termsCovered,
    fixedResume: {
      markdown,
      text: markdown.replace(/[#*_]/g, ''),
    },
    diag: { aiProvider: 'fallback', style },
  }
}

async function callGemini(resume: string, jd: string, style: string, model: string) {
  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) return null

  const system = `You are an expert resume tailor. Output strict JSON only with keys score, gaps, suggestions, termsCovered, fixedResume.markdown, fixedResume.text. No fabrication. Style: ${style}.`
  const user = `Original Resume:\n${resume}\n\nTarget Job Description:\n${jd}`
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: `${system}\n\n${user}` }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 3072 },
    }),
  })
  if (!resp.ok) return null
  const data = await resp.json()
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || ''
  const jsonText = String(text).replace(/^```json\s*|```$/g, '').trim()
  const parsed = JSON.parse(jsonText)
  return {
    score: Math.max(0, Math.min(100, Number(parsed.score) || 0)),
    gaps: (Array.isArray(parsed.gaps) ? parsed.gaps : []).slice(0, 10).map(String),
    suggestions: (Array.isArray(parsed.suggestions) ? parsed.suggestions : []).slice(0, 3).map(String),
    termsCovered: (Array.isArray(parsed.termsCovered) ? parsed.termsCovered : []).slice(0, 20).map(String),
    fixedResume: {
      markdown: parsed.fixedResume?.markdown ? String(parsed.fixedResume.markdown) : undefined,
      text: parsed.fixedResume?.text ? String(parsed.fixedResume.text) : undefined,
    },
    diag: { aiProvider: 'gemini', geminiModel: model },
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const body = await req.json()
    const resume = String(body.resume || '')
    const jd = String(body.jd || '')
    const style = String(body.style || 'standard')
    const model = String(body.model || Deno.env.get('GEMINI_MODEL') || 'gemini-1.5-pro-latest')
    if (!resume || !jd) {
      return new Response(JSON.stringify({ error: 'Missing resume or jd' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    let result = null
    try {
      result = await callGemini(resume, jd, style, model)
    } catch {
      result = null
    }
    if (!result || !result.fixedResume?.markdown) {
      result = fallbackAnalyze(resume, jd, style)
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'analyze failed' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
