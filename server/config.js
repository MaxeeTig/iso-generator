import path from 'path'
import { fileURLToPath } from 'url'
import dotenv from 'dotenv'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')

dotenv.config({ path: path.join(rootDir, '.env') })

const env = process.env

export const config = {
  rootDir,
  apiPort: Number(env.API_PORT || 8787),
  /** Where Vite serves the UI during `npm run dev` (API redirects GET / here when not in production). */
  devUiUrl: env.DEV_UI_URL || 'http://127.0.0.1:5173',
  dataDir: path.resolve(rootDir, env.DATA_DIR || 'data/runtime'),
  scenariosDir: path.resolve(rootDir, env.SCENARIOS_DIR || 'data/scenarios'),
  dbFileName: env.SQLITE_FILE || 'app.sqlite',
  mockHost: env.MOCK_HOST === 'true' || env.MOCK_HOST === '1',
  keepaliveIntervalMs: Number(env.KEEPALIVE_INTERVAL_MS || 30_000),
  ioTimeoutMs: Number(env.IO_TIMEOUT_MS || 15_000),
}
