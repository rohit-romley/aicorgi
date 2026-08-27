import { useCallback, useEffect, useState } from 'react'
import { ArrowUpDown, Briefcase, ExternalLink, Loader2, RotateCw, Search } from 'lucide-react'
import { GlassChip } from '@/components/GlassChip'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { getAppliedJobs, type AppliedJob, type AppliedJobSort } from '@/lib/job-store'

export interface ApplicationsTabProps {
  onViewTailored?: (job: { jobKey: string; jobId?: string; title?: string; company?: string }) => void
}

export function ApplicationsTab({ onViewTailored }: ApplicationsTabProps): JSX.Element {
  const [rows, setRows] = useState<AppliedJob[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<AppliedJobSort>('applied_at_desc')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const list = await getAppliedJobs({
        search: search ? search : undefined,
        sort,
      })
      setRows(list)
    } catch {
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [search, sort])

  useEffect(() => {
    void load()
  }, [load])

  const toggleSort = (column: 'title' | 'company' | 'applied_at') => {
    setSort((prev) => {
      if (column === 'title') return prev === 'title_desc' ? 'title_asc' : 'title_desc'
      if (column === 'company') return prev === 'company_desc' ? 'company_asc' : 'company_desc'
      return prev === 'applied_at_desc' ? 'applied_at_asc' : 'applied_at_desc'
    })
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="ember-icon-tile p-2">
              <Briefcase className="h-5 w-5 text-coffee-brand-mocha" />
            </div>
            <div>
              <CardTitle className="text-lg">Jobs Applied</CardTitle>
              <p className="text-sm text-coffee-text-secondary">
                {rows.length} application{rows.length !== 1 ? 's' : ''} tracked
              </p>
            </div>
          </div>
          <div className="flex gap-2 items-center">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-coffee-text-tertiary" />
              <Input
                type="text"
                placeholder="Search title/company…"
                className="h-9 w-56 pl-9"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search applied jobs by title or company"
              />
            </div>
            <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} title="Refresh">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCw className="w-4 h-4" />}
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="rounded-2xl overflow-hidden shadow-[0_0_0_1px_hsl(var(--coffee-ember)/0.16)]">
          <Table className="table-fixed">
            <TableHeader>
              <TableRow className="bg-coffee-surface-secondary hover:bg-coffee-surface-secondary">
                <TableHead className="w-[35%]">
                  <Button variant="ghost" className="h-auto p-0 font-medium hover:bg-transparent" onClick={() => toggleSort('title')}>
                    Title <ArrowUpDown className="ml-1 h-3 w-3" />
                  </Button>
                </TableHead>
                <TableHead className="w-[20%]">
                  <Button variant="ghost" className="h-auto p-0 font-medium hover:bg-transparent" onClick={() => toggleSort('company')}>
                    Company <ArrowUpDown className="ml-1 h-3 w-3" />
                  </Button>
                </TableHead>
                <TableHead className="w-[12%]">
                  <Button variant="ghost" className="h-auto p-0 font-medium hover:bg-transparent" onClick={() => toggleSort('applied_at')}>
                    Applied <ArrowUpDown className="ml-1 h-3 w-3" />
                  </Button>
                </TableHead>
                <TableHead className="w-[12%]">Status</TableHead>
                <TableHead className="w-[10%]">Link</TableHead>
                <TableHead className="w-[11%]">AI Resume</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-coffee-text-tertiary mx-auto" />
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-12">
                    <div className="ember-icon-tile h-14 w-14 mx-auto mb-3">
                      <Briefcase className="h-6 w-6 text-coffee-brand-mocha" />
                    </div>
                    <GlassChip className="mx-auto mb-3">Ready</GlassChip>
                    <p className="text-coffee-text-primary font-medium">No applications yet</p>
                    <p className="text-sm text-coffee-text-tertiary mt-1">
                      {search ? 'Try a different search term' : 'Apply on LinkedIn, then tell Corgi you applied'}
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row, index) => {
                  const href = row.job_url || (row.job_id ? `https://www.linkedin.com/jobs/view/${row.job_id}/` : null)
                  const jobKey = row.job_key || (row.job_id ? `li_job:${row.job_id}` : null)
                  return (
                    <TableRow key={`${row.job_id || row.job_key}-${index}`}>
                      <TableCell className="font-medium">{row.title || '—'}</TableCell>
                      <TableCell>{row.company || '—'}</TableCell>
                      <TableCell className="text-coffee-text-secondary">
                        {row.applied_at ? new Date(row.applied_at).toLocaleDateString() : '—'}
                      </TableCell>
                      <TableCell>
                        <GlassChip tone={row.completed_at ? 'leaf' : 'caramel'}>
                          {row.completed_at ? 'Completed' : 'In progress'}
                        </GlassChip>
                      </TableCell>
                      <TableCell>
                        {href ? (
                          <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center text-coffee-interactive-primary hover:underline">
                            Open <ExternalLink className="w-3 h-3 ml-1" />
                          </a>
                        ) : '—'}
                      </TableCell>
                      <TableCell>
                        {jobKey && row.tailored_status === 'ready' ? (
                          <button
                            type="button"
                            onClick={() => onViewTailored?.({
                              jobKey,
                              jobId: row.job_id || undefined,
                              title: row.title || undefined,
                              company: row.company || undefined,
                            })}
                            className="text-coffee-feedback-success hover:underline font-medium"
                          >
                            <GlassChip tone="leaf">View</GlassChip>
                          </button>
                        ) : (
                          <span className="text-coffee-text-tertiary text-sm">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}
