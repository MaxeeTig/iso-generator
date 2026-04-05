import { buildScenarioRequest } from '../lib/buildScenarioRequest.js'
import { maskPan } from '../lib/maskPan.js'

export async function executeScenarioMock(scenario, settings) {
  const steps = scenario.steps || []
  const prior = {}
  const entries = []

  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index]
    const request = buildScenarioRequest(step, settings, prior)
    await new Promise((resolve) => setTimeout(resolve, 350))

    const approved = Number(settings.amount) <= 1000
    const responseCode = approved ? '000' : '121'
    const response = {
      t: step.respond?.mti || `${step.expect_mti?.slice(0, 2)}30`,
      '39': responseCode,
      '37': request['37'] || `RRN${Date.now().toString().slice(-9)}`,
      '38': approved ? `A${Math.floor(Math.random() * 999999)}` : '',
      ...(step.respond?.field_overrides || {}),
    }

    const result = {
      id: `${scenario.name}-${step.id}-${Date.now()}-${index}`,
      scenarioName: scenario.name,
      scenarioDescription: scenario.description,
      stepId: step.id,
      request,
      response,
      maskedPan: maskPan(request['2']),
      requestSummary: {
        mti: request.t,
        pan: maskPan(request['2']),
        amount: request['4'],
        merchant: request['42'],
        rrn: request['37'] || '-',
      },
      responseSummary: {
        mti: response.t,
        rc: response['39'],
        auth: response['38'] || '-',
        rrn: response['37'] || '-',
      },
      status: response['39'] === '000' ? 'ok' : 'error',
      explanation:
        response['39'] === '000'
          ? 'Approved by mock SmartVista host'
          : 'Mock decline: amount is above demo approval threshold',
      createdAt: new Date().toISOString(),
    }

    prior[step.id] = result
    entries.push(result)
  }

  return entries
}
