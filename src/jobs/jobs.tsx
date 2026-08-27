import React, { useCallback, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Briefcase, FileText, Sparkles } from 'lucide-react'
import { GlassChip } from '@/components/GlassChip'
import { Logo } from '@/components/Logo'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToastContainer, ToastProvider } from '@/components/ui/toast'
import { ApplicationsTab } from './components/ApplicationsTab'
import { BackupBar } from './components/BackupBar'
import { ResumeTab } from './components/ResumeTab'
import { TailoredTab } from './components/TailoredTab'
import '@/index.css'

type JobsTab = 'applications' | 'resume' | 'tailored'

function getTabFromUrl(): JobsTab {
  const tab = new URLSearchParams(window.location.search).get('tab')
  if (tab === 'resume' || tab === 'tailored' || tab === 'applications') return tab
  return 'resume'
}

function getSelectedJobFromUrl(): { jobKey: string; jobId?: string; title?: string; company?: string } | null {
  const params = new URLSearchParams(window.location.search)
  const jobKey = params.get('jobKey')
  if (!jobKey) return null
  return {
    jobKey,
    jobId: params.get('jobId') || undefined,
    title: params.get('title') || undefined,
    company: params.get('company') || undefined,
  }
}

function setTabInUrl(tab: JobsTab, clearJobParams = false): void {
  const url = new URL(window.location.href)
  url.searchParams.set('tab', tab)
  if (clearJobParams) {
    url.searchParams.delete('jobKey')
    url.searchParams.delete('jobId')
    url.searchParams.delete('title')
    url.searchParams.delete('company')
  }
  window.history.replaceState({}, '', url.toString())
}

const JobsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<JobsTab>(getTabFromUrl)
  const [selectedJob, setSelectedJob] = useState(getSelectedJobFromUrl)

  const handleTabChange = useCallback((value: string) => {
    const tab = value as JobsTab
    setActiveTab(tab)
    if (tab !== 'tailored') {
      setSelectedJob(null)
      setTabInUrl(tab, true)
    } else {
      setTabInUrl(tab)
    }
  }, [])

  return (
    <div className="ember-page w-full">
      <div className="max-w-7xl mx-auto p-6">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="ember-icon-tile h-16 w-16 p-1.5">
              <Logo size={52} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <GlassChip>Local</GlassChip>
                <GlassChip tone="neutral">No login</GlassChip>
                <GlassChip tone="leaf">You click Apply</GlassChip>
              </div>
              <h1 className="ember-title text-3xl font-bold mb-2">AICorgi Jobs</h1>
              <p className="text-coffee-text-secondary">
                Paste your resume, then let Corgi coach you on LinkedIn Jobs.
              </p>
            </div>
          </div>
          <BackupBar />
        </div>
        <Tabs value={activeTab} onValueChange={handleTabChange}>
          <TabsList className="grid w-full grid-cols-3 mb-6">
            <TabsTrigger value="resume" className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              Resume
            </TabsTrigger>
            <TabsTrigger value="applications" className="flex items-center gap-2">
              <Briefcase className="h-4 w-4" />
              Applications
            </TabsTrigger>
            <TabsTrigger value="tailored" className="flex items-center gap-2">
              <Sparkles className="h-4 w-4" />
              Tailored
            </TabsTrigger>
          </TabsList>
          <TabsContent value="resume">
            <ResumeTab />
          </TabsContent>
          <TabsContent value="applications">
            <ApplicationsTab
              onViewTailored={(job) => {
                setSelectedJob(job)
                setActiveTab('tailored')
                setTabInUrl('tailored')
              }}
            />
          </TabsContent>
          <TabsContent value="tailored">
            <TailoredTab
              selectedJob={selectedJob}
              onClearSelection={() => {
                setSelectedJob(null)
                setTabInUrl('tailored', true)
              }}
              onSelectJob={(job) => {
                setSelectedJob(job)
                setTabInUrl('tailored')
              }}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

const root = document.getElementById('jobs-root')
if (root) {
  createRoot(root).render(
    <ToastProvider>
      <JobsPage />
      <ToastContainer />
    </ToastProvider>
  )
}
