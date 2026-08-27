import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Briefcase, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GlassChip } from '@/components/GlassChip'
import { Logo } from '@/components/Logo'
import { getAppliedJobs, getResumeText } from '@/lib/job-store'
import '@/index.css'

function openJobs(tab: 'resume' | 'applications' | 'tailored'): void {
  chrome.tabs.create({ url: chrome.runtime.getURL(`jobs.html?tab=${tab}`) })
}

const PopupApp: React.FC = () => {
  const [resumeSaved, setResumeSaved] = useState(false)
  const [applicationCount, setApplicationCount] = useState(0)

  useEffect(() => {
    void (async () => {
      const [resume, jobs] = await Promise.all([getResumeText(), getAppliedJobs()])
      setResumeSaved(resume.trim().length > 0)
      setApplicationCount(jobs.length)
    })()
  }, [])

  return (
    <div className="ember-popup w-80 p-3 text-coffee-text-primary">
      <div className="ember-card p-4">
        <div className="flex items-center gap-3 mb-3">
          <div className="ember-icon-tile h-11 w-11 p-1">
            <Logo size={36} />
          </div>
          <div>
            <h1 className="ember-title text-lg font-semibold">AICorgi</h1>
            <p className="text-xs text-coffee-text-tertiary">Corgi coach for LinkedIn Jobs</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 mb-3">
          <GlassChip tone={resumeSaved ? 'leaf' : 'cascara'}>
            {resumeSaved ? 'Resume saved' : 'Resume missing'}
          </GlassChip>
          <GlassChip tone={applicationCount > 0 ? 'caramel' : 'neutral'}>
            {applicationCount} application{applicationCount === 1 ? '' : 's'}
          </GlassChip>
        </div>
        <p className="text-sm text-coffee-text-secondary mb-4">
          {resumeSaved ? 'Corgi is ready to tailor on LinkedIn.' : 'Paste a resume to get started.'}
        </p>
        <div className="flex flex-col gap-2">
          <Button onClick={() => openJobs('resume')}>
            <FileText className="h-4 w-4 mr-2" />
            Open resume
          </Button>
          <Button variant="outline" onClick={() => openJobs('applications')}>
            <Briefcase className="h-4 w-4 mr-2" />
            Open applications
          </Button>
        </div>
        <hr className="fade-rule my-4" />
        <p className="text-xs text-coffee-text-tertiary">
          Open LinkedIn Jobs and Corgi will coach you. You still click Apply.
        </p>
      </div>
    </div>
  )
}

const root = document.getElementById('popup-root')
if (root) {
  createRoot(root).render(<PopupApp />)
}
