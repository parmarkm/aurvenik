import { cpSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// PDF.js constructs resource URLs at runtime and needs the original file names.
// Serve all resources alongside the app. No OCR data or fonts come from a CDN.
function readerAssets(): Plugin {
  return {
    name: 'local-document-reader',
    apply: 'build',
    writeBundle({ dir }) {
      if (!dir) return
      const target = join(dir, 'document-reader')
      mkdirSync(target, { recursive: true })
      for (const name of ['standard_fonts', 'cmaps', 'wasm', 'LICENSE']) {
        cpSync(join('node_modules/pdfjs-dist', name), join(target, name), {
          recursive: true, filter: path => !path.includes('quickjs-eval'),
        })
      }
      cpSync('node_modules/tesseract-wasm/LICENSE.md', join(target, 'LICENSE-tesseract-wasm.md'))
      cpSync('web/materials/documents/reader/notices.txt', join(target, 'notices.txt'))
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), readerAssets()],
  test: { include: ['**/*.test.ts'], testTimeout: 25_000, hookTimeout: 25_000 },
})
