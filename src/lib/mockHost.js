const pad = (value, size) => String(value).padStart(size, '0')

const nowStamp = () => {
  const d = new Date()
  const yy = String(d.getFullYear()).slice(-2)
  const MM = pad(d.getMonth() + 1, 2)
  const DD = pad(d.getDate(), 2)
  const hh = pad(d.getHours(), 2)
  const mm = pad(d.getMinutes(), 2)
  const ss = pad(d.getSeconds(), 2)
  return {
    field12: `${yy}${MM}${DD}${hh}${mm}${ss}`,
    field15: `${yy}${MM}${DD}`,
  }
}

const amountToIso = (amount) => pad(Math.round(Number(amount || 0) * 100), 12)

export function buildRequest(step, settings, prior) {
  const base = step.reference_request || {}
  const inherited = base.inherit_request_from && prior?.[base.inherit_request_from]
    ? { ...prior[base.inherit_request_from].request }
    : {}

  const generated = nowStamp()
  const request = {
    ...inherited,
    ...base,
    ...(base.field_overrides || {}),
    '2': settings.pan,
    '4': amountToIso(settings.amount),
    '12': generated.field12,
    '14': settings.expiry,
    '15': generated.field15,
    '42': settings.merchantId,
    '43': `${settings.merchantName.padEnd(24, ' ')}${settings.merchantCity.padEnd(8, ' ')}${settings.merchantCountry}`.slice(0, 40),
    '49': settings.currency,
    t: base.field_overrides?.t || base.t || step.expect_mti,
    stan: pad(Math.floor(Math.random() * 999999), 6),
  }

  delete request.inherit_request_from
  delete request.field_overrides
  delete request.copy_response_fields

  return request
}

export async function executeScenario(scenario, settings) {
  const steps = scenario.steps || []
  const prior = {}
  const entries = []

  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index]
    const request = buildRequest(step, settings, prior)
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
      requestSummary: {
        mti: request.t,
        pan: request['2'],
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
      explanation: response['39'] === '000' ? 'Approved by mock SmartVista host' : 'Mock decline: amount is above demo approval threshold',
      createdAt: new Date().toISOString(),
    }

    prior[step.id] = result
    entries.push(result)
  }

  return entries
}
