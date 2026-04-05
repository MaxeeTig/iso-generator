import fs from 'fs'
import path from 'path'
import { randomUUID } from 'node:crypto'
import Database from 'better-sqlite3'
import { config } from '../config.js'
import { redactIsoFields } from '../lib/maskPan.js'

const DEFAULT_SETTINGS_ROW = {
  host_ip: '176.113.80.246',
  host_port: '8583',
  pan: '4111111111111111',
  expiry: '2512',
  merchant_id: 'MERCHANT00001',
  merchant_name: 'ShopX',
  merchant_city: 'CITY',
  merchant_country: 'PL',
  currency: '978',
  amount: '10.00',
}

/** Stable ids so INSERT OR IGNORE can repopulate empty DBs without duplicates. */
const CARD_PROFILE_SEEDS = [
  ['seed-card-visa', 'Visa test 1111 / 12-25', '4111111111111111', '2512', 0],
  ['seed-card-mc', 'MC test 1111 / 08-26', '5555444433331111', '2608', 1],
]

const MERCHANT_PROFILE_SEEDS = [
  ['seed-merchant-shopx', 'ShopX / CITY / PL', 'MERCHANT00001', 'ShopX', 'CITY', 'PL', 0],
  ['seed-merchant-fuelhub', 'FuelHub / GDANSK / PL', 'MERCHANT00991', 'FuelHub', 'GDANSK', 'PL', 1],
]

let db = null
let dbPath = null

export async function initDatabase() {
  fs.mkdirSync(config.dataDir, { recursive: true })
  dbPath = path.join(config.dataDir, config.dbFileName || 'app.sqlite')
  db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  migrate()
}

function ensureSettingsColumn(name, sqlType) {
  const cols = db.prepare('PRAGMA table_info(settings)').all()
  if (cols.some((c) => c.name === name)) return
  db.exec(`ALTER TABLE settings ADD COLUMN ${name} ${sqlType}`)
}

