import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'
import { readFileSync } from 'fs'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

  return {
    base: './',
    plugins: [react()],
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(env.VITE_SUPABASE_URL || ''),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(env.VITE_SUPABASE_ANON_KEY || ''),
      'import.meta.env.VITE_GEMINI_MODEL': JSON.stringify(env.VITE_GEMINI_MODEL || 'gemini-1.5-pro-latest'),
      'import.meta.env.VITE_LOG_FULL_PROMPT': JSON.stringify(env.VITE_LOG_FULL_PROMPT || 'false'),
      '__APP_VERSION__': JSON.stringify(pkg.version),
    },
    resolve: {
      alias: {
        '@': resolve(__dirname, './src'),
      },
    },
    build: {
      minify: mode === 'production' ? 'terser' : false,
      terserOptions: mode === 'production'
        ? {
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
          }
        : undefined,
      rollupOptions: {
        input: {
          popup: resolve(__dirname, 'popup.html'),
          jobs: resolve(__dirname, 'jobs.html'),
          background: resolve(__dirname, 'src/background/background.ts'),
        },
        output: {
          entryFileNames: (chunkInfo) => {
            const facade = chunkInfo.facadeModuleId ? chunkInfo.facadeModuleId.split('/').pop() : ''
            if (facade === 'background.ts') return 'background.js'
            return 'assets/[name]-[hash].js'
          },
        },
      },
      outDir: 'dist',
      emptyOutDir: true,
    },
  }
})
