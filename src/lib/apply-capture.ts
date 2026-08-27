/**
 * Checklist of fields captured when the user marks “I've applied”.
 * Title and company come from the live LinkedIn DOM — we do not invent them.
 */

export type ApplyCapture = {
  title?: string
  company?: string
  jobUrl?: string
  capturedAt: number
}

export type ApplyCaptureRow = {
  id: 'title' | 'company' | 'url'
  label: string
  value: string
  captured: boolean
}

export function buildApplyCaptureChecklist(capture: ApplyCapture): ApplyCaptureRow[] {
  return [
    row('title', 'Job title', capture.title),
    row('company', 'Company', capture.company),
    row('url', 'Job URL', capture.jobUrl),
  ]
}

function row(id: ApplyCaptureRow['id'], label: string, value: string | undefined): ApplyCaptureRow {
  const trimmed = String(value || '').trim()
  return {
    id,
    label,
    value: trimmed,
    captured: trimmed.length > 0,
  }
}
