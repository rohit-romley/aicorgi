# Changelog

Hackathon build timeline. Each entry is a meaningful product change, not a chore commit.

## 2026-08-26 — Score-defense pass

- Reframed the product as an in-context LinkedIn Easy Apply coach (README, HACKATHON, submission copy).
- Shipped ethical assist: copy tailored bullet / cover note / keywords; read-only field highlight on apply forms.
- Auto-capture checklist for title, company, and job URL when the user marks “I’ve applied.”
- Replaced the alarming “5% MATCH” chip with “keyword overlap” plus helper text.
- Added offline TF-IDF term ranking for the local analyze fallback.
- Tests for coach-bridge, rate-limit/cache, assist snippets, field match, apply capture.
- Public Jobs dashboard demo (`npm run build:demo`) with a labeled sample resume.

## Earlier (v1 coach)

- MV3 content script + background worker split.
- RoughJS annotations on Apply / People.
- Local storage, no login, you click Apply.
- Corgi plan bubble on LinkedIn Jobs.
