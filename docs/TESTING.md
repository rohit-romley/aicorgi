# Testing

Runner: Vitest + happy-dom + `@testing-library/jest-dom`. Chrome APIs are mocked in `src/test/setup.ts`.

```bash
npm run test:run
npm run type-check
npm run build
```

## What is covered

| File | Behavior |
|---|---|
| `src/lib/__tests__/job-keys.test.ts` | LinkedIn id normalization |
| `src/lib/__tests__/job-store.test.ts` | Applied list, backup import reject |
| `src/lib/__tests__/local-analyze.test.ts` | Offline tailor + TF-IDF terms |
| `src/lib/__tests__/tfidf.test.ts` | Distinctive terms beat filler |
| `src/lib/__tests__/ember-tone.test.ts` | Score chip bands |
| `src/lib/__tests__/match-score-copy.test.ts` | Overlap helper copy |
| `src/lib/__tests__/assist-snippets.test.ts` | Copy-ready bullets / keywords / note |
| `src/lib/__tests__/apply-field-match.test.ts` | Read-only field matching |
| `src/lib/__tests__/apply-capture.test.ts` | Title/company checklist |
| `src/lib/__tests__/gemini-rate-limit.test.ts` | Cooldown, daily cap, cache expiry |
| `src/lib/__tests__/linkedin-extraction.test.ts` | `document.title` + detail pane |
| `src/lib/__tests__/dog-hosts.test.ts` | Stale host replace |
| `src/content/__tests__/linkedin-annotate.test.ts` | Groups / redraw |
| `src/content/__tests__/apply-field-assist.test.ts` | Assist highlights, no fill |
| `src/content/__tests__/coach-bridge.test.ts` | Resume routing |

## What we do not mock-test

`jobs-coach.ts` is a large DOM timeline. The pieces it calls (annotate, capture, snippets, extraction) are tested in isolation on purpose.
