import path from 'path'
import Fastify from 'fastify'
import cors from '@fastify/cors'
import fastifyStatic from '@fastify/static'
import { config } from './config.js'
import {
  initDatabase,
  loadSettings,
  saveSettings,
  listTransactions,
  clearTransactions,
  insertTransaction,
  listCardProfiles,
  createCardProfile,
  updateCardProfile,
  deleteCardProfile,
  listMerchantProfiles,
  createMerchantProfile,
  updateMerchantProfile,
  deleteMerchantProfile,
} from './db/index.js'
import { loadAllScenarios } from './services/scenarios.js'
import { executeScenarioMock } from './services/mockExecutor.js'
import { executeScenarioLive } from './services/liveExecutor.js'
import { tcpHostSession } from './host/tcpSession.js'
import { redactIsoFields } from './lib/maskPan.js'
import {
  buildMockSessionRow,
  buildScenarioAttemptFailureRow,
  transactionRowFromSignOffResult,
  transactionRowFromSignOnResult,
} from './lib/transactionRow.js'

await initDatabase()

/** When MOCK_HOST=true, operator "sign-on" is a logical session gate (no TCP). */
let mockSignedOn = false

async function buildApp() {
  const app = Fastify({ logger: true })

  await app.register(cors, { origin: true })

  app.get('/api/health', async () => ({ ok: true }))

  app.get('/api/scenarios', async () => {
    const scenarios = await loadAllScenarios()
    return { scenarios }
  })

  app.get('/api/settings', async () => loadSettings())

  app.put('/api/settings', async (req) => {
    const body = req.body || {}
    const cur = loadSettings()
    const next = { ...cur, ...body }
    saveSettings(next)
    return loadSettings()
  })

  app.get('/api/profiles/cards', async () => ({ profiles: listCardProfiles() }))

  app.post('/api/profiles/cards', async (req, reply) => {
    try {
      return createCardProfile(req.body || {})
    } catch (e) {
      return reply.code(400).send({ error: e.message })
    }
  })

  app.put('/api/profiles/cards/:id', async (req, reply) => {
    try {
      const updated = updateCardProfile(req.params.id, req.body || {})
      if (!updated) return reply.code(404).send({ error: 'Card profile not found' })
      return updated
    } catch (e) {
      return reply.code(400).send({ error: e.message })
    }
  })

  app.delete('/api/profiles/cards/:id', async (req, reply) => {
    const ok = deleteCardProfile(req.params.id)
    if (!ok) return reply.code(404).send({ error: 'Card profile not found' })
    return { ok: true }
  })

  app.get('/api/profiles/merchants', async () => ({ profiles: listMerchantProfiles() }))

  app.post('/api/profiles/merchants', async (req, reply) => {
    try {
      return createMerchantProfile(req.body || {})
    } catch (e) {
      return reply.code(400).send({ error: e.message })
    }
  })

  app.put('/api/profiles/merchants/:id', async (req, reply) => {
    try {
      const updated = updateMerchantProfile(req.params.id, req.body || {})
      if (!updated) return reply.code(404).send({ error: 'Merchant profile not found' })
      return updated
    } catch (e) {
      return reply.code(400).send({ error: e.message })
    }
  })

  app.delete('/api/profiles/merchants/:id', async (req, reply) => {
    const ok = deleteMerchantProfile(req.params.id)
    if (!ok) return reply.code(404).send({ error: 'Merchant profile not found' })
    return { ok: true }
  })

  app.get('/api/transactions', async (req) => {
    const limit = Number(req.query?.limit) || 200
    return { transactions: listTransactions(limit) }
  })

  app.delete('/api/transactions', async () => {
    clearTransactions()
    return { ok: true }
  })

  app.get('/api/session', async () => {
    if (config.mockHost) {
      return { connected: false, signedOn: mockSignedOn, mockHost: true, lastError: null, host: null, port: null }
    }
    return { ...tcpHostSession.getStatus(), mockHost: false }
  })

  app.post('/api/session/sign-on', async (req, reply) => {
    if (config.mockHost) {
      mockSignedOn = true
      const row = buildMockSessionRow('sign_on')
      insertTransaction(row)
      return {
        ok: true,
        entry: apiRow(row),
        session: { connected: false, signedOn: true, mockHost: true },
      }
    }
    const settings = loadSettings()
    const result = await tcpHostSession.signOn(settings)
    const row = transactionRowFromSignOnResult(result, settings)
    insertTransaction(row)
    const session = { ...tcpHostSession.getStatus(), mockHost: false }
    if (!result.ok) {
      return reply.code(500).send({ error: result.error, entry: apiRow(row), session })
    }
    return {
      ok: true,
      entry: apiRow(row),
      response: redactIsoFields(result.response),
      session,
    }
  })

  app.post('/api/session/sign-off', async (req, reply) => {
    if (config.mockHost) {
      mockSignedOn = false
      const row = buildMockSessionRow('sign_off')
      insertTransaction(row)
      return {
        ok: true,
        entry: apiRow(row),
        session: { connected: false, signedOn: false, mockHost: true },
      }
    }
    const result = await tcpHostSession.signOff()
    const row = transactionRowFromSignOffResult(result)
    insertTransaction(row)
    const session = { ...tcpHostSession.getStatus(), mockHost: false }
    if (!result.ok) {
      return reply.code(500).send({ error: result.error, entry: apiRow(row), session })
    }
    return {
      ok: true,
      entry: apiRow(row),
      response: result.response ? redactIsoFields(result.response) : null,
      session,
    }
  })

  if (process.env.NODE_ENV !== 'production') {
    app.get('/', async (req, reply) => reply.redirect(302, config.devUiUrl))
  }

  app.post('/api/execute', async (req, reply) => {
    const { scenarioNames } = req.body || {}
    if (!Array.isArray(scenarioNames) || scenarioNames.length === 0) {
      return reply.code(400).send({ error: 'scenarioNames array required' })
    }
    const all = await loadAllScenarios()
    const selected = all.filter((s) => scenarioNames.includes(s.name))
    if (selected.length === 0) {
      return reply.code(400).send({ error: 'No matching scenarios' })
    }
    const settings = loadSettings()
    const useMock = config.mockHost
    if (useMock && !mockSignedOn) {
      return reply.code(403).send({ error: 'Sign on first (mock session)' })
    }
    if (!useMock && !tcpHostSession.signedOn) {
      return reply.code(403).send({ error: 'Sign on to host first (or set MOCK_HOST=true)' })
    }

    const batch = []
    for (const scenario of selected) {
      try {
        const entries = useMock
          ? await executeScenarioMock(scenario, settings)
          : await executeScenarioLive(scenario, settings)
        for (const row of entries) insertTransaction(row)
        batch.push(...entries)
      } catch (e) {
        const failRow = buildScenarioAttemptFailureRow(scenario, e.message)
        insertTransaction(failRow)
        batch.push(failRow)
        const reversed = [...batch].reverse()
        return reply.code(500).send({
          error: e.message,
          entries: reversed.map(apiRow),
        })
      }
    }
    const reversed = [...batch].reverse()
    return { entries: reversed.map(apiRow) }
  })

  if (process.env.NODE_ENV === 'production') {
    const dist = path.join(config.rootDir, 'dist')
    await app.register(fastifyStatic, { root: dist, prefix: '/' })
    app.setNotFoundHandler((req, reply) => {
      if (req.raw.url.startsWith('/api')) {
        reply.code(404).send({ error: 'Not found' })
        return
      }
      reply.sendFile('index.html')
    })
  }

  return app
}

function apiRow(row) {
  return {
    ...row,
    request: redactIsoFields(row.request),
    response: redactIsoFields(row.response),
    requestSummary: { ...row.requestSummary, pan: row.maskedPan },
  }
}

const app = await buildApp()
await app.listen({ port: config.apiPort, host: '0.0.0.0' })
console.log(`API listening on http://127.0.0.1:${config.apiPort}`)
if (process.env.NODE_ENV !== 'production') {
  console.log(`Open the operator UI at ${config.devUiUrl} (Vite proxies /api → this server).`)
}
