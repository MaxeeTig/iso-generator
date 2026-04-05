const pad = (value, size) => String(value).padStart(size, '0')

export function nowStamp() {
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

export function field7Transmission() {
  const d = new Date()
  const yy = String(d.getUTCFullYear()).slice(-2)
  const MM = pad(d.getUTCMonth() + 1, 2)
  const DD = pad(d.getUTCDate(), 2)
  const hh = pad(d.getUTCHours(), 2)
  const mm = pad(d.getUTCMinutes(), 2)
  const ss = pad(d.getUTCSeconds(), 2)
  return `${yy}${MM}${DD}${hh}${mm}${ss}`
}

const amountToIso = (amount) => pad(Math.round(Number(amount || 0) * 100), 12)

/**
 * Build logical ISO field map for one scenario step (same rules as frontend mockHost).
 */
export function buildScenarioRequest(step, settings, prior) {
  const base = step.reference_request || {}
  const inherited = base.inherit_request_from && prior?.[base.inherit_request_from]
    ? { ...prior[base.inherit_request_from].request }
    : {}

  const generated = nowStamp()
  const stan = pad(Math.floor(Math.random() * 999999), 6)

  const request = {
    ...inherited,
    ...base,
    ...(base.field_overrides || {}),
    '2': settings.pan,
    '4': amountToIso(settings.amount),
    '7': field7Transmission(),
    '11': stan,
    '12': generated.field12,
    '14': settings.expiry,
    '15': generated.field15,
    '42': settings.merchantId,
    '43': `${settings.merchantName.padEnd(24, ' ')}${settings.merchantCity.padEnd(8, ' ')}${settings.merchantCountry}`.slice(0, 40),
    '49': settings.currency,
    t: base.field_overrides?.t || base.t || step.expect_mti,
  }

  if (base.copy_response_fields && prior?.[base.inherit_request_from]?.response) {
    const prevResp = prior[base.inherit_request_from].response
    for (const [to, from] of Object.entries(base.copy_response_fields)) {
      if (prevResp[from] != null) request[to] = prevResp[from]
    }
  }

  delete request.inherit_request_from
  delete request.field_overrides
  delete request.copy_response_fields

  return request
}
