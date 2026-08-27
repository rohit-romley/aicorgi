import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Briefcase, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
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
    <div className="w-80 p-4 bg-coffee-surface-primary text-coffee-text-primary">
      <div className="flex items-center gap-2 mb-3">
        <Logo size={28} />
        <h1 className="text-lg font-semibold">AICorgi</h1>
      </div>
      <p className="text-sm text-coffee-text-secondary mb-4">
        {resumeSaved ? 'Resume saved on this computer.' : 'Paste a resume to get started.'}
        {' '}
        {applicationCount} application{applicationCount === 1 ? '' : 's'} tracked.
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
      <p className="text-xs text-coffee-text-tertiary mt-4">
        Open LinkedIn Jobs and Corgi will coach you. You still click Apply.
      </p>
    </div>
  )
}

const root = document.getElementById('popup-root')
if (root) {
  createRoot(root).render(<PopupApp />)
}
