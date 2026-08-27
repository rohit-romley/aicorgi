/**
 * Input sanitization and validation utilities for Mockaccino Chrome Extension
 * Provides secure handling of user-generated content and external data
 */

// HTML entity encoding map for XSS prevention
const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#x27;',
  '/': '&#x2F;',
}

/**
 * Sanitizes HTML content by encoding dangerous characters
 * Prevents XSS attacks in user-generated content
 */
export const sanitizeHtml = (input: string): string => {
  if (typeof input !== 'string') return ''
  
  return input.replace(/[&<>"'/]/g, (char) => HTML_ENTITIES[char] || char)
}

/**
 * Sanitizes text input by removing dangerous characters and limiting length
 * Suitable for user names, descriptions, and other text fields
 */
export const sanitizeText = (input: string, maxLength: number = 500): string => {
  if (typeof input !== 'string') return ''
  
  // Remove control characters, null bytes, and other dangerous characters
  let sanitized = input.replace(/[\x00-\x1F\x7F-\x9F]/g, '')
  
  // Remove potential script injection patterns
  sanitized = sanitized.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
  sanitized = sanitized.replace(/javascript:/gi, '')
  sanitized = sanitized.replace(/on\w+\s*=/gi, '')
  
  // Trim whitespace and limit length
  sanitized = sanitized.trim().substring(0, maxLength)
  
  return sanitized
}

/**
 * Sanitizes multiline text while preserving newlines and formatting
 * Suitable for large text blocks like resumes, cover letters, job descriptions
 * Preserves \n and \r but removes other control characters
 */
export const sanitizeMultilineText = (input: string, maxLength: number = 200000): string => {
  if (typeof input !== 'string') return ''
  
  // Remove control characters EXCEPT newlines (0x0A) and carriage returns (0x0D)
  // Pattern excludes \n (0x0A) and \r (0x0D) from the 0x00-0x1F range
  let sanitized = input.replace(/[\x00-\x09\x0B\x0C\x0E-\x1F\x7F-\x9F]/g, '')
  
  // Remove potential script injection patterns
  sanitized = sanitized.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
  sanitized = sanitized.replace(/javascript:/gi, '')
  sanitized = sanitized.replace(/on\w+\s*=/gi, '')
  
  // Do NOT trim - preserve leading/trailing whitespace and newlines
  // Only limit length
  sanitized = sanitized.substring(0, maxLength)
  
  return sanitized
}

/**
 * Validates and sanitizes LinkedIn profile URLs
 * Ensures URLs are legitimate LinkedIn profile URLs
 */
export const sanitizeLinkedInUrl = (url: string): string | null => {
  if (typeof url !== 'string') return null
  
  try {
    // Handle relative URLs by converting to absolute
    let fullUrl = url
    if (url.startsWith('/')) {
      fullUrl = `https://www.linkedin.com${url}`
    } else if (!url.startsWith('http')) {
      fullUrl = `https://www.linkedin.com/in/${url}`
    }
    
    const urlObj = new URL(fullUrl)
    
    // Validate domain - only allow LinkedIn
    if (!urlObj.hostname.endsWith('linkedin.com')) {
      return null
    }
    
    // Validate path patterns for LinkedIn profiles
    const validPatterns = [
      /^\/in\/[a-zA-Z0-9-_]+\/?$/,
      /^\/profile\/view\?id=[a-zA-Z0-9-_]+$/,
    ]
    
    const hasValidPattern = validPatterns.some(pattern => pattern.test(urlObj.pathname))
    if (!hasValidPattern && !urlObj.pathname.includes('/in/')) {
      return null
    }
    
    // Remove query parameters for privacy (except necessary ones)
    urlObj.search = ''
    urlObj.hash = ''
    
    return urlObj.toString()
  } catch (error) {
    return null
  }
}

/**
 * Extracts and validates LinkedIn ID from various URL formats
 * Returns sanitized LinkedIn ID or null if invalid
 */
export const extractLinkedInId = (url: string): string | null => {
  if (typeof url !== 'string') return null
  
  const sanitizedUrl = sanitizeLinkedInUrl(url)
  if (!sanitizedUrl) return null
  
  try {
    const urlObj = new URL(sanitizedUrl)
    
    // Extract from /in/ pattern
    const inMatch = urlObj.pathname.match(/\/in\/([a-zA-Z0-9-_]+)/)
    if (inMatch) {
      return sanitizeText(inMatch[1], 100) // LinkedIn IDs are typically under 100 chars
    }
    
    // Extract from profile view pattern
    const profileMatch = urlObj.pathname.match(/\/profile\/view/) && urlObj.searchParams.get('id')
    if (profileMatch) {
      return sanitizeText(profileMatch, 100)
    }
    
    return null
  } catch (error) {
    return null
  }
}

/**
 * Sanitizes karma transaction data
 * Ensures karma amounts are within valid ranges and reasons are safe
 */
export const sanitizeKarmaData = (data: {
  reason: string
  points: number
  description?: string
}): {
  reason: string
  points: number
  description?: string
} | null => {
  // Validate karma points (must be positive and within reasonable limits)
  if (typeof data.points !== 'number' || data.points < 1 || data.points > 1000) {
    return null
  }
  
  // Validate reason
  const validReasons = [
    'resumeReview',
    'mockInterview', 
    'referralExchange',
    'resume_review_help',
    'mock_interview_help',
    'referral_exchange_help',
    'connection',
    'bonus'
  ]
  
  if (!validReasons.includes(data.reason)) {
    return null
  }
  
  return {
    reason: data.reason,
    points: Math.floor(data.points), // Ensure integer
    description: data.description ? sanitizeText(data.description, 200) : undefined
  }
}

/**
 * Sanitizes Chrome message data
 * Validates and cleans data passed between extension components
 */
export const sanitizeMessageData = (data: any): any => {
  if (data === null || data === undefined) return data
  
  if (typeof data === 'string') {
    return sanitizeText(data, 10000) // Allow longer text for message data
  }
  
  if (typeof data === 'number') {
    return isFinite(data) ? data : 0
  }
  
  if (typeof data === 'boolean') {
    return data
  }
  
  if (Array.isArray(data)) {
    return data.map(item => sanitizeMessageData(item)).slice(0, 1000) // Limit array size
  }
  
  if (typeof data === 'object') {
    const sanitized: Record<string, any> = {}
    let keyCount = 0
    
    for (const [key, value] of Object.entries(data)) {
      if (keyCount >= 100) break // Limit object size
      
      const sanitizedKey = sanitizeText(key, 50)
      if (sanitizedKey) {
        sanitized[sanitizedKey] = sanitizeMessageData(value)
        keyCount++
      }
    }
    
    return sanitized
  }
  
  return null // Unknown type
}

/**
 * Validates referral code format
 * Ensures referral codes match expected pattern
 */
export const validateReferralCode = (code: string): boolean => {
  if (typeof code !== 'string') return false
  
  // Referral codes should be alphanumeric, 6-12 characters
  const referralPattern = /^[A-Z0-9]{6,12}$/
  return referralPattern.test(code.toUpperCase())
}

/**
 * Sanitizes user preferences object
 * Ensures only valid preferences with boolean values
 */
export const sanitizeUserPreferences = (prefs: any): {
  mockInterview: boolean
  referralExchange: boolean
  resumeReview: boolean
} => {
  return {
    mockInterview: Boolean(prefs?.mockInterview),
    referralExchange: Boolean(prefs?.referralExchange),
    resumeReview: Boolean(prefs?.resumeReview)
  }
}

/**
 * Rate limiting validation for user inputs
 * Prevents spam and abuse
 */
export const validateInputRate = (() => {
  const inputCounts = new Map<string, { count: number, resetTime: number }>()
  
  return (userId: string, maxPerMinute: number = 30): boolean => {
    const now = Date.now()
    const userData = inputCounts.get(userId)
    
    if (!userData || now > userData.resetTime) {
      // Reset or initialize counter
      inputCounts.set(userId, { count: 1, resetTime: now + 60000 }) // 1 minute
      return true
    }
    
    if (userData.count >= maxPerMinute) {
      return false // Rate limit exceeded
    }
    
    userData.count++
    return true
  }
})()

/**
 * Content Security Policy validation
 * Ensures content meets CSP requirements
 */
export const validateCSP = (content: string): boolean => {
  // Check for dangerous patterns that would violate CSP
  const dangerousPatterns = [
    /javascript:/i,
    /data:text\/html/i,
    /vbscript:/i,
    /<script/i,
    /on\w+\s*=/i,
    /eval\(/i,
    /Function\(/i
  ]
  
  return !dangerousPatterns.some(pattern => pattern.test(content))
}

/**
 * Sanitizes and formats a human display name
 * - Removes control chars, emojis, URLs, and HTML
 * - Normalizes quotes/hyphens, collapses whitespace
 * - Keeps Unicode letters plus hyphen and apostrophe
 * - Title-cases words while preserving short acronyms (≤3 chars)
 * - Trims to 80 characters
 */
export const sanitizeDisplayName = (name: string): string => {
  if (typeof name !== 'string') return ''

  try {
    // Remove control characters
    let cleaned = name.replace(/[\x00-\x1F\x7F-\x9F]/g, '')

    // Normalize unicode (e.g., curly quotes) and strip combining marks
    cleaned = cleaned.normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '') // remove diacritics
      .replace(/[’‘`´]/g, "'") // unify apostrophes
      .replace(/[–—−]/g, '-')    // unify hyphens/dashes

    // Remove HTML tags and scriptable content
    cleaned = cleaned.replace(/<[^>]*>/g, '')

    // Remove URLs and obvious code-like fragments
    cleaned = cleaned.replace(/https?:\/\/\S+/gi, '')
      .replace(/www\.[^\s]+/gi, '')
      .replace(/javascript:/gi, '')

    // Keep only letters, spaces, hyphens, apostrophes (Unicode letters allowed)
    cleaned = cleaned.replace(/[^ \p{L}'-]+/gu, ' ')

    // Collapse and trim whitespace
    cleaned = cleaned.replace(/\s+/g, ' ').trim()

    if (!cleaned) return ''

    // Title-case words, preserve short acronyms (<=3 chars all caps)
    const words = cleaned.split(' ').map(w => {
      const word = w.trim()
      if (!word) return ''
      const isAcronym = word.length <= 3 && /^[A-Z]{2,3}$/.test(word)
      if (isAcronym) return word
      const first = word.charAt(0).toUpperCase()
      const rest = word.slice(1).toLowerCase()
      return first + rest
    }).filter(Boolean)

    let result = words.join(' ')

    // Final length clamp
    if (result.length > 80) result = result.slice(0, 80).trim()

    return result
  } catch {
    return ''
  }
}

export default {
  sanitizeHtml,
  sanitizeText,
  sanitizeMultilineText,
  sanitizeLinkedInUrl,
  extractLinkedInId,
  sanitizeDisplayName,
  sanitizeKarmaData,
  sanitizeMessageData,
  validateReferralCode,
  sanitizeUserPreferences,
  validateInputRate,
  validateCSP
}