import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

/**
 * @param {string | undefined} customPath
 * @returns {import('./buildResponse.js').FixtureRule[]}
 */
export function loadFixtureRules(customPath) {
  const p =
    customPath ||
    path.join(__dirname, '..', 'fixtures', 'overrides.json')
  try {
    const raw = fs.readFileSync(p, 'utf8')
    const data = JSON.parse(raw)
    return Array.isArray(data.rules) ? data.rules : []
  } catch (e) {
    if (e.code === 'ENOENT') return []
    throw e
  }
}
