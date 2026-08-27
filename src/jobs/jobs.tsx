import React, { useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Briefcase, FileText, Sparkles } from 'lucide-react'
import { GlassChip } from '@/components/GlassChip'
import { Logo } from '@/components/Logo'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToastContainer, ToastProvider } from '@/components/ui/toast'
import { seedDemoIfNeeded } from '@/lib/demo-seed'
import { ensureWebChrome, isWebDemo } from '@/lib/ensure-web-chrome'
import { ApplicationsTab } from './components/ApplicationsTab'
import { BackupBar } from './components/BackupBar'
import { ResumeTab } from './components/ResumeTab'
import { TailoredTab } from './components/TailoredTab'
import '@/index.css'

ensureWebChrome()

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
  const [demoReady, setDemoReady] = useState(!isWebDemo())

  useEffect(() => {
    let cancelled = false
    void seedDemoIfNeeded().then(() => {
      if (!cancelled) setDemoReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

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
              <h1 className="ember-title text-3xl font-bold mb-2">AICorgi</h1>
              <p className="text-coffee-text-secondary">
                In-context coach for the LinkedIn Easy Apply ritual — sketch annotations on the live job page, a step-by-step plan, ethical paste assists. You still click Apply.
              </p>
              {isWebDemo() ? (
                <p className="mt-2 text-sm text-coffee-text-tertiary">
                  Public demo of the local dashboard. Labeled sample data only. The Chrome extension keeps everything on your machine.
                </p>
              ) : null}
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
            {demoReady ? <ResumeTab /> : null}
          </TabsContent>
          <TabsContent value="applications">
            {demoReady ? (
              <ApplicationsTab
                onViewTailored={(job) => {
                  setSelectedJob(job)
                  setActiveTab('tailored')
                  setTabInUrl('tailored')
                }}
              />
            ) : null}
          </TabsContent>
          <TabsContent value="tailored">
            {demoReady ? (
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
            ) : null}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

const root = document.getElementById('jobs-root')
if (root) {
  try {
    createRoot(root).render(
      <ToastProvider>
        <JobsPage />
        <ToastContainer />
      </ToastProvider>
    )
  } catch (error) {
    root.textContent = error instanceof Error ? error.message : 'AICorgi dashboard failed to start'
  }
}
