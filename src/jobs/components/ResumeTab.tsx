import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, FileText, Loader2, Save } from 'lucide-react'
import { GlassChip } from '@/components/GlassChip'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useToast } from '@/components/ui/toast'
import { getResumeText, saveResumeText } from '@/lib/job-store'
import { LABELED_SAMPLE_RESUME } from '@/lib/labeled-sample-resume'
import { sanitizeMultilineText } from '@/lib/sanitization'

export function ResumeTab(): JSX.Element {
  const toast = useToast()
  const [rawText, setRawText] = useState('')
  const [initialRawText, setInitialRawText] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [lastSaved, setLastSaved] = useState<Date | null>(null)

  const rawTextDirty = useMemo(() => rawText !== initialRawText, [rawText, initialRawText])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      try {
        const stored = await getResumeText()
        if (cancelled) return
        setRawText(stored)
        setInitialRawText(stored)
      } catch {
        if (!cancelled) toast.error('Failed to load resume')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [toast])

  const saveRawText = useCallback(async () => {
    setSaving(true)
    try {
      const sanitized = sanitizeMultilineText(rawText, 200000)
      await saveResumeText(sanitized)
      setRawText(sanitized)
      setInitialRawText(sanitized)
      setLastSaved(new Date())
      toast.success('Resume saved on this computer')
    } catch {
      toast.error('Failed to save resume')
    } finally {
      setSaving(false)
    }
  }, [rawText, toast])

  const charCount = rawText.length
  const wordCount = rawText.trim().split(/\s+/).filter(Boolean).length

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-coffee-text-tertiary" />
            <span className="text-coffee-text-secondary">Loading resume...</span>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="ember-icon-tile p-2">
              <FileText className="h-5 w-5 text-coffee-brand-mocha" />
            </div>
            <div>
              <CardTitle className="text-lg">Master Resume</CardTitle>
              <p className="text-sm text-coffee-text-secondary">
                Paste your resume in plain text. Corgi uses this to tailor for each job. Optional labeled sample is marked SAMPLE — not a real applicant.
              </p>
            </div>
          </div>
          {lastSaved ? (
            <GlassChip tone="leaf">
              <Check className="h-3 w-3" />
              Saved {lastSaved.toLocaleTimeString()}
            </GlassChip>
          ) : rawText.trim() ? (
            <GlassChip tone="leaf">On this computer</GlassChip>
          ) : (
            <GlassChip tone="neutral">Paste to begin</GlassChip>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col gap-4">
        <textarea
          value={rawText}
          onChange={(event) => setRawText(event.target.value)}
          placeholder="Paste your resume here..."
          aria-label="Resume plain text"
          className="ember-field w-full p-4 font-mono text-sm resize-none"
          style={{ minHeight: '500px' }}
        />
        <hr className="fade-rule" />
        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-2">
            <GlassChip tone="neutral">{wordCount.toLocaleString()} words</GlassChip>
            <GlassChip tone="neutral">{charCount.toLocaleString()} characters</GlassChip>
          </div>
          <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setRawText(LABELED_SAMPLE_RESUME)}
            disabled={saving}
          >
            Load labeled sample
          </Button>
          <Button onClick={saveRawText} disabled={!rawTextDirty || saving} className="min-w-[120px]">
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : rawTextDirty ? (
              <>
                <Save className="h-4 w-4 mr-2" />
                Save Resume
              </>
            ) : (
              <>
                <Check className="h-4 w-4 mr-2" />
                Saved
              </>
            )}
          </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
