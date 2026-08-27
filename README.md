# AICorgi

Chrome extension: a Corgi that coaches you through LinkedIn Jobs. Paste a resume, tailor it, apply on LinkedIn yourself, and keep a local list of jobs you marked as applied. No login.

## Load it

1. `npm install`
2. Copy `.env.example` to `.env`. Tailoring calls your `aicorgi-analyze` function. Add `GEMINI_API_KEY` as a Supabase secret for Gemini; without it, Analyze still returns a local keyword tailor.
3. `npm run build`
4. Chrome → `chrome://extensions` → Developer mode → Load unpacked → select the `dist` folder.
5. Open LinkedIn Jobs. Paste a resume from the toolbar popup first.

## What it does

- Corgi on LinkedIn job pages (consent → tailor → apply → strategy → prioritize)
- You click LinkedIn Apply; tell Corgi **I’ve applied**
- Jobs page: Resume, Applications, Tailored
- Download / restore a JSON backup

Form-fill and auto-submit are not in this version.

## Hackathon judging

How each scoring criterion is met, with pointers to the code: [`HACKATHON.md`](./HACKATHON.md). Submission screenshots: `hackathon-screenshots/`.
