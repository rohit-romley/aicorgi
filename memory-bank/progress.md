# Progress

- v1 built and loaded in ego-browser (`icbpeccmnagapfaohgenbjgnbnidofbc`).
- Caramel ember visual system shipped: glass chips, ember cards, coffee tabs, gradient buttons, fade dividers, coach bubble retint, apply-glow aligned to `#dd8448`.
- Rough-notation guide marks on LinkedIn coach highlights (Apply + People).
- Verified in ego-browser: Jobs resume/applications/tailored, popup, LinkedIn coach on Envest (`li_job:4457164633`). Screenshots in `hackathon-screenshots/`.
- Tests: 17/17 passing, including `matchScoreTone`. Production build succeeds.
- Analyze 401 fixed earlier: `aicorgi-analyze` + local keyword fallback.
- Live job tracked: Senior Project Manager at Envest Corp. A leftover “Test Engineer / AICorgi Verify Co” row may still appear.
- Branding: sitting cartoon corgi icons on toolbar, popup, and Jobs.
- Coach host remains `aicorgi-jobs-dog-host`; stale hosts are replaced on mount.
- `HACKATHON.md` maps every judging criterion to the implementing files.
- Coach bubble on Jobs: resolve job id from `jobId` / selected card, drop leftover `*-jobs-dog-host`, recover shadow scope before `dogSay`.
