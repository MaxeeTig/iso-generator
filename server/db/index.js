import fs from 'fs'
import path from 'path'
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

let db = null
let dbPath = null

export async function initDatabase() {
  fs.mkdirSync(config.dataDir, { recursive: true })
  dbPath = path.join(config.dataDir, config.dbFileName || 'app.sqlite')
  db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  migrate()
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
}

export function persist() {
  /* WAL checkpoints periodically; optional noop */
}

export function getDb() {
  if (!db) throw new Error('Database not initialized')
  return db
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
  }
}

export function loadSettings() {
  const row = getDb().prepare('SELECT * FROM settings WHERE id = 1').get()
  return rowToSettings(row)
}

export function saveSettings(s) {
  getDb()
    .prepare(
      `UPDATE settings SET
        host_ip = ?, host_port = ?, pan = ?, expiry = ?,
        merchant_id = ?, merchant_name = ?, merchant_city = ?, merchant_country = ?,
        currency = ?, amount = ?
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
