import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))

// Builds the layout harness (test/index.html) with the host SDK replaced by a stub.
export default defineConfig({
  root: here('.'),
  plugins: [react()],
  resolve: {
    alias: [{ find: /^@kirocrew\/app-sdk$/, replacement: here('./stub-sdk.ts') }],
  },
  build: { outDir: here('./.harness'), emptyOutDir: true, minify: false },
  logLevel: 'warn',
})
