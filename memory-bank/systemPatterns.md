# System patterns

- Clean split: LinkedIn content (Corgi/coach), background (Gemini + storage messages), Jobs page (resume/history), popup (shortcut).
- Visual language is caramel ember on cream: shared CSS in `src/index.css` and coffee retints in `src/personality/dog/dog.css`. Overlap-score copy lives in `src/lib/match-score-copy.ts`; chip tone in `src/lib/ember-tone.ts`.
- LinkedIn guide marks use `rough-notation` via `src/content/linkedin-annotate.ts`. Groups: `apply`, `people`, `filters`, `assist`. Field highlight is `src/content/apply-field-assist.ts` (never fills inputs).
- Persistence is `chrome.storage.local`. Coach record keys stay `jobs_coach:li_job:{id}`.
- Analyze is called only from the background: `aicorgi-analyze` first, then `localAnalyze` + TF-IDF if that request fails. No product login.
- Content script is a classic IIFE bundle. Jobs/company dog hosts are `aicorgi-*-dog-host`; leftover hosts are removed on mount.
- Public demo: `src/lib/ensure-web-chrome.ts` shims storage when Chrome APIs are missing; `src/lib/demo-seed.ts` loads a labeled sample.
