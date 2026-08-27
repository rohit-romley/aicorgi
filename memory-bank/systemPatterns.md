# System patterns

- Clean split: LinkedIn content (Corgi/coach), background (Gemini + storage messages), Jobs page (resume/history), popup (shortcut).
- Visual language is caramel ember on cream: shared CSS in `src/index.css` (`.ember-card`, `.glass-chip`, `.ember-btn`, `.ember-tabs`, `.fade-rule`) and coffee retints in `src/personality/dog/dog.css`. Match-score chip tone lives in `src/lib/ember-tone.ts`.
- LinkedIn guide marks use `rough-notation` via `src/content/linkedin-annotate.ts` (scroll-aware SVG overlay). The coach still adds ember glow; sketch boxes are the annotation layer.
- Persistence is `chrome.storage.local`. Coach record keys stay `jobs_coach:li_job:{id}`.
- Analyze is called only from the background: `aicorgi-analyze` first, then `localAnalyze` if that request fails. No product login.
- Content script is a classic IIFE bundle. Jobs/company dog hosts are `aicorgi-*-dog-host`; leftover hosts are removed on mount so a reloaded content script can attach the plan bubble.
