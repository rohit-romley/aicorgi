# Accessibility patterns

The coach is a Shadow DOM widget so LinkedIn CSS cannot flatten it. That also means we own our own ARIA.

## Hear-back bones (`src/content/bone-probability.ts`)

- Wrapper `role="progressbar"`
- `aria-valuemin` / `aria-valuemax` / `aria-valuenow`
- `aria-label="Hear-back probability"`
- `aria-valuetext` is `Low` | `Medium` | `High` (not a raw number)
- Decorative bone images: `alt=""`, `aria-hidden="true"`

## Motion

`linkedin-annotate.ts` sets `animationDuration` to 0 when `prefers-reduced-motion: reduce`.

## Coach live region

`dogSay` takes `ariaLive: 'polite'` so plan updates are announced without interrupting.

## Jobs dashboard

Resume textarea has `aria-label="Resume plain text"`. Search fields on Applications / Tailored have labels. Copy assist buttons are real `<button>`s, not clickable divs.

## Overlap chip

The old “5% MATCH” read like a verdict. The chip is now “5% keyword overlap” with helper text so a screen reader (and a nervous human) get the same context.
