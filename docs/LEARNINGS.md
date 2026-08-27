# Learnings (building a coach on LinkedIn)

## Service worker message passing

The popup dies. The content script cannot hold the Gemini key. Analyze has to be a background message with a 60s abort, a per-tab cooldown, and an in-memory cache keyed by a short hash of resume+JD. Forgetting any of those looks like “the extension is broken” to a user who clicked Analyze twice.

## Content script isolation

The Corgi lives in Shadow DOM (`jobs-dog.ts`). LinkedIn’s CSS cannot flatten it, but we also cannot reuse page fonts blindly. Tokens are duplicated in `src/lib/theme-tokens.css` for the shadow root.

A reload of the unpacked extension kills the old world and leaves a dead host node. `replaceDogHost` has to delete leftovers before attach, or the plan never appears.

## LinkedIn DOM fragility

Hashed jobs search-results pages often have **no `h1`**. Title/company then come from `document.title` (`Title | Company | LinkedIn`). Card ids show up as `currentJobId`, `jobId`, or `data-occludable-job-id`. One selector is a bug.

## Why Gemini runs in the background, not the popup

Popup close aborts work. Content scripts are the wrong place for secrets. The service worker is the only honest home for `fetch` + rate limits.

## Stretch this hackathon

Attempted full field-highlight assist on Easy Apply; shipped it as **read-only highlight + copy-to-clipboard v1**. That was the ambitious line we could finish without crossing “bot applies as you.”
