/**
 * Minimal ISO 8583 pack/unpack for SmartVista-style H2H testing.
 * Wire format: MTI (4 ASCII) + 8-byte binary primary bitmap + field payloads.
 * Field bodies use ASCII digits/text with LLVAR/LLLVAR length prefixes as ASCII digits.
 * MVP: no MAC; Field 55 passed through as binary in LLLVAR when present.
 */

function setBitmapBit(buf, fieldNum) {
  if (fieldNum < 1 || fieldNum > 64) return
  const bitPos = fieldNum - 1
  const byteIndex = Math.floor(bitPos / 8)
  const bitInByte = 7 - (bitPos % 8)
  buf[byteIndex] |= 1 << bitInByte
}

function getBitmapBits(buf) {
  const fields = []
  for (let f = 1; f <= 64; f += 1) {
    const bitPos = f - 1
    const byteIndex = Math.floor(bitPos / 8)
    const bitInByte = 7 - (bitPos % 8)
    if (buf[byteIndex] & (1 << bitInByte)) fields.push(f)
  }
  return fields
}

const spec = {
  2: { kind: 'llvar', max: 19 },
  3: { kind: 'fix', len: 6 },
  4: { kind: 'fix', len: 12 },
  7: { kind: 'fix', len: 10 },
  11: { kind: 'fix', len: 6 },
  12: { kind: 'fix', len: 12 },
  14: { kind: 'fix', len: 4 },
  15: { kind: 'fix', len: 6 },
  18: { kind: 'fix', len: 4 },
  22: { kind: 'fix', len: 12 },
  24: { kind: 'fix', len: 3 },
  32: { kind: 'llvar', max: 11 },
  35: { kind: 'llvar', max: 37 },
  37: { kind: 'fix', len: 12 },
  38: { kind: 'fix', len: 6 },
  39: { kind: 'fix', len: 3 },
  41: { kind: 'fix', len: 8 },
  42: { kind: 'fix', len: 15 },
  43: { kind: 'fix', len: 40 },
  48: { kind: 'lllvar', max: 999 },
  49: { kind: 'fix', len: 3 },
  55: { kind: 'lllvar_bin', max: 999 },
}

function encodeField(num, value) {
  const s = spec[num]
  if (!s) {
    const str = String(value ?? '')
    const head = String(str.length).padStart(3, '0')
    return Buffer.concat([Buffer.from(head, 'ascii'), Buffer.from(str, 'ascii')])
  }
  if (s.kind === 'fix') {
    const str = String(value ?? '').padStart(s.len, '0').slice(-s.len)
    return Buffer.from(str.padStart(s.len, '0').slice(0, s.len), 'ascii')
  }
  if (s.kind === 'llvar') {
    const str = String(value ?? '')
    const head = String(str.length).padStart(2, '0')
    if (str.length > s.max) throw new Error(`Field ${num} exceeds max ${s.max}`)
    return Buffer.concat([Buffer.from(head, 'ascii'), Buffer.from(str, 'ascii')])
  }
  if (s.kind === 'lllvar') {
    const str = String(value ?? '')
    const head = String(str.length).padStart(3, '0')
    if (str.length > s.max) throw new Error(`Field ${num} exceeds max ${s.max}`)
    return Buffer.concat([Buffer.from(head, 'ascii'), Buffer.from(str, 'ascii')])
  }
  if (s.kind === 'lllvar_bin') {
    const buf = Buffer.isBuffer(value) ? value : Buffer.from(String(value ?? ''), 'hex')
    const head = String(buf.length).padStart(3, '0')
    if (buf.length > s.max) throw new Error(`Field ${num} exceeds max ${s.max}`)
    return Buffer.concat([Buffer.from(head, 'ascii'), buf])
  }
  throw new Error(`Unknown field spec ${num}`)
}

function decodeField(num, data, offset) {
  const s = spec[num]
  if (!s) {
    const len = parseInt(data.subarray(offset, offset + 3).toString('ascii'), 10)
    const start = offset + 3
    return { value: data.subarray(start, start + len).toString('ascii'), next: start + len }
  }
  if (s.kind === 'fix') {
    return {
      value: data.subarray(offset, offset + s.len).toString('ascii'),
      next: offset + s.len,
    }
  }
  if (s.kind === 'llvar') {
    const len = parseInt(data.subarray(offset, offset + 2).toString('ascii'), 10)
    const start = offset + 2
    return { value: data.subarray(start, start + len).toString('ascii'), next: start + len }
  }
  if (s.kind === 'lllvar') {
    const len = parseInt(data.subarray(offset, offset + 3).toString('ascii'), 10)
    const start = offset + 3
    return { value: data.subarray(start, start + len).toString('ascii'), next: start + len }
  }
  if (s.kind === 'lllvar_bin') {
    const len = parseInt(data.subarray(offset, offset + 3).toString('ascii'), 10)
    const start = offset + 3
    return { value: data.subarray(start, start + len).toString('hex'), next: start + len }
  }
  throw new Error(`Unknown field spec ${num}`)
}

/**
 * @param {Record<string, string>} fields — includes `t` as MTI
 * @returns {Buffer} full frame: 2-byte BE length + body
 */
export function packIsoFrame(fields) {
  const mti = String(fields.t ?? '0800').padStart(4, '0').slice(0, 4)
  const nums = Object.keys(fields)
    .filter((k) => /^\d+$/.test(k))
    .map(Number)
    .filter((n) => n >= 2 && n <= 64)
    .sort((a, b) => a - b)

  const bm = Buffer.alloc(8, 0)
  for (const n of nums) setBitmapBit(bm, n)

  const chunks = [Buffer.from(mti, 'ascii'), bm]
  for (const n of nums) {
    chunks.push(encodeField(n, fields[String(n)]))
  }
  const body = Buffer.concat(chunks)
  const len = Buffer.alloc(2)
  len.writeUInt16BE(body.length, 0)
  return Buffer.concat([len, body])
}

export function unpackIsoBody(bodyBuf) {
  if (bodyBuf.length < 4 + 8) throw new Error('ISO body too short')
  const mti = bodyBuf.subarray(0, 4).toString('ascii')
  const bm = bodyBuf.subarray(4, 12)
  const fields = { t: mti }
  let offset = 12
  const present = getBitmapBits(bm).filter((f) => f >= 2)
  for (const f of present) {
    const { value, next } = decodeField(f, bodyBuf, offset)
    fields[String(f)] = value
    offset = next
  }
  return fields
}

export function unpackIsoFrame(frameBuf) {
  if (frameBuf.length < 2) throw new Error('Frame too short')
  const len = frameBuf.readUInt16BE(0)
  const body = frameBuf.subarray(2, 2 + len)
  if (body.length !== len) throw new Error('Length mismatch')
  return unpackIsoBody(body)
}
