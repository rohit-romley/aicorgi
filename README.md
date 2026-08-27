# AICorgi — in-context job application coach

AICorgi reinvents the job application — a boring multi-tab form ritual — as an **in-context LinkedIn coach**: sketch-style RoughJS annotations on the live job page, a step-by-step “Your Plan” sidebar, and ethical keyword suggestions (you click Apply, never auto-submit). Built as a Chrome extension with zero login, local-first storage, and an accessible Corgi-themed UI.

**Demo (Jobs dashboard):** open `jobs.html?demo=1` after `npm run dev`, or the hosted demo URL in [`HACKATHON.md`](./HACKATHON.md).  
**Judging brief:** [`HACKATHON.md`](./HACKATHON.md)  
**Core innovation:** [`docs/ROUGHJS_ANNOTATIONS.md`](./docs/ROUGHJS_ANNOTATIONS.md)

## Event prompt mapping

- **Boring format:** Multi-step job application (LinkedIn Easy Apply)
- **Reinvented via design:** Warm Corgi / caramel-ember palette vs LinkedIn corporate blue
- **Reinvented via UX:** In-page sidebar “Your Plan” at the decision point
- **Reinvented via functionality:** Sketch annotations + ethical assist (not black-box auto-apply)

## Before / after

| Before (the everyday ritual) | After (AICorgi) |
|---|---|
| Sterile Easy Apply modal, six tabs, guesswork | Sidebar plan on the same LinkedIn page |
| “AI resume website” you leave LinkedIn to use | Sketch boxes on Apply + matching form fields |
| Bot that submits as you | **You click Apply.** Copy/paste assist only |

```
LinkedIn job page
   │
   ├─ content script (coach + RoughJS overlay)
   │     coach-bridge.resume() ← dog click
   │
   ├─ background worker (Gemini, rate limit, cache)
   │     └─ local TF-IDF fallback if the edge function is down
   │
   └─ Jobs dashboard (chrome.storage.local, no login)
```

## What is reinvented

- **In-page coaching** at the moment you decide to apply
- **Sketch annotations** (`rough-notation`) that survive LinkedIn SPA re-renders
- **Trust badges:** LOCAL / NO LOGIN / YOU CLICK APPLY
- **Assisted apply (ethical):** copy a tailored bullet, copy a draft note, highlight fields that match suggested keywords — you confirm every paste

## What’s in v1 vs v2

- **v1 (hackathon):** Coach + tailor + track + **assist** (copy + field highlight). User confirms every action.
- **v2 (planned):** Full auto-fill with explicit user confirmation per field. Still no silent submit.

## Load it

1. `npm install`
2. Copy `.env.example` to `.env`. Tailoring calls `aicorgi-analyze`. Add `GEMINI_API_KEY` as a Supabase secret for Gemini; without it, Analyze still returns a local TF-IDF tailor.
3. `npm run build`
4. Chrome → `chrome://extensions` → Developer mode → Load unpacked → select the `dist` folder.
5. Open a LinkedIn job. Paste a resume from the toolbar popup or Jobs → Resume first.

## Architecture

```
background worker  →  content script  →  coach-bridge  →  Corgi UI / Jobs dashboard
       │                    │
       │                    ├─ linkedin-annotate.ts (RoughJS groups: apply, people, assist)
       │                    └─ apply-field-assist.ts (read-only field highlight)
       └─ gemini-rate-limit.ts + local-analyze.ts (offline-first)
```

Details: [`docs/architecture.md`](./docs/architecture.md)

## Differentiators

- RoughJS group-scoped annotations (`clearPageAnnotations('apply')`) — [`docs/ROUGHJS_ANNOTATIONS.md`](./docs/ROUGHJS_ANNOTATIONS.md)
- ARIA bones / hear-back indicator — [`docs/ACCESSIBILITY.md`](./docs/ACCESSIBILITY.md)
- Message sanitization — [`docs/SECURITY.md`](./docs/SECURITY.md)
- Offline TF-IDF keyword ranker — `src/lib/tfidf.ts`
- Vitest on DOM logic, keys, store, rate limits, coach-bridge — [`docs/TESTING.md`](./docs/TESTING.md)

## Key files

| File | Why it exists |
|---|---|
| `src/content/linkedin-annotate.ts` | Sketch overlay on a hostile SPA |
| `src/content/apply-field-assist.ts` | Ethical field highlight (no fill) |
| `src/content/coach-bridge.ts` | Dog click → resume the plan |
| `src/content/jobs-coach.ts` | Five-step plan + apply capture |
| `src/content/bone-probability.ts` | Accessible hear-back bones |
| `src/lib/local-analyze.ts` | Offline-first tailor |
| `src/lib/tfidf.ts` | Distinctive keyword ranking |
| `src/lib/message-sanitize.ts` | Hostile-input clipping |
| `src/lib/gemini-rate-limit.ts` | Quota + cache |
| `src/jobs/components/TailoredTab.tsx` | Copy-to-clipboard assist + overlap explanation |

## Why not a web app

A dashboard cannot draw on LinkedIn’s DOM. Coaching has to live **at the point of decision**. Local-first / no login is the trust model: your resume does not become someone else’s training set.

## Install / permissions

Manifest permissions are `storage`, `unlimitedStorage`, `tabs`, `activeTab`, plus `https://www.linkedin.com/*`. Nothing else. There is no account.

## Tests

```bash
npm run test:run
```
