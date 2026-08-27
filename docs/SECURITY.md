# Security

AICorgi is local-first. There is no user account. The extension never asks for `cookies` or `webRequest`.

## Messages

`src/lib/message-sanitize.ts` strips control characters and clips length before the background worker trusts a payload. Resume text is clipped to 200k in `saveResumeText`.

Background only handles a **whitelist** of message types (`src/background/background.ts`). Unknown types return `{ success: false, error: 'Invalid message type' }`.

## Network

- Analyze `fetch` happens only in the service worker.
- `GEMINI_API_KEY` is a Supabase secret, not an extension env var.
- Content script CSP `connect-src` is limited to the Supabase project + LinkedIn.

## DOM / XSS

Coach HTML runs `sanitizeHtml` / `escapeCoachHtml` before `innerHTML`. Resume preview uses `isomorphic-dompurify` (`markdownToSanitizedHtml`).

## Assist

Copy-to-clipboard and field highlight do not submit forms. Field matching is read-only (`src/lib/apply-field-match.ts`).
