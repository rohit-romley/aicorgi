# Core innovation — RoughJS annotations on LinkedIn

Corporate Easy Apply is a cold blue modal. AICorgi marks the live page with **hand-drawn ember boxes** so the coach feels like a person circling the next click, not a CRM overlay.

## Why sketch-style

- Emotional tone: warm, imperfect, “I’m with you on this page.”
- Distinct from LinkedIn’s own focus rings and from generic `outline: 2px solid`.
- Readable under `prefers-reduced-motion` (animation duration 0).

## Group-scoped lifecycle

`src/content/linkedin-annotate.ts` tracks annotations with a `group` string.

| Group | When |
|---|---|
| `apply` | Glow + box on LinkedIn Apply / Easy Apply |
| `people` | People you may know |
| `filters` | Jobs filters (bracket) |
| `assist` | Easy Apply fields that mention suggested keywords |

`clearPageAnnotations('apply')` drops only that group. That matters because LinkedIn re-renders the apply button without a full navigation.

## Why this is hard

- LinkedIn is an SPA: URLs change, nodes detach, the apply button is replaced.
- Sketch SVGs are appended to `document.body` and must be redrawn on scroll (hide → 300ms redraw).
- Tests in `src/content/__tests__/linkedin-annotate.test.ts` lock groups and the null-safe path.

## Assist layer

`src/content/apply-field-assist.ts` uses the same overlay with `type: 'highlight'` and **never writes `input.value`**. That is the ethical line: we point, you paste.
