import { geminiRateLimiter, analysisCache } from '@/lib/gemini-rate-limit'
import {
  deleteTailoredResume,
  exportBackup,
  getAppliedJobs,
  getResumeText,
  getTailoredResume,
  saveResumeText,
  saveTailoredResume,
} from '@/lib/job-store'
import { localAnalyze } from '@/lib/local-analyze'
import { sanitizeMessageInput, sanitizeMessageInputConfigurable } from '@/lib/message-sanitize'

const MESSAGE_TYPES = [
  'SAVE_TAILOR_RESUME',
  'GET_TAILOR_RESUME',
  'ANALYZE_TAILOR_GEMINI',
  'SAVE_TAILORED_RESUME',
  'GET_TAILORED_RESUME',
  'DELETE_TAILORED_RESUME',
  'OPEN_DASHBOARD_RESUME_TAB',
  'OPEN_DASHBOARD_TAB',
  'OPEN_JOBS_APPLICATIONS_TAB',
  'GET_APPLIED_JOBS',
  'EXPORT_BACKUP',
  'DOG_ANALYTICS_EVENT',
  'DOG_ANALYTICS_FLUSH',
  'DOG_STATE_PUSH',
] as const

type MessageType = (typeof MESSAGE_TYPES)[number]

function isMessageType(type: unknown): type is MessageType {
  return typeof type === 'string' && (MESSAGE_TYPES as readonly string[]).includes(type)
}

function jobsPageUrl(tab: 'resume' | 'applications' | 'tailored'): string {
  return chrome.runtime.getURL(`jobs.html?tab=${tab}`)
}

async function openJobsTab(tab: 'resume' | 'applications' | 'tailored'): Promise<void> {
  await chrome.tabs.create({ url: jobsPageUrl(tab) })
}

