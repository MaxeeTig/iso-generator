import { spawn } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const env = { ...process.env }

const api = spawn('node', ['server/index.js'], { cwd: root, stdio: 'inherit', env })
const vite = spawn('node', ['./node_modules/vite/bin/vite.js'], { cwd: root, stdio: 'inherit', env })

function shutdown() {
  api.kill('SIGTERM')
  vite.kill('SIGTERM')
}

process.on('SIGINT', () => {
  shutdown()
  process.exit(0)
})
process.on('SIGTERM', () => {
  shutdown()
  process.exit(0)
})

api.on('exit', (code) => {
  if (code != null && code !== 0) vite.kill('SIGTERM')
})
vite.on('exit', (code) => {
  if (code != null && code !== 0) api.kill('SIGTERM')
})
