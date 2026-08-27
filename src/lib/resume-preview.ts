// Resume preview and PDF generation utilities
// Converts Gemini's markdown output into sanitized, printable HTML

import DOMPurify from 'isomorphic-dompurify'
import { marked } from 'marked'

/**
 * Convert markdown to sanitized HTML suitable for preview/print
 */
export async function markdownToSanitizedHtml(markdown: string): Promise<string> {
  if (!markdown) return ''
  
  try {
    // Configure marked for ATS-safe output
    marked.setOptions({
      breaks: true,
      gfm: true,
    })

    const rawHtml = await marked.parse(markdown)
    
    // Sanitize with strict config
    const clean = DOMPurify.sanitize(rawHtml, {
      ALLOWED_TAGS: ['h1', 'h2', 'h3', 'h4', 'p', 'ul', 'ol', 'li', 'strong', 'em', 'br'],
      ALLOWED_ATTR: [],
      KEEP_CONTENT: true,
    })

    return clean
  } catch (error) {
    console.error('mockaccino:preview:markdown-error', error)
    // Fallback: treat as plain text
    return DOMPurify.sanitize(markdown.replace(/\n/g, '<br>'))
  }
}

/**
 * Generate complete HTML document with print CSS for resume preview
 */
export async function buildResumePreviewHtml(resumeContent: string, isMarkdown = true): Promise<string> {
  const bodyHtml = isMarkdown 
    ? await markdownToSanitizedHtml(resumeContent)
    : DOMPurify.sanitize(resumeContent.replace(/\n/g, '<br>'))

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Tailored Resume Preview</title>
  <style>
    /* Reset and base */
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      font-size: 11pt;
      line-height: 1.5;
      color: #000;
      background: #fff;
      padding: 0.5in;
      max-width: 8.5in;
      margin: 0 auto;
    }

    /* Typography */
    h1, h2, h3, h4 {
      font-weight: 600;
      margin-top: 1em;
      margin-bottom: 0.5em;
      page-break-after: avoid;
    }

    h1 { font-size: 18pt; margin-top: 0; }
    h2 { font-size: 14pt; border-bottom: 1px solid #333; padding-bottom: 0.25em; }
    h3 { font-size: 12pt; }
    h4 { font-size: 11pt; }

    p {
      margin-bottom: 0.5em;
    }

    /* Lists */
    ul, ol {
      margin-left: 1.5em;
      margin-bottom: 0.75em;
    }

    li {
      margin-bottom: 0.25em;
      page-break-inside: avoid;
    }

    strong {
      font-weight: 600;
    }

    em {
      font-style: italic;
    }

    /* Print optimizations */
    @media print {
      body {
        padding: 0.25in;
        font-size: 10pt;
      }

      h1 { font-size: 16pt; }
      h2 { font-size: 12pt; }
      h3, h4 { font-size: 10pt; }

      /* Prevent orphans and widows */
      p, li {
        orphans: 3;
        widows: 3;
      }

      /* Keep headers with content */
      h1, h2, h3, h4 {
        page-break-after: avoid;
      }

      /* Avoid breaking inside elements */
      ul, ol, li {
        page-break-inside: avoid;
      }

      /* Remove backgrounds for print */
      body {
        background: none;
      }

      /* A4/Letter safe margins */
      @page {
        size: letter;
        margin: 0.5in;
      }
    }

    /* Screen-only controls */
    @media screen {
      .print-controls {
        position: sticky;
        top: 0;
        background: #f9f9f9;
        border-bottom: 1px solid #ddd;
        padding: 12px;
        margin: -0.5in -0.5in 1em;
        text-align: center;
        z-index: 100;
      }

      .print-controls button {
        background: #0066cc;
        color: white;
        border: none;
        padding: 10px 20px;
        font-size: 14px;
        border-radius: 4px;
        cursor: pointer;
        font-weight: 600;
      }

      .print-controls button:hover {
        background: #0052a3;
      }

      .print-controls button:active {
        transform: translateY(1px);
      }
    }

    @media print {
      .print-controls {
        display: none !important;
      }
    }

    /* Accessibility: respect reduced motion */
    @media (prefers-reduced-motion: reduce) {
      * {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.01ms !important;
      }
    }
  </style>
</head>
<body>
  <div class="print-controls">
    <button onclick="window.print()">Download as PDF (Print)</button>
  </div>
  <article class="resume-content">
    ${bodyHtml}
  </article>
  <script>
    // Auto-trigger print dialog for quick download UX
    if (window.location.hash === '#print') {
      window.addEventListener('load', () => {
        setTimeout(() => window.print(), 500);
      });
    }
  </script>
</body>
</html>`
}

/**
 * Open resume preview in a new tab
 */
export async function openResumePreview(resumeContent: string, isMarkdown = true, autoPrint = false): Promise<void> {
  try {
    const html = await buildResumePreviewHtml(resumeContent, isMarkdown)
    const newTab = window.open('about:blank', '_blank')
    
    if (!newTab) {
      console.error('mockaccino:preview:popup-blocked')
      alert('Please allow popups to preview your resume.')
      return
    }

    newTab.document.write(html)
    newTab.document.close()

    if (autoPrint) {
      newTab.location.hash = '#print'
    }
  } catch (error) {
    console.error('mockaccino:preview:open-error', error)
    alert('Failed to open preview. Please try again.')
  }
}

