# Tech context

React 18, TypeScript, Vite, Tailwind (coffee tokens plus `--coffee-ember` / `#dd8448`), Vitest, Chrome MV3, `rough-notation` for LinkedIn guide marks. Ember utilities live in `src/index.css`; content-script tokens are duplicated in `src/lib/theme-tokens.css` for ShadowRoot. Env: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_ANALYZE_FUNCTION` (defaults to `aicorgi-analyze` on Rohit’s Supabase project). Gemini key stays server-side as `GEMINI_API_KEY` on that function; without it, Analyze uses a keyword fallback (also in the extension if the function is down).

Chrome icons live in `icons/` (16/32/48/128 plus `logo.png` at 512). The same art is imported in UI as `src/assets/corgi-logo.png`. `npm run build` copies `icons/` into `dist/icons/`.
