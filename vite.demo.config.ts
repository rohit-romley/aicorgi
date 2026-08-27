import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'
import { cpSync, mkdirSync } from 'fs'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'copy-demo-icons',
      closeBundle() {
        mkdirSync(resolve(__dirname, 'demo-dist/icons'), { recursive: true })
        cpSync(resolve(__dirname, 'icons'), resolve(__dirname, 'demo-dist/icons'), { recursive: true })
        cpSync(resolve(__dirname, 'demo-dist/jobs.html'), resolve(__dirname, 'demo-dist/index.html'))
      },
    },
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
    },
  },
  build: {
    outDir: 'demo-dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        jobs: resolve(__dirname, 'jobs.html'),
      },
    },
  },
})
