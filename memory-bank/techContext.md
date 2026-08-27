# Tech context

React 18, TypeScript, Vite, Tailwind (coffee tokens from Mockaccino), Vitest, Chrome MV3. Env: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_ANALYZE_FUNCTION` (defaults to `aicorgi-analyze` on Rohit’s Supabase project). Gemini key stays server-side as `GEMINI_API_KEY` on that function; without it, Analyze uses a keyword fallback (also in the extension if the function is down).

Chrome icons live in `icons/` (16/32/48/128 plus `logo.png` at 512). The same art is imported in UI as `src/assets/corgi-logo.png`. `npm run build` copies `icons/` into `dist/icons/`.
