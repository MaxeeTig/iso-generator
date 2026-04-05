/**
 * Build ISO response messages for the SmartVista-style test host.
 * Does not read generator scenario YAML; behavior is driven by this module + optional fixtures.
 */

/** @typedef {{ when?: Record<string, string>, merge?: Record<string, string> }} FixtureRule */

const RESPONSE_MTI = {
  '1100': '1110',
  '1120': '1130',
  '1200': '1210',
  '1220': '1230',
  '1221': '1230',
  '1420': '1430',
  '1421': '1430',
  '1600': '1610',
  '1804': '1814',
}

const FINANCIAL_MTIS = new Set([
  '1100',
  '1120',
  '1200',
  '1220',
  '1221',
  '1420',
  '1421',
  '1600',
])

function padRrn(s) {
  const t = String(s ?? '').replace(/\D/g, '').slice(-12)
  return t.padStart(12, '0')
}

/**
 * @param {Record<string, string>} req
 * @returns {Record<string, string>}
 */
function networkResponse(req) {
  const f24 = String(req['24'] ?? '').trim()
  return {
    t: '1814',
    '7': req['7'] ?? '',
    '11': req['11'] ?? '',
    '12': req['12'] ?? '',
    '24': f24,
    '39': '000',
  }
}

/**
 * @param {Record<string, string>} req
 * @param {string} respMti
 * @returns {Record<string, string>}
 */
function financialResponse(req, respMti) {
  const rrn = req['37']?.trim() || padRrn(Date.now())
  const base = {
    t: respMti,
    '7': req['7'] ?? '',
    '11': req['11'] ?? '',
    '12': req['12'] ?? '',
    '37': rrn,
    '39': '000',
    '38': '123456',
  }
  for (const f of ['2', '4', '32', '41', '42', '49']) {
    if (req[f] != null && req[f] !== '') base[f] = req[f]
  }
  return base
}

function responseMtiFor(reqMti) {
  const m = String(reqMti).padStart(4, '0')
  if (RESPONSE_MTI[m]) return RESPONSE_MTI[m]
  const chars = m.split('')
  if (chars[2] === '0') {
    chars[2] = '1'
    return chars.join('')
  }
  if (chars[2] === '2') {
    chars[2] = '3'
    return chars.join('')
  }
  return '1814'
}

function ruleMatches(when, req) {
  if (!when || typeof when !== 'object') return false
  const keys = Object.keys(when).filter((k) => k !== 'comment')
  if (keys.length === 0) return false
  for (const k of keys) {
    const v = when[k]
    const field = k === 'mti' ? 't' : k
    const got = String(req[field] ?? '').trim()
    const want = String(v).trim()
    if (want === '*') continue
    if (got !== want) return false
  }
  return true
}

/**
 * @param {FixtureRule[]} rules
 * @param {Record<string, string>} req
 * @param {Record<string, string>} resp
 */
function applyFixtureRules(rules, req, resp) {
  if (!Array.isArray(rules)) return
  for (const rule of rules) {
    if (ruleMatches(rule.when, req)) {
      const m = rule.merge && typeof rule.merge === 'object' ? rule.merge : {}
      for (const [k, v] of Object.entries(m)) {
        if (k !== 'comment') resp[k] = v
      }
      break
    }
  }
}

/**
 * @param {object} opts
 * @param {Record<string, string>} opts.request
 * @param {boolean} opts.signedOn
 * @param {boolean} opts.requireSignOn
 * @param {FixtureRule[]} [opts.fixtureRules]
 * @returns {{ response: Record<string, string>, nextSignedOn: boolean }}
 */
export function buildResponse(opts) {
  const req = opts.request
  const mti = String(req.t ?? '').padStart(4, '0')
  let nextSignedOn = opts.signedOn

  if (mti === '1804') {
    const f24 = String(req['24'] ?? '').trim()
    const resp = networkResponse(req)
    applyFixtureRules(opts.fixtureRules || [], req, resp)
    const rc = String(resp['39'] ?? '000').trim()
    const approved = rc === '000' || rc === '00'
    if (f24 === '801' && approved) nextSignedOn = true
    if (f24 === '802') nextSignedOn = false
    return { response: resp, nextSignedOn }
  }

  if (opts.requireSignOn && FINANCIAL_MTIS.has(mti) && !opts.signedOn) {
    const respMti = responseMtiFor(mti)
    const resp = financialResponse(req, respMti)
    resp['39'] = '096'
    delete resp['38']
    applyFixtureRules(opts.fixtureRules || [], req, resp)
    return { response: resp, nextSignedOn }
  }

  const respMti = RESPONSE_MTI[mti] || responseMtiFor(mti)
  const resp = financialResponse(req, respMti)
  applyFixtureRules(opts.fixtureRules || [], req, resp)
  return { response: resp, nextSignedOn }
}

export { FINANCIAL_MTIS, RESPONSE_MTI }
