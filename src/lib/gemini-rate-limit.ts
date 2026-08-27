// Gemini API rate limiting and caching for background service worker
// Enforces conservative free-tier limits to prevent quota exhaustion

export interface RateLimitConfig {
  perTabCooldownMs: number
  globalMaxPerMinute: number
  dailyMaxAnalyses: number
  timeoutMs: number
  storageKey?: string
}

export const DEFAULT_RATE_LIMIT_CONFIG: RateLimitConfig = {
  perTabCooldownMs: 20000, // 20s between requests per tab
  globalMaxPerMinute: 6, // Conservative global limit
  dailyMaxAnalyses: 50, // Daily cap
  timeoutMs: 20000, // 20s request timeout
}

interface RequestEntry {
  timestamp: number
  tabId?: number
}

interface DailyUsage {
  date: string // YYYY-MM-DD
  count: number
}

export class GeminiRateLimiter {
  private config: RateLimitConfig
  private requestHistory: RequestEntry[] = []
  private tabLastRequest: Map<number, number> = new Map()
  private dailyUsage: DailyUsage | null = null
  private storageKey: string

  constructor(config: RateLimitConfig = DEFAULT_RATE_LIMIT_CONFIG) {
    this.config = config
    this.storageKey = config.storageKey || 'gemini_rate_limit_daily_v1'
    this.loadDailyUsage()
  }

  private async loadDailyUsage(): Promise<void> {
    try {
      const result = await chrome.storage.local.get([this.storageKey])
      if (result[this.storageKey]) {
        this.dailyUsage = result[this.storageKey] as DailyUsage
      }
    } catch (error) {
      console.warn('aicorgi:gemini:rate-limit:load-error', error)
    }
  }

  private async saveDailyUsage(): Promise<void> {
    if (!this.dailyUsage) return
    try {
      await chrome.storage.local.set({ [this.storageKey]: this.dailyUsage })
    } catch (error) {
      console.warn('aicorgi:gemini:rate-limit:save-error', error)
    }
  }

  private getTodayString(): string {
    return new Date().toISOString().split('T')[0]
  }

  private ensureDailyUsage(): void {
    const today = this.getTodayString()
    if (!this.dailyUsage || this.dailyUsage.date !== today) {
      this.dailyUsage = { date: today, count: 0 }
    }
  }

  async canRequest(tabId?: number): Promise<{ allowed: boolean; reason?: string }> {
    const now = Date.now()

    // Check daily limit
    this.ensureDailyUsage()
    if (this.dailyUsage!.count >= this.config.dailyMaxAnalyses) {
      return {
        allowed: false,
        reason: `Daily limit reached (${this.config.dailyMaxAnalyses} analyses per day). Try again tomorrow.`,
      }
    }

    // Check per-tab cooldown
    if (tabId !== undefined) {
      const lastRequest = this.tabLastRequest.get(tabId)
      if (lastRequest && now - lastRequest < this.config.perTabCooldownMs) {
        const remaining = Math.ceil((this.config.perTabCooldownMs - (now - lastRequest)) / 1000)
        return {
          allowed: false,
          reason: `Please wait ${remaining}s before analyzing again.`,
        }
      }
    }

    // Check global rate (requests per minute)
    const oneMinuteAgo = now - 60000
    this.requestHistory = this.requestHistory.filter(entry => entry.timestamp > oneMinuteAgo)
    
    if (this.requestHistory.length >= this.config.globalMaxPerMinute) {
      return {
        allowed: false,
        reason: 'Rate limit reached. Please wait a minute and try again.',
      }
    }

    return { allowed: true }
  }

  async recordRequest(tabId?: number): Promise<void> {
    const now = Date.now()
    this.requestHistory.push({ timestamp: now, tabId })
    
    if (tabId !== undefined) {
      this.tabLastRequest.set(tabId, now)
    }

    this.ensureDailyUsage()
    this.dailyUsage!.count++
    await this.saveDailyUsage()
  }

  async getDailyStats(): Promise<{ used: number; limit: number; date: string }> {
    this.ensureDailyUsage()
    return {
      used: this.dailyUsage!.count,
      limit: this.config.dailyMaxAnalyses,
      date: this.dailyUsage!.date,
    }
  }

  async resetDaily(): Promise<void> {
    this.dailyUsage = { date: this.getTodayString(), count: 0 }
    await this.saveDailyUsage()
  }
}

// Singleton instance
export const geminiRateLimiter = new GeminiRateLimiter()

// Simple in-memory cache for analysis results (keyed by content hash)
interface CacheEntry {
  result: any
  timestamp: number
  hash: string
}

export class AnalysisCache {
  private cache: Map<string, CacheEntry> = new Map()
  private maxAge: number
  private maxEntries: number

  constructor(options: { maxAgeMs?: number; maxEntries?: number } = {}) {
    this.maxAge = options.maxAgeMs ?? 24 * 60 * 60 * 1000
    this.maxEntries = options.maxEntries ?? 50
  }

  private simpleHash(str: string): string {
    let hash = 0
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i)
      hash = ((hash << 5) - hash) + char
      hash = hash & hash // Convert to 32bit integer
    }
    return Math.abs(hash).toString(36)
  }

  generateKey(resume: string, jd: string, model: string): string {
    // Create a stable hash from the inputs
    const combined = `${model}|${resume.slice(0, 1000)}|${jd.slice(0, 1000)}`
    return this.simpleHash(combined)
  }

  get(key: string): any | null {
    const entry = this.cache.get(key)
    if (!entry) return null

    // Check if expired
    if (Date.now() - entry.timestamp > this.maxAge) {
      this.cache.delete(key)
      return null
    }

    return entry.result
  }

  set(key: string, result: any): void {
    this.cache.set(key, {
      result,
      timestamp: Date.now(),
      hash: key,
    })

    if (this.cache.size > this.maxEntries) {
      const sortedEntries = Array.from(this.cache.entries()).sort((a, b) => a[1].timestamp - b[1].timestamp)
      const toDelete = sortedEntries.slice(0, this.cache.size - this.maxEntries)
      toDelete.forEach(([key]) => this.cache.delete(key))
    }
  }

  clear(): void {
    this.cache.clear()
  }
}

export const analysisCache = new AnalysisCache()

