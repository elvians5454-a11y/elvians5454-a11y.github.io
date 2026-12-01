import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { nimboPwa } from './pwa-plugin.ts'

export default defineConfig({
  plugins: [react(), nimboPwa()],
  server: {
    host: '127.0.0.1',
    port: 43123,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 43123,
    strictPort: true,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
