# Tech context

React 18, TypeScript, Vite, Tailwind (coffee tokens plus `--coffee-ember` / `#dd8448`), Vitest, Chrome MV3, `rough-notation` for LinkedIn guide marks. Ember utilities live in `src/index.css`; content-script tokens are duplicated in `src/lib/theme-tokens.css` for ShadowRoot. Offline keyword ranking is `src/lib/tfidf.ts`. Env: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_ANALYZE_FUNCTION` (defaults to `aicorgi-analyze`). Gemini key stays server-side as `GEMINI_API_KEY`.

Scripts: `npm run build` (extension `dist/`), `npm run build:demo` (static Jobs dashboard in `demo-dist/`), `npm run test:run`.

Chrome icons live in `icons/`. The same art is imported in UI as `src/assets/corgi-logo.png`.