async function handleAnalyzeTailorGemini(
  data: {
    resume?: string
    jd?: string
    model?: string
    action?: string
    style?: string
    tabId?: number
  },
  sendResponse: (response: unknown) => void
): Promise<void> {
  if (!data?.resume) {
    sendResponse({ success: false, error: 'Resume is required' })
    return
  }
  if (!data?.jd) {
    sendResponse({ success: false, error: 'Job description is required' })
    return
  }

  const resume = String(data.resume)
  const jd = String(data.jd)
  const model = data.model || (import.meta.env.VITE_GEMINI_MODEL || 'gemini-1.5-pro-latest')
  const action = data.action || 'analyze_and_fix'
  const style = data.style || 'standard'
  const tabId = data.tabId

  const cacheKey = analysisCache.generateKey(resume, jd, `${model}:${action}:${style}`)
  const cached = analysisCache.get(cacheKey)
  if (cached) {
    sendResponse({ success: true, result: { ...cached, fromCache: true } })
    return
  }

  const rateLimitCheck = await geminiRateLimiter.canRequest(tabId)
  if (!rateLimitCheck.allowed) {
    sendResponse({
      success: false,
      error: rateLimitCheck.reason || 'Rate limit exceeded',
      rateLimited: true,
    })
    return
  }
  await geminiRateLimiter.recordRequest(tabId)

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || ''
  const analyzeFn = import.meta.env.VITE_ANALYZE_FUNCTION || 'aicorgi-analyze'

  const finish = (result: {
    score: number
    gaps?: unknown
    suggestions?: unknown
    termsCovered?: unknown
    fixedResume?: { markdown?: string; text?: string }
    diag?: Record<string, unknown>
  }) => {
    const diagFromServer = result.diag || undefined
    const providerFromServer = typeof diagFromServer?.aiProvider === 'string'
      ? diagFromServer.aiProvider
      : undefined
    const serverModel = providerFromServer === 'groq'
      ? (diagFromServer?.groqModel || model)
      : providerFromServer === 'gemini'
        ? (diagFromServer?.geminiModel || model)
        : providerFromServer === 'fallback'
          ? 'local-fallback'
          : model

    const enhancedResult: Record<string, unknown> = {
      score: result.score,
      gaps: result.gaps || [],
      suggestions: result.suggestions || [],
      termsCovered: result.termsCovered || [],
      model: serverModel,
      diag: diagFromServer,
      provider: providerFromServer,
      timestamp: Date.now(),
      cacheKey,
    }
    if (result.fixedResume) {
      enhancedResult.fixedResume = {
        markdown: result.fixedResume.markdown,
        text: result.fixedResume.text,
        timestamp: Date.now(),
      }
    }
    analysisCache.set(cacheKey, enhancedResult)
    sendResponse({ success: true, result: enhancedResult })
  }

  if (supabaseUrl && supabaseAnonKey) {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 60000)
    try {
      const response = await fetch(`${supabaseUrl}/functions/v1/${analyzeFn}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          ...(String(import.meta.env.VITE_LOG_FULL_PROMPT || '').toLowerCase() === 'true'
            ? { 'x-log-prompt': 'true' }
            : {}),
        },
        body: JSON.stringify({
          resume,
          jd,
          model,
          action,
          style,
          includeMarkdown: true,
          userInfo: {},
        }),
        signal: controller.signal,
      })
      clearTimeout(timeoutId)
      if (response.ok) {
        const result = await response.json()
        if (result && typeof result.score === 'number') {
          finish(result)
          return
        }
      }
    } catch {
      clearTimeout(timeoutId)
    }
  }

  // Mockaccino's hosted function now requires a user JWT. AICorgi has no login,
  // so a local keyword tailor keeps Analyze working if the new function is down.
  finish(localAnalyze(resume, jd, style))
}

chrome.runtime.onMessage.addListener((request: { type?: string; data?: unknown; url?: string }, _sender, sendResponse) => {
  if (!request || !isMessageType(request.type)) {
    sendResponse({ success: false, error: 'Invalid message type' })
    return false
  }
  const messageType: MessageType = request.type

  let sanitizedData: unknown
  if (messageType === 'SAVE_TAILOR_RESUME' || messageType === 'SAVE_TAILORED_RESUME') {
    sanitizedData = request.data
      ? sanitizeMessageInputConfigurable(request.data, { maxLen: 200000, preserveNewlines: true })
      : null
  } else if (messageType === 'ANALYZE_TAILOR_GEMINI') {
    sanitizedData = request.data
      ? sanitizeMessageInputConfigurable(request.data, { maxLen: 500000, preserveNewlines: true })
      : null
  } else {
    sanitizedData = request.data ? sanitizeMessageInput(request.data) : null
  }

  const data = (sanitizedData || {}) as Record<string, unknown>

  switch (messageType) {
    case 'OPEN_DASHBOARD_RESUME_TAB':
      openJobsTab('resume')
        .then(() => sendResponse({ success: true }))
        .catch((error) => sendResponse({ success: false, error: String(error) }))
      return true
    case 'OPEN_DASHBOARD_TAB': {
      const rawUrl = typeof request.url === 'string' ? request.url : ''
      let tab: 'resume' | 'applications' | 'tailored' = 'tailored'
      const extra = new URLSearchParams()
      try {
        const parsed = new URL(rawUrl, 'https://aicorgi.local')
        const requested = parsed.searchParams.get('tab')
        if (requested === 'resume' || requested === 'applications' || requested === 'tailored') {
          tab = requested
        }
        for (const key of ['jobKey', 'jobId', 'title', 'company']) {
          const value = parsed.searchParams.get(key)
          if (value) extra.set(key, value)
        }
      } catch {
        extra.delete('jobKey')
      }
      extra.set('tab', tab)
      chrome.tabs.create({ url: chrome.runtime.getURL(`jobs.html?${extra.toString()}`) })
        .then(() => sendResponse({ success: true }))
        .catch((error) => sendResponse({ success: false, error: String(error) }))
      return true
    }
    case 'OPEN_JOBS_APPLICATIONS_TAB':
      openJobsTab('applications')
        .then(() => sendResponse({ success: true }))
        .catch((error) => sendResponse({ success: false, error: String(error) }))
      return true
    case 'SAVE_TAILOR_RESUME':
      saveResumeText(String(data.text || ''))
        .then(() => sendResponse({ success: true, text: String(data.text || '') }))
        .catch((error) => sendResponse({ success: false, error: String(error) }))
      return true
    case 'GET_TAILOR_RESUME':
      getResumeText()
        .then((text) => sendResponse({ success: true, text }))
        .catch((error) => sendResponse({ success: false, error: String(error) }))
      return true
    case 'SAVE_TAILORED_RESUME':
      saveTailoredResume({
        jobKey: String(data.jobKey || ''),
        jobId: (data.jobId as string | null) || null,
        content: String(data.content || ''),
        title: (data.title as string | null) || null,
        company: (data.company as string | null) || null,
        jobUrl: (data.jobUrl as string | null) || null,
        metadata: (data.metadata as Record<string, unknown>) || {},
        status: (data.status as 'ready' | 'generating' | 'failed') || 'ready',
      })
        .then((saved) => sendResponse({ success: true, data: saved }))
        .catch((error) => sendResponse({ success: false, error: String(error), code: 'UNEXPECTED' }))
      return true
    case 'GET_TAILORED_RESUME':
      getTailoredResume(String(data.jobKey || ''))
        .then((result) => sendResponse({ success: true, ...result }))
        .catch((error) => sendResponse({ success: false, error: String(error) }))
      return true
    case 'DELETE_TAILORED_RESUME':
      deleteTailoredResume(String(data.jobKey || ''))
        .then(() => sendResponse({ success: true }))
        .catch((error) => sendResponse({ success: false, error: String(error) }))
      return true
    case 'GET_APPLIED_JOBS':
      getAppliedJobs({
        search: typeof data.search === 'string' ? data.search : undefined,
        sort: typeof data.sort === 'string' ? (data.sort as never) : undefined,
      })
        .then((jobs) => sendResponse({ success: true, jobs }))
        .catch((error) => sendResponse({ success: false, error: String(error) }))
      return true
    case 'EXPORT_BACKUP':
      exportBackup()
        .then((backup) => sendResponse({ success: true, backup }))
        .catch((error) => sendResponse({ success: false, error: String(error) }))
      return true
    case 'ANALYZE_TAILOR_GEMINI':
      handleAnalyzeTailorGemini(data, sendResponse)
      return true
    case 'DOG_ANALYTICS_EVENT':
    case 'DOG_ANALYTICS_FLUSH':
    case 'DOG_STATE_PUSH':
      sendResponse({ success: true })
      return false
    default: {
      const _never: never = messageType
      sendResponse({ success: false, error: `Unhandled ${_never}` })
      return false
    }
  }
})
