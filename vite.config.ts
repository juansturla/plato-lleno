import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import { securityHeaders } from './src/lib/headers.ts'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  // `vite preview` serves the production headers, to check that the built site works under them.
  preview: {
    headers: securityHeaders(process.env.VITE_SUPABASE_URL ?? loadEnv(mode, process.cwd()).VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321', { https: false }),
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'supabase/functions/**/*.test.ts'],
  },
}))