function migrate() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      host_ip TEXT NOT NULL,
      host_port TEXT NOT NULL,
      pan TEXT NOT NULL,
      expiry TEXT NOT NULL,
      merchant_id TEXT NOT NULL,
      merchant_name TEXT NOT NULL,
      merchant_city TEXT NOT NULL,
      merchant_country TEXT NOT NULL,
      currency TEXT NOT NULL,
      amount TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      scenario_name TEXT NOT NULL,
      step_id TEXT NOT NULL,
      request_mti TEXT,
      response_mti TEXT,
      response_code TEXT,
      status TEXT NOT NULL,
      masked_pan TEXT,
      request_json TEXT NOT NULL,
      response_json TEXT NOT NULL,
      explanation TEXT
    );
  `)
  ensureSettingsColumn('selected_card_profile_id', 'TEXT')
  ensureSettingsColumn('selected_merchant_profile_id', 'TEXT')
  const row = db.prepare('SELECT COUNT(*) AS c FROM settings').get()
  if (row.c === 0) {
    db.prepare(
      `INSERT INTO settings (id, host_ip, host_port, pan, expiry, merchant_id, merchant_name, merchant_city, merchant_country, currency, amount)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      DEFAULT_SETTINGS_ROW.host_ip,
      DEFAULT_SETTINGS_ROW.host_port,
      DEFAULT_SETTINGS_ROW.pan,
      DEFAULT_SETTINGS_ROW.expiry,
      DEFAULT_SETTINGS_ROW.merchant_id,
      DEFAULT_SETTINGS_ROW.merchant_name,
      DEFAULT_SETTINGS_ROW.merchant_city,
      DEFAULT_SETTINGS_ROW.merchant_country,
      DEFAULT_SETTINGS_ROW.currency,
      DEFAULT_SETTINGS_ROW.amount,
    )
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS card_profiles (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      pan TEXT NOT NULL,
      expiry TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS merchant_profiles (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      merchant_id TEXT NOT NULL,
      merchant_name TEXT NOT NULL,
      merchant_city TEXT NOT NULL,
      merchant_country TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );
  `)

  ensureBuiltInProfileSeeds()
}

export function persist() {
  /* WAL checkpoints periodically; optional noop */
}

export function getDb() {
  if (!db) throw new Error('Database not initialized')
  return db
}

function ensureBuiltInProfileSeeds() {
  const d = getDb()
  const insC = d.prepare(
    'INSERT OR IGNORE INTO card_profiles (id, label, pan, expiry, sort_order) VALUES (?, ?, ?, ?, ?)',
  )
  for (const row of CARD_PROFILE_SEEDS) {
    insC.run(...row)
  }
  const insM = d.prepare(
    'INSERT OR IGNORE INTO merchant_profiles (id, label, merchant_id, merchant_name, merchant_city, merchant_country, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
  )
  for (const row of MERCHANT_PROFILE_SEEDS) {
    insM.run(...row)
  }
}

export function rowToSettings(row) {
  if (!row) return null
  return {
    hostIp: row.host_ip,
    hostPort: row.host_port,
    pan: row.pan,
    expiry: row.expiry,
    merchantId: row.merchant_id,
    merchantName: row.merchant_name,
    merchantCity: row.merchant_city,
    merchantCountry: row.merchant_country,
    currency: row.currency,
    amount: row.amount,
    selectedCardProfileId:
      row.selected_card_profile_id === undefined || row.selected_card_profile_id === null
        ? null
        : row.selected_card_profile_id,
    selectedMerchantProfileId:
      row.selected_merchant_profile_id === undefined || row.selected_merchant_profile_id === null
        ? null
        : row.selected_merchant_profile_id,
  }
}

function merchantFieldsMatchProfile(s, p) {
  return (
    p.merchantId === s.merchantId &&
    p.merchantName === s.merchantName &&
    p.merchantCity === s.merchantCity &&
    p.merchantCountry === s.merchantCountry
  )
}

/** If no profile is linked (NULL) and exactly one saved profile matches current fields, link it once. */
function backfillProfileSelections(s) {
  if (!s) return s
  let next = s
  let changed = false
  if (s.selectedCardProfileId == null) {
    ensureBuiltInProfileSeeds()
    const cards = listCardProfiles()
    const matches = cards.filter((p) => p.pan === s.pan && p.expiry === s.expiry)
    if (matches.length === 1) {
      next = { ...next, selectedCardProfileId: matches[0].id }
      changed = true
    }
  }
  if (next.selectedMerchantProfileId == null) {
    ensureBuiltInProfileSeeds()
    const merchants = listMerchantProfiles()
    const matches = merchants.filter((p) => merchantFieldsMatchProfile(next, p))
    if (matches.length === 1) {
      next = { ...next, selectedMerchantProfileId: matches[0].id }
      changed = true
    }
  }
  if (changed) saveSettings(next)
  return next
}

export function loadSettings() {
  const row = getDb().prepare('SELECT * FROM settings WHERE id = 1').get()
  const s = rowToSettings(row)
  return backfillProfileSelections(s)
}

export function saveSettings(s) {
  const cardSel = s.selectedCardProfileId === undefined ? null : s.selectedCardProfileId
  const merchSel = s.selectedMerchantProfileId === undefined ? null : s.selectedMerchantProfileId
  getDb()
    .prepare(
      `UPDATE settings SET
        host_ip = ?, host_port = ?, pan = ?, expiry = ?,
        merchant_id = ?, merchant_name = ?, merchant_city = ?, merchant_country = ?,
        currency = ?, amount = ?,
        selected_card_profile_id = ?, selected_merchant_profile_id = ?
       WHERE id = 1`,
    )
    .run(
      s.hostIp,
      s.hostPort,
      s.pan,
      s.expiry,
      s.merchantId,
      s.merchantName,
      s.merchantCity,
      s.merchantCountry,
      s.currency,
      s.amount,
      cardSel,
      merchSel,
    )
}

function dbRowToApi(r) {
  const rawReq = JSON.parse(r.request_json)
  const rawResp = JSON.parse(r.response_json)
  const req = redactIsoFields(rawReq)
  const resp = redactIsoFields(rawResp)
  return {
    id: r.id,
    createdAt: r.created_at,
    scenarioName: r.scenario_name,
    stepId: r.step_id,
    requestSummary: {
      mti: r.request_mti,
      pan: r.masked_pan,
      amount: req['4'] ?? '-',
      merchant: req['42'] ?? '-',
      rrn: req['37'] ?? '-',
    },
    responseSummary: {
      mti: r.response_mti,
      rc: r.response_code,
      auth: resp['38'] ?? '-',
      rrn: resp['37'] ?? '-',
    },
    status: r.status,
    explanation: r.explanation,
    request: req,
    response: resp,
    maskedPan: r.masked_pan,
  }
}

export function listTransactions(limit = 200) {
  const rows = getDb()
    .prepare('SELECT * FROM transactions ORDER BY created_at DESC LIMIT ?')
    .all(limit)
  return rows.map(dbRowToApi)
}

export function clearTransactions() {
  getDb().prepare('DELETE FROM transactions').run()
}

function rowToCardProfile(r) {
  return { id: r.id, label: r.label, pan: r.pan, expiry: r.expiry }
}

function rowToMerchantProfile(r) {
  return {
    id: r.id,
    label: r.label,
    merchantId: r.merchant_id,
    merchantName: r.merchant_name,
    merchantCity: r.merchant_city,
    merchantCountry: r.merchant_country,
  }
}

export function listCardProfiles() {
  ensureBuiltInProfileSeeds()
  const rows = getDb()
    .prepare('SELECT id, label, pan, expiry FROM card_profiles ORDER BY sort_order ASC, label ASC')
    .all()
  return rows.map(rowToCardProfile)
}

export function getCardProfileById(id) {
  const row = getDb().prepare('SELECT id, label, pan, expiry FROM card_profiles WHERE id = ?').get(id)
  return row ? rowToCardProfile(row) : null
}

export function createCardProfile(body) {
  const label = String(body?.label ?? '').trim()
  const pan = String(body?.pan ?? '').trim()
  const expiry = String(body?.expiry ?? '').trim()
  if (!label || !pan || !expiry) throw new Error('label, pan, and expiry are required')
  const id = randomUUID()
  const { n } = getDb().prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM card_profiles').get()
  getDb()
    .prepare('INSERT INTO card_profiles (id, label, pan, expiry, sort_order) VALUES (?, ?, ?, ?, ?)')
    .run(id, label, pan, expiry, n)
  return getCardProfileById(id)
}

export function updateCardProfile(id, body) {
  const label = String(body?.label ?? '').trim()
  const pan = String(body?.pan ?? '').trim()
  const expiry = String(body?.expiry ?? '').trim()
  if (!label || !pan || !expiry) throw new Error('label, pan, and expiry are required')
  const r = getDb()
    .prepare('UPDATE card_profiles SET label = ?, pan = ?, expiry = ? WHERE id = ?')
    .run(label, pan, expiry, id)
  if (r.changes === 0) return null
  return getCardProfileById(id)
}

export function deleteCardProfile(id) {
  const r = getDb().prepare('DELETE FROM card_profiles WHERE id = ?').run(id)
  return r.changes > 0
}

export function listMerchantProfiles() {
  ensureBuiltInProfileSeeds()
  const rows = getDb()
    .prepare(
      'SELECT id, label, merchant_id, merchant_name, merchant_city, merchant_country FROM merchant_profiles ORDER BY sort_order ASC, label ASC',
    )
    .all()
  return rows.map(rowToMerchantProfile)
}

export function getMerchantProfileById(id) {
  const row = getDb()
    .prepare(
      'SELECT id, label, merchant_id, merchant_name, merchant_city, merchant_country FROM merchant_profiles WHERE id = ?',
    )
    .get(id)
  return row ? rowToMerchantProfile(row) : null
}

export function createMerchantProfile(body) {
  const label = String(body?.label ?? '').trim()
  const merchantId = String(body?.merchantId ?? '').trim()
  const merchantName = String(body?.merchantName ?? '').trim()
  const merchantCity = String(body?.merchantCity ?? '').trim()
  const merchantCountry = String(body?.merchantCountry ?? '').trim()
  if (!label || !merchantId || !merchantName || !merchantCity || !merchantCountry) {
    throw new Error('label and all merchant fields are required')
  }
  const id = randomUUID()
  const { n } = getDb().prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM merchant_profiles').get()
  getDb()
    .prepare(
      'INSERT INTO merchant_profiles (id, label, merchant_id, merchant_name, merchant_city, merchant_country, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    .run(id, label, merchantId, merchantName, merchantCity, merchantCountry, n)
  return getMerchantProfileById(id)
}

export function updateMerchantProfile(id, body) {
  const label = String(body?.label ?? '').trim()
  const merchantId = String(body?.merchantId ?? '').trim()
  const merchantName = String(body?.merchantName ?? '').trim()
  const merchantCity = String(body?.merchantCity ?? '').trim()
  const merchantCountry = String(body?.merchantCountry ?? '').trim()
  if (!label || !merchantId || !merchantName || !merchantCity || !merchantCountry) {
    throw new Error('label and all merchant fields are required')
  }
  const r = getDb()
    .prepare(
      'UPDATE merchant_profiles SET label = ?, merchant_id = ?, merchant_name = ?, merchant_city = ?, merchant_country = ? WHERE id = ?',
    )
    .run(label, merchantId, merchantName, merchantCity, merchantCountry, id)
  if (r.changes === 0) return null
  return getMerchantProfileById(id)
}

export function deleteMerchantProfile(id) {
  const r = getDb().prepare('DELETE FROM merchant_profiles WHERE id = ?').run(id)
  return r.changes > 0
}

export function insertTransaction(row) {
  const requestJson = JSON.stringify(row.request)
  const responseJson = JSON.stringify(row.response)
  getDb()
    .prepare(
      `INSERT INTO transactions (
        id, created_at, scenario_name, step_id, request_mti, response_mti, response_code,
        status, masked_pan, request_json, response_json, explanation
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      row.id,
      row.createdAt,
      row.scenarioName,
      row.stepId,
      row.requestSummary.mti,
      row.responseSummary.mti,
      row.responseSummary.rc,
      row.status,
      row.maskedPan,
      requestJson,
      responseJson,
      row.explanation,
    )
}
