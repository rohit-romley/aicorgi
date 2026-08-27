# Annotation system

See [`ROUGHJS_ANNOTATIONS.md`](./ROUGHJS_ANNOTATIONS.md) for the product story.

## API

```ts
annotateElement(el, { type, color, group, scrollIntoView, animationDuration })
clearPageAnnotations(group?)
countPageAnnotations(group?)
```

Implementation: `src/content/linkedin-annotate.ts`.

Lifecycle: drop existing track for that element → draw `rough-notation` → move SVG to `document.body` in document coordinates → listen for scroll (capture, passive) → hide SVGs → redraw.

Do not leave annotations alive after `disableApplyGlow()` — apply and assist groups are cleared together.
