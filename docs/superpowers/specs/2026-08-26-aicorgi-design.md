# AICorgi Design

Date: 2026-08-26  
Source: `/Users/rohitromley/Projects/mockaccino-chrome-main`  
Approach: new slim Chrome extension; port Corgi + jobs coach only

## Problem

Mockaccino is a full LinkedIn networking product. AICorgi keeps only the Corgi jobs coach: accept a resume, walk the LinkedIn apply flow, and remember jobs the user marked as applied.

## Product (v1)

Chrome Manifest V3 extension. No product login.

On LinkedIn Jobs the Corgi runs the full Mockaccino coach:

1. Consent
2. Tailor resume (Gemini via existing `gemini-analyze`)
3. Apply (highlight LinkedIn Apply; user submits; user confirms “I’ve applied”)
4. Strategy
5. Prioritize

A Jobs page (Resume / Applications / Tailored) plus a popup shortcut holds the resume, history, and backup.

Easy Apply form-fill and auto-submit are out of v1.

## Surfaces

| Surface | Role |
|---|---|
| Content script on `linkedin.com` | Mount Corgi + coach on jobs search/view and company People pages |
| Background worker | Messages: tailor analyze, local resume/job I/O, open Jobs tabs, export helpers |
| `jobs.html` | Resume, Applications, Tailored, export/import |
| `popup.html` | Open Jobs page; show resume saved + application count |

## Data

All user data is `chrome.storage.local`. No user id.

| Key | Contents |
|---|---|
| `resume_raw_text_v2` | Base resume (plain text) |
| `resume_tailor_text_v1` | Coach compatibility buffer |
| `jobs_coach:li_job:{id}` | `JobCoachRecord` (same shape as Mockaccino) |
| `aicorgi_tailored_v1` | Map of jobKey → tailored content/metadata/status |
| `dog_state_v1` | Corgi visibility / per-job UI state |

Applications list = coach records with `applied === true`. Public `job_key` is `li_job:{id}`.

Export JSON (`version: 1`): `exportedAt`, `resumeRawText`, `jobs`, `tailored`. Import replaces local resume + job + tailored data after confirm. Invalid files leave storage unchanged.

`unlimitedStorage` is requested so tailored resumes do not hit the 10MB quota.

## Tailor / Gemini

Same as Mockaccino: background `ANALYZE_TAILOR_GEMINI` POSTs to `{VITE_SUPABASE_URL}/functions/v1/gemini-analyze` with the anon key. `GEMINI_API_KEY` stays in that function’s secrets. Never ship the Gemini key in the extension.

Rate limit and in-memory analysis cache are ported.

If analyze fails, the Corgi shows an error and the user can retry or still apply.

## Persistence adapters (replace Supabase user APIs)

| Message | Behavior |
|---|---|
| `SAVE_TAILOR_RESUME` / `GET_TAILOR_RESUME` | Local `resume_raw_text_v2` (no user required) |
| `SAVE_TAILORED_RESUME` / `GET_TAILORED_RESUME` / `DELETE_TAILORED_RESUME` | `aicorgi_tailored_v1` + matching coach record `fixedResume` |
| `OPEN_DASHBOARD_RESUME_TAB` | Open `jobs.html?tab=resume` |
| `OPEN_JOBS_APPLICATIONS_TAB` | Open `jobs.html?tab=applications` |
| `DOG_ANALYTICS_EVENT` / `FLUSH` | No-op success (no cloud analytics) |
| `ANALYZE_TAILOR_GEMINI` | Existing proxy + rate limit |

Job keys are normalized (`123`, `li_job:123`, `jobs_coach:li_job:123`).

## Port vs new

**Port (behavior-preserving):** `jobs-coach`, `jobs-dog`, `company-dog`, dog personality, LinkedIn extraction, freshness, bone probability, Gemini rate limit, resume preview/PDF print, coffee theme tokens used by those UIs.

**New:** package/manifest/vite, background worker, content boot/router, local job store, Jobs page (3 tabs + backup), popup, dog-analytics stub, slim `utils`.

**Leave out:** auth, karma, members, requests, portfolio, cafe, Discover, news, resources, admin, profile bubbles, handshake, eggs.

## Errors

- No resume: Corgi points at Resume tab.
- Gemini fail: error + retry; apply still allowed.
- Apply button missing: “I’ve applied” still works.
- Import invalid: reject; do not write.
- Storage quota: `unlimitedStorage`.

## Success

User pastes a resume, runs the full Corgi flow on a LinkedIn job, sees the job on Applications, opens the tailored resume, and can export/import a backup. No account.

## Later (not v1)

2. Fill Easy Apply from the resume.  
3. Auto-submit Easy Apply.
