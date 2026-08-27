# LinkedIn DOM notes (reverse-engineered for coaching)

LinkedIn’s jobs UI is a hashed SPA. Selectors rot. AICorgi treats the page as hostile and keeps multiple fallbacks.

## Job identity

Order used by `src/lib/linkedin-extraction.ts` + `src/lib/job-keys.ts`:

1. `currentJobId` or `jobId` query param
2. `/jobs/view/{id}` path
3. Selected left-rail card (`jobs-search-results__list-item--active`, `data-occludable-job-id`)
4. JSON blobs on the card

Storage key: `jobs_coach:li_job:{id}`.

## Title and company

1. Detail pane `h1` + `/company/` link
2. Selected card
3. `og:title`
4. `document.title` as `Title | Company | LinkedIn` (hashed search-results pages often have no `h1`)

`isJobMetaValid` rejects the placeholder “Job details”.

## Apply control

`findApplyButtons` looks for Apply / Easy Apply text in the detail pane. We add `.aicorgi-apply-glow` and a RoughJS box. We **do not** click it.

## Easy Apply fields (assist)

Standard `input, textarea, select` with labels from `aria-label`, `label[for]`, wrapping `<label>`, or `placeholder`. Matched against suggested keywords. Highlight only.

## Job description

`extractLinkedInJobDescription` + a MutationObserver (`scheduleJobDescriptionExtraction`). LinkedIn often truncates; the tailor step says so.

## Fragility

Assume any class name can disappear. Prefer `document.title`, job ids, and role/name text over a single CSS hook.
