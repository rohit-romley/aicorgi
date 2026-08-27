# Progress

- Ethical assist shipped: copy tailored resume / bullet / cover note / keywords on Tailored tab; coach apply step copies + highlights matching Easy Apply fields (read-only).
- “I’ve applied” recaptures title, company, and URL from the live DOM and lists what was captured.
- Match chip is “N% keyword overlap” with helper text (`src/lib/match-score-copy.ts`).
- Offline analyze ranks JD terms with TF-IDF (`src/lib/tfidf.ts`).
- Tests: 46/46 passing (`npm run test:run`), including coach-bridge, rate-limit/cache, assist snippets, field match, apply capture. `npm run build` and `npm run build:demo` succeed.
- README / HACKATHON / docs rewritten for the event prompt (in-context Easy Apply coach, not “AI resume bot”).
- Public demo: `ensureWebChrome` + labeled Jordan Hale sample. Local: `npm run dev` → `/jobs.html`.
- Still open: hosted `demo_url`, `video_url` recording, Hub field paste, new screenshots, admin re-analyze.
