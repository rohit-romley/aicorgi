type SanitizeOptions = {
  maxLen?: number
  preserveNewlines?: boolean
}

export function sanitizeMessageInputConfigurable(input: unknown, opts: SanitizeOptions = {}): unknown {
  const maxLen = opts.maxLen ?? 4000
  if (input === null || input === undefined) return input
  if (typeof input === 'string') {
    if (opts.preserveNewlines) {
      return input.replace(/[\x00-\x09\x0B\x0C\x0E-\x1F\x7F-\x9F]/g, '').slice(0, maxLen)
    }
    return input.replace(/[\x00-\x1F\x7F-\x9F]/g, '').trim().slice(0, maxLen)
  }
  if (typeof input === 'number' || typeof input === 'boolean') return input
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeMessageInputConfigurable(item, opts)).slice(0, 100)
  }
  if (typeof input === 'object') {
    const sanitized: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
      const sanitizedKey = String(key).slice(0, 80)
      sanitized[sanitizedKey] = sanitizeMessageInputConfigurable(value, opts)
    }
    return sanitized
  }
  return null
}

export function sanitizeMessageInput(input: unknown): unknown {
  return sanitizeMessageInputConfigurable(input)
}
