import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { exportBackup, importBackup, parseAndValidateBackup } from '@/lib/job-store'

export function BackupBar(): JSX.Element {
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [busy, setBusy] = useState(false)

  async function onExport(): Promise<void> {
    setBusy(true)
    try {
      const backup = await exportBackup()
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `aicorgi-backup-${new Date().toISOString().slice(0, 10)}.json`
      anchor.click()
      URL.revokeObjectURL(url)
      toast.success('Backup downloaded')
    } catch {
      toast.error('Could not export backup')
    } finally {
      setBusy(false)
    }
  }

  async function onImport(file: File): Promise<void> {
    setBusy(true)
    try {
      const text = await file.text()
      const parsed = parseAndValidateBackup(JSON.parse(text))
      const ok = window.confirm('Replace the resume and jobs on this computer with this backup?')
      if (!ok) return
      await importBackup(parsed)
      toast.success('Backup restored')
      window.location.reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Backup file is not valid')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex items-center gap-2">
      <Button size="sm" variant="outline" onClick={() => void onExport()} disabled={busy}>
        <Download className="h-4 w-4 mr-1" />
        Download backup
      </Button>
      <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={busy}>
        <Upload className="h-4 w-4 mr-1" />
        Restore backup
      </Button>
      <input
        ref={fileRef}
        type="file"
        accept="application/json"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files && event.target.files[0]
          if (file) void onImport(file)
          event.target.value = ''
        }}
      />
    </div>
  )
}
