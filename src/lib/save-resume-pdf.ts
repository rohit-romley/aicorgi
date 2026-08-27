/**
 * Save a tailored resume without bundling html2pdf.js (~847KB).
 * No public host URL exists to lazy-load that library from.
 * The browser print dialog can still "Save as PDF".
 */

export async function saveResumePdfFromElement(
  element: HTMLElement,
  filename?: string
): Promise<void> {
  if (!(element instanceof HTMLElement)) {
    throw new Error('Resume element is required')
  }

  const previousTitle = document.title
  if (typeof filename === 'string' && filename.length > 0) {
    document.title = filename.replace(/\.pdf$/i, '')
  }

  try {
    window.print()
  } finally {
    document.title = previousTitle
  }
}
