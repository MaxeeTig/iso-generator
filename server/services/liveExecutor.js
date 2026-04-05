import { buildScenarioRequest } from '../lib/buildScenarioRequest.js'
import { maskPan } from '../lib/maskPan.js'
import { tcpHostSession } from '../host/tcpSession.js'

function normalizeField55(value) {
  if (value == null) return undefined
  if (Buffer.isBuffer(value)) return value
  const s = String(value)
  if (/^[0-9a-fA-F]+$/.test(s) && s.length % 2 === 0) return Buffer.from(s, 'hex')
  return s
}

function prepareForPack(request) {
  const out = { ...request }
  if (out.stan != null && out['11'] == null) out['11'] = String(out.stan).padStart(6, '0')
  delete out.stan
  if (out['55'] != null) out['55'] = normalizeField55(out['55'])
  return out
}

export async function executeScenarioLive(scenario, settings) {
  if (!tcpHostSession.signedOn) throw new Error('Not signed on to host')

  const steps = scenario.steps || []
  const prior = {}
  const entries = []

  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index]
    const request = buildScenarioRequest(step, settings, prior)
    const toSend = prepareForPack(request)
    const response = await tcpHostSession.sendIso(toSend)

    const rc = (response['39'] ?? '???').trim()
    const ok = rc === '000' || rc === '00'

    const result = {
      id: `${scenario.name}-${step.id}-${Date.now()}-${index}`,
      scenarioName: scenario.name,
      scenarioDescription: scenario.description,
      stepId: step.id,
      request,
      response,
      requestSummary: {
        mti: request.t,
        pan: maskPan(request['2']),
        amount: request['4'],
        merchant: request['42'],
        rrn: request['37'] || '-',
      },
      responseSummary: {
        mti: response.t,
        rc: response['39'] ?? '-',
        auth: response['38'] ?? '-',
        rrn: response['37'] ?? '-',
      },
      status: ok ? 'ok' : 'error',
      explanation: ok ? 'Approved by host' : `Host declined: response code ${rc}`,
      createdAt: new Date().toISOString(),
      maskedPan: maskPan(request['2']),
    }

    prior[step.id] = result
    entries.push(result)
  }

  return entries
}
