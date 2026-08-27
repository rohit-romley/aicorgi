# Active context

v1 is loaded from `dist/` in ego-browser (`icbpeccmnagapfaohgenbjgnbnidofbc`). Analyze no longer calls Mockaccino’s `gemini-analyze` (that function requires a user JWT). It calls `aicorgi-analyze` on Rohit’s Supabase project, and falls back to a local keyword tailor if the network call fails.

Coach bubble missing after extension reload: leftover `mockaccino-jobs-dog-host` stayed in the page, new content script skipped mount, Corgi visible but plan could not attach. Host is now `aicorgi-jobs-dog-host` and leftover hosts are replaced on mount.

Verified end to end on a live LinkedIn job: consent → tailor → Analyze (score + tailored resume) → Save & continue → I’ve applied → Applications + Tailored.

Next: add `GEMINI_API_KEY` as a secret on that Supabase project for real Gemini tailoring. Form-fill and auto-submit remain later.
