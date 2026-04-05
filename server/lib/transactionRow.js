import { maskPan } from './maskPan.js'

/** Reserved scenario name for host session management (sign-on / sign-off). */
export const SESSION_SCENARIO = '_session'

export function buildTransactionRow({
  scenarioName,
  stepId,
  request,
  response,
  status,
  explanation,
}) {
  const req = request ?? {}
  const resp = response ?? {}
  const rcRaw = resp['39']
  const rc = rcRaw != null ? String(rcRaw).trim() : ''
  return {
    id: `${scenarioName}-${stepId}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    scenarioName,
    stepId,
    request: req,
    response: resp,
    maskedPan: maskPan(req['2']),
    requestSummary: {
      mti: req.t ?? null,
      pan: maskPan(req['2']),
      amount: req['4'],
      merchant: req['42'],
      rrn: req['37'] || '-',
    },
    responseSummary: {
      mti: resp.t ?? null,
      rc: rc || (status === 'error' ? '—' : '-'),
      auth: resp['38'] ?? '-',
      rrn: resp['37'] ?? '-',
    },
    status,
    explanation,
    createdAt: new Date().toISOString(),
  }
}

export function buildScenarioAttemptFailureRow(scenario, errorMessage) {
  return buildTransactionRow({
    scenarioName: scenario.name,
    stepId: '_attempt_failed',
    request: { _dump: true, scenario: scenario.name, note: 'Run failed before completing all steps' },
    response: { _dump: true, _error: errorMessage },
    status: 'error',
    explanation: `Attempt failed: ${errorMessage}`,
  })
}

export function buildMockSessionRow(stepId) {
  const isOn = stepId === 'sign_on'
  const request = { t: '1804', '24': isOn ? '801' : '802', _mockHost: true }
  const response = { t: '1814', '39': '000', _mockHost: true }
  return buildTransactionRow({
    scenarioName: SESSION_SCENARIO,
    stepId,
    request,
    response,
    status: 'ok',
    explanation: isOn ? 'Mock host: sign-on (logical session, no TCP)' : 'Mock host: sign-off (logical session, no TCP)',
  })
}

export function transactionRowFromSignOnResult(result, settings) {
  const request =
    result.request ??
    ({
      t: '1804',
      '24': '801',
      _meta: { phase: 'connect', host: settings.hostIp, port: settings.hostPort },
    })
  const response =
    result.response ??
    ({
      _dump: true,
      _error: result.error,
      _note: result.request ? 'No response parsed' : 'Failed before ISO request was sent',
    })
  return buildTransactionRow({
    scenarioName: SESSION_SCENARIO,
    stepId: 'sign_on',
    request,
    response,
    status: result.ok ? 'ok' : 'error',
    explanation: result.ok ? 'Sign-on approved by host' : result.error || 'Sign-on failed',
  })
}

export function transactionRowFromSignOffResult(result) {
  if (result.skipped) {
    return buildTransactionRow({
      scenarioName: SESSION_SCENARIO,
      stepId: 'sign_off',
      request: { _note: 'No active TCP connection' },
      response: { _note: 'Sign-off not sent; socket already closed' },
      status: 'ok',
      explanation: 'Sign-off: session already disconnected (no ISO sent)',
    })
  }
  const request = result.request ?? { t: '1804', '24': '802' }
  const response =
    result.response ??
    ({
      _dump: true,
      _error: result.error,
      _note: result.request ? 'Sign-off failed after request' : 'Sign-off failed before response',
    })
  return buildTransactionRow({
    scenarioName: SESSION_SCENARIO,
    stepId: 'sign_off',
    request,
    response,
    status: result.ok ? 'ok' : 'error',
    explanation: result.ok ? 'Sign-off completed' : result.error || 'Sign-off failed',
  })
}
