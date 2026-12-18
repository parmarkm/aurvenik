import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'

const port = '3407'
const baseURL = `http://127.0.0.1:${port}`
const dataDir = mkdtempSync(join(tmpdir(), 'aurvenik-e2e-'))
process.once('exit', () => rmSync(dataDir, { recursive: true, force: true, maxRetries: 3 }))

const systemChromium = '/usr/bin/chromium'
const executablePath = process.env.CHROMIUM_EXECUTABLE_PATH
  || (process.platform === 'linux' && existsSync(systemChromium) ? systemChromium : undefined)

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  use: { baseURL, launchOptions: { executablePath } },
  webServer: {
    command: 'pnpm exec tsx tests/fixture-server.ts',
    url: baseURL,
    env: { PORT: port, AURVENIK_DATA_DIR: dataDir, AURVENIK_PRACTICE_ROOT: dataDir, OLLAMA_URL: '', OLLAMA_MODEL: '' },
  },
})
