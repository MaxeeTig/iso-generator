/** First 4 + last 6 visible; middle masked with asterisks. */
export function maskPan(pan) {
  const d = String(pan ?? '').replace(/\D/g, '')
  if (d.length <= 10) return d.length ? `${d.slice(0, 2)}****` : ''
  const midLen = Math.max(0, d.length - 10)
  return `${d.slice(0, 4)}${'*'.repeat(midLen)}${d.slice(-6)}`
}

/** Redact field "2" (PAN) in a shallow ISO field map for API responses. */
export function redactIsoFields(fields) {
  if (!fields || typeof fields !== 'object') return fields
  const out = { ...fields }
  if (out['2'] != null) out['2'] = maskPan(out['2'])
  return out
}
