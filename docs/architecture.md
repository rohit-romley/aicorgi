# Architecture

AICorgi is a Chrome MV3 extension that injects a coach onto LinkedIn Jobs. A standalone Jobs dashboard reads the same `chrome.storage.local` keys. There is no product login.

```
┌─────────────┐  messages   ┌──────────────────┐
│  popup.tsx  │────────────▶│ background.ts    │
└─────────────┘             │  ANALYZE_TAILOR  │
                            │  SAVE / GET *    │
┌─────────────┐             │  OPEN_DASHBOARD  │
│  jobs.tsx   │──storage───▶│                  │
└─────────────┘             └────────┬─────────┘
                                     │ fetch
                                     ▼
                            supabase aicorgi-analyze
                                     │
                                     ▼  (on failure)
                            localAnalyze + tfidfTerms

LinkedIn tab
  boot.ts → router.ts ──▶ jobs-dog.ts + jobs-coach.ts
                              │
                              ├─ coach-bridge.ts (dog click resumes plan)
                              ├─ linkedin-annotate.ts (groups: apply, people, filters, assist)
                              └─ apply-field-assist.ts (read-only keyword field highlight)
```

## Message types

Background whitelist in `src/background/background.ts`: `SAVE_TAILOR_RESUME`, `GET_TAILOR_RESUME`, `ANALYZE_TAILOR_GEMINI`, `SAVE_TAILORED_RESUME`, `GET_TAILORED_RESUME`, `DELETE_TAILORED_RESUME`, dashboard openers, `GET_APPLIED_JOBS`, `EXPORT_BACKUP`. Unknown types are rejected.

Analyze path: in-memory `AnalysisCache` → `GeminiRateLimiter` → edge function → `localAnalyze` fallback.

## Storage

| Key | Owner |
|---|---|
| `resume_raw_text_v2` | Master resume |
| `jobs_coach:li_job:{id}` | Coach record (applied flag, title, company, analysis) |
| `aicorgi_tailored_v1` | Tailored markdown + matchScore metadata |
| `gemini_rate_limit_daily_v1` | Daily analyze cap |

## Why Gemini runs in the background

Content scripts cannot keep secrets. The Gemini key lives on the Supabase function. The service worker is the only extension surface allowed to `fetch` analyze. The popup is too short-lived for a 60s model call.
