import { defineConfig, loadEnv } from 'vite'
import { resolve } from 'path'

function neutralizeInvalidImporterUrl() {
  return {
    name: 'neutralize-invalid-importer-url',
    generateBundle(_options: unknown, bundle: Record<string, { type: string; code?: string }>) {
      for (const output of Object.values(bundle)) {
        if (output.type !== 'chunk' || typeof output.code !== 'string') continue
        output.code = output.code.replace(
          /e&&"SCRIPT"===e\.tagName\.toUpperCase\(\)&&e\.src\|\|/g,
          ''
        )
      }
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [neutralizeInvalidImporterUrl()],
    base: '',
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(env.VITE_SUPABASE_URL || ''),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(env.VITE_SUPABASE_ANON_KEY || ''),
      'import.meta.env.VITE_GEMINI_MODEL': JSON.stringify(env.VITE_GEMINI_MODEL || 'gemini-1.5-pro-latest'),
      'import.meta.env.VITE_LOG_FULL_PROMPT': JSON.stringify(env.VITE_LOG_FULL_PROMPT || 'false'),
      'import.meta.env': JSON.stringify({
        VITE_SUPABASE_URL: env.VITE_SUPABASE_URL || '',
        VITE_SUPABASE_ANON_KEY: env.VITE_SUPABASE_ANON_KEY || '',
        VITE_GEMINI_MODEL: env.VITE_GEMINI_MODEL || 'gemini-1.5-pro-latest',
        VITE_LOG_FULL_PROMPT: env.VITE_LOG_FULL_PROMPT || 'false',
        MODE: mode,
        DEV: mode === 'development',
        PROD: mode === 'production',
      }),
    },
    resolve: {
      alias: {
        '@': resolve(__dirname, './src'),
      },
    },
    build: {
      minify: 'terser',
      terserOptions: {
        compress: {
          pure_funcs: [
            'console.log',
            'console.info',
            'console.debug',
            'console.trace',
            'console.group',
            'console.groupCollapsed',
            'console.groupEnd',
            'console.time',
            'console.timeEnd',
          ],
          passes: 2,
        },
      },
      outDir: 'dist',
      emptyOutDir: false,
      rollupOptions: {
        input: resolve(__dirname, 'src/content/boot.ts'),
        output: {
          format: 'iife',
          inlineDynamicImports: true,
          manualChunks: undefined,
          entryFileNames: 'content.js',
        },
      },
    },
  }
})
