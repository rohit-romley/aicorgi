# System patterns

- Clean split: LinkedIn content (Corgi/coach), background (Gemini + storage messages), Jobs page (resume/history), popup (shortcut).
- Persistence is `chrome.storage.local`. Coach record keys stay `jobs_coach:li_job:{id}`.
- Analyze is called only from the background: `aicorgi-analyze` first, then `localAnalyze` if that request fails. No product login.
- Content script is a classic IIFE bundle. Jobs/company dog hosts are `aicorgi-*-dog-host`; leftover hosts are removed on mount so a reloaded content script can attach the plan bubble.
