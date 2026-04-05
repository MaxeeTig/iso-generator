import fs from 'fs/promises'
import path from 'path'
import yaml from 'js-yaml'
import { config } from '../config.js'

export async function loadAllScenarios() {
  const dir = config.scenariosDir
  let names = []
  try {
    names = await fs.readdir(dir)
  } catch {
    return []
  }
  const yamlFiles = names
    .filter((n) => n.endsWith('.yaml') || n.endsWith('.yml'))
    .sort((a, b) => a.localeCompare(b))

  const byName = new Map()
  for (const file of yamlFiles) {
    const text = await fs.readFile(path.join(dir, file), 'utf8')
    const parsed = yaml.load(text)
    const list = parsed?.scenarios
    if (Array.isArray(list)) {
      for (const s of list) {
        if (s?.name && !byName.has(s.name)) byName.set(s.name, s)
      }
    }
  }
  return [...byName.values()]
}
