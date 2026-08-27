import { useEffect, useRef, useState } from 'react'
import { AlertCircle, ArrowLeft, Briefcase, Calendar, Download, Eye, FileText, Loader2, Search, Sparkles } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { getAppliedJobs, getTailoredResume, type AppliedJob } from '@/lib/job-store'
import { markdownToSanitizedHtml } from '@/lib/resume-preview'
import { saveResumePdfFromElement } from '@/lib/save-resume-pdf'
import { hashText } from '@/lib/utils'
import '@/dashboard/resume-preview.css'

export interface TailoredTabProps {
  selectedJob: {
    jobKey: string
    jobId?: string
    title?: string
    company?: string
  } | null
  onClearSelection: () => void
  onSelectJob?: (job: { jobKey: string; jobId?: string; title?: string; company?: string }) => void
}

export function TailoredTab({
  selectedJob,
  onClearSelection,
  onSelectJob,
}: TailoredTabProps): JSX.Element {
  const toast = useToast()
  const [appliedJobs, setAppliedJobs] = useState<AppliedJob[]>([])
  const [isLoadingJobs, setIsLoadingJobs] = useState(true)
  const [loading, setLoading] = useState(false)
  const [content, setContent] = useState('')
  const [metadata, setMetadata] = useState<Record<string, unknown>>({})
  const [status, setStatus] = useState<'ready' | 'generating' | 'failed'>('ready')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'preview' | 'markdown'>('preview')
  const [isStale, setIsStale] = useState(false)
  const [previewHtml, setPreviewHtml] = useState('')
  const previewRef = useRef<HTMLDivElement | null>(null)
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setIsLoadingJobs(true)
      try {
        const jobs = await getAppliedJobs()
        if (!cancelled) setAppliedJobs(jobs)
      } finally {
        if (!cancelled) setIsLoadingJobs(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const tailoredJobs = appliedJobs.filter((job) => job.tailored_status === 'ready')
  const filteredJobs = tailoredJobs.filter((job) => {
    if (!searchQuery.trim()) return true
    const query = searchQuery.toLowerCase()
    return Boolean(job.title?.toLowerCase().includes(query) || job.company?.toLowerCase().includes(query))
  })

  useEffect(() => {
    if (!selectedJob) return
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setContent('')
      setErrorMessage(null)
      try {
        const response = await getTailoredResume(selectedJob.jobKey)
        if (cancelled) return
        if (!response.found) {
          setStatus('failed')
          setErrorMessage(response.error_message || 'Tailored resume not found')
          return
        }
        setContent(response.content || '')
        setMetadata(response.metadata || {})
        setStatus(response.status || 'ready')
      } catch (error) {
        if (!cancelled) {
          toast.error('Failed to load tailored resume')
          setStatus('failed')
          setErrorMessage(error instanceof Error ? error.message : 'Unknown error')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [selectedJob, toast])

  useEffect(() => {
    if (content && viewMode === 'preview') {
      void markdownToSanitizedHtml(content).then(setPreviewHtml)
    }
  }, [content, viewMode])

  useEffect(() => {
    const baseHash = metadata.baseResumeHash
    if (typeof baseHash !== 'string' || !content) return
    chrome.storage.local.get(['resume_raw_text_v2'], async (result) => {
      const currentBaseText = result.resume_raw_text_v2 || ''
      if (!currentBaseText) return
      const currentHash = await hashText(currentBaseText)
      setIsStale(currentHash !== baseHash)
    })
  }, [metadata, content])

  if (!selectedJob) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Tailored resumes</CardTitle>
          <div className="relative mt-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-coffee-text-tertiary" />
            <Input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search tailored resumes"
              className="pl-9"
            />
          </div>
        </CardHeader>
        <CardContent>
          {isLoadingJobs ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-coffee-text-tertiary" />
            </div>
          ) : filteredJobs.length === 0 ? (
            <div className="text-center py-12 text-coffee-text-secondary">
              No tailored resumes yet. Tailor a job with Corgi on LinkedIn.
            </div>
          ) : (
            <div className="grid gap-3">
              {filteredJobs.map((job, index) => {
                const jobKey = job.job_key || (job.job_id ? `li_job:${job.job_id}` : null)
                if (!jobKey) return null
                return (
                  <button
                    key={`${jobKey}-${index}`}
                    type="button"
                    onClick={() => onSelectJob?.({
                      jobKey,
                      jobId: job.job_id || undefined,
                      title: job.title || undefined,
                      company: job.company || undefined,
                    })}
                    className="w-full text-left p-4 rounded-lg border border-coffee-surface-tertiary bg-coffee-surface-secondary/50 hover:bg-coffee-surface-secondary"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="p-2 rounded-lg bg-coffee-brand-crema">
                          <Briefcase className="h-4 w-4 text-coffee-brand-mocha" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-medium text-coffee-text-primary truncate">{job.title || 'Untitled'}</h4>
                          <p className="text-sm text-coffee-text-secondary truncate">{job.company || 'Unknown company'}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-coffee-text-tertiary">
                        {job.applied_at ? (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {new Date(job.applied_at).toLocaleDateString()}
                          </span>
                        ) : null}
                        <span className="inline-flex items-center gap-1 text-green-700 bg-green-100 px-2 py-1 rounded-full">
                          <Sparkles className="h-3 w-3" />
                          View
                        </span>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    )
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-coffee-text-tertiary" />
        </CardContent>
      </Card>
    )
  }

  if (status === 'failed' || !content) {
    return (
      <Card>
        <CardHeader>
          <Button variant="ghost" size="sm" onClick={onClearSelection}>
            <ArrowLeft className="h-4 w-4 mr-1" />
            Back
          </Button>
          <CardTitle>Tailored Resume Not Available</CardTitle>
        </CardHeader>
        <CardContent>
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              {errorMessage || 'This job does not have a tailored resume yet.'}
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    )
  }

  const gaps = Array.isArray(metadata.skillsGaps) ? metadata.skillsGaps as string[] : []

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={onClearSelection}>
              <ArrowLeft className="h-4 w-4 mr-1" />
              Back
            </Button>
            <CardTitle className="text-xl">
              {selectedJob.title && selectedJob.company
                ? `${selectedJob.title} at ${selectedJob.company}`
                : 'Tailored Resume'}
            </CardTitle>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant={viewMode === 'preview' ? 'default' : 'outline'} onClick={() => setViewMode('preview')}>
              <Eye className="w-4 h-4 mr-1" />
              Preview
            </Button>
            <Button size="sm" variant={viewMode === 'markdown' ? 'default' : 'outline'} onClick={() => setViewMode('markdown')}>
              <FileText className="w-4 h-4 mr-1" />
              Markdown
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isStale ? (
          <Alert className="mb-4 border-amber-200 bg-amber-50">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            <AlertDescription>
              Your base resume has changed since this was generated.
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="flex gap-2 mb-4 pb-4 border-b border-coffee-surface-tertiary">
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              if (!previewRef.current) return
              const filename = `Resume_${selectedJob.company || 'Tailored'}_${selectedJob.title || ''}.pdf`.replace(/\s+/g, '_')
              await saveResumePdfFromElement(previewRef.current, filename)
              toast.success('Use the print dialog to save as PDF')
            }}
          >
            <Download className="w-4 h-4 mr-1" />
            Save PDF
          </Button>
        </div>
        {viewMode === 'preview' && previewHtml ? (
          <div
            ref={previewRef}
            className="resume-preview-container border rounded-lg p-6 bg-white"
            style={{ minHeight: '600px' }}
            dangerouslySetInnerHTML={{ __html: previewHtml }}
          />
        ) : (
          <Textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            className="min-h-[600px] font-mono text-sm"
          />
        )}
        {gaps.length > 0 ? (
          <details className="mt-4 border-t border-coffee-surface-tertiary pt-4">
            <summary className="cursor-pointer font-medium text-sm text-coffee-text-secondary">
              Key gaps ({gaps.length})
            </summary>
            <ul className="mt-2 ml-4 list-disc text-sm space-y-1 text-coffee-text-secondary">
              {gaps.slice(0, 5).map((gap) => (
                <li key={gap}>{gap}</li>
              ))}
            </ul>
          </details>
        ) : null}
      </CardContent>
    </Card>
  )
}
