#!/usr/bin/env node
/**
 * SmartVista-style H2H test host: TCP server, 2-byte BE length + ISO 8583 body.
 */
import net from 'net'
import { packIsoFrame, unpackIsoFrame } from 'iso8583-sv'
import { buildResponse } from './lib/buildResponse.js'
import { loadFixtureRules } from './lib/loadFixtures.js'

const PORT = Number(process.env.SV_EMULATOR_PORT || process.env.PORT || 19100)
const HOST = process.env.SV_EMULATOR_HOST || '0.0.0.0'
const REQUIRE_SIGN_ON = process.env.SV_REQUIRE_SIGNON !== '0' && process.env.SV_REQUIRE_SIGNON !== 'false'

const fixtureRules = loadFixtureRules(process.env.SV_FIXTURES_PATH)

function log(...args) {
  console.error(new Date().toISOString(), ...args)
}

class SocketSession {
  constructor(socket) {
    this.socket = socket
    this.rx = Buffer.alloc(0)
    this.signedOn = false
    this.remote = `${socket.remoteAddress}:${socket.remotePort}`
  }

  append(chunk) {
    this.rx = Buffer.concat([this.rx, chunk])
  }

  /**
   * @returns {Buffer | null}
   */
  tryTakeFrame() {
    if (this.rx.length < 2) return null
    const len = this.rx.readUInt16BE(0)
    if (len <= 0 || len > 65520) {
      throw new Error(`Invalid frame length ${len}`)
    }
    if (this.rx.length < 2 + len) return null
    const frame = Buffer.alloc(2 + len)
    this.rx.copy(frame, 0, 0, 2 + len)
    this.rx = this.rx.subarray(2 + len)
    return frame
  }

  handleFrame(frameBuf) {
    const request = unpackIsoFrame(frameBuf)
    const { response, nextSignedOn } = buildResponse({
      request,
      signedOn: this.signedOn,
      requireSignOn: REQUIRE_SIGN_ON,
      fixtureRules,
    })
    this.signedOn = nextSignedOn
    const out = packIsoFrame(response)
    log(`${this.remote} req MTI=${request.t} -> resp MTI=${response.t} 39=${response['39'] ?? '-'} signedOn=${this.signedOn}`)
    return out
  }
}

const server = net.createServer((socket) => {
  const session = new SocketSession(socket)
  log('connect', session.remote)

  socket.on('data', (chunk) => {
    try {
      session.append(chunk)
      for (;;) {
        const frame = session.tryTakeFrame()
        if (!frame) break
        const out = session.handleFrame(frame)
        socket.write(out)
      }
    } catch (e) {
      log('error', session.remote, e.message)
      socket.destroy()
    }
  })

  socket.on('error', (err) => {
    log('socket error', session.remote, err.message)
  })

  socket.on('close', () => {
    log('disconnect', session.remote)
  })
})

server.listen(PORT, HOST, () => {
  log(`sv-test-host listening on ${HOST}:${PORT} requireSignOn=${REQUIRE_SIGN_ON}`)
})
