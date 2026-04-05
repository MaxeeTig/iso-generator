import net from 'net'
import { packIsoFrame, unpackIsoFrame } from './iso8583.js'
import { field7Transmission, nowStamp } from '../lib/buildScenarioRequest.js'
import { config } from '../config.js'

let chain = Promise.resolve()

function runQueued(fn) {
  const run = chain.then(() => fn())
  chain = run.catch(() => {})
  return run
}

function withTimeout(promise, ms, label) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
    promise.then(
      (v) => {
        clearTimeout(t)
        resolve(v)
      },
      (e) => {
        clearTimeout(t)
        reject(e)
      },
    )
  })
}

export class TcpHostSession {
  constructor() {
    this.socket = null
    this.signedOn = false
    this.keepaliveTimer = null
    this.lastError = null
    this.host = null
    this.port = null
    this._rx = Buffer.alloc(0)
  }

  getStatus() {
    return {
      connected: Boolean(this.socket && !this.socket.destroyed),
      signedOn: this.signedOn,
      lastError: this.lastError,
      host: this.host,
      port: this.port,
    }
  }

  _clearKeepalive() {
    if (this.keepaliveTimer) {
      clearInterval(this.keepaliveTimer)
      this.keepaliveTimer = null
    }
  }

  _forceOffline(reason) {
    this._clearKeepalive()
    this.signedOn = false
    this.lastError = reason || null
    this._rx = Buffer.alloc(0)
    if (this.socket && !this.socket.destroyed) {
      try {
        this.socket.destroy()
      } catch {
        /* ignore */
      }
    }
    this.socket = null
  }

  async connect(host, port) {
    this._forceOffline(null)
    this.host = host
    this.port = port
    const socket = new net.Socket()
    this.socket = socket
    this._rx = Buffer.alloc(0)
    await new Promise((resolve, reject) => {
      socket.once('error', reject)
      socket.connect(Number(port), host, () => {
        socket.off('error', reject)
        resolve()
      })
    })
    socket.on('data', (chunk) => {
      this._rx = Buffer.concat([this._rx, chunk])
    })
    socket.on('error', (err) => {
      this.lastError = err.message
      this._forceOffline(err.message)
    })
    socket.on('close', () => {
      if (this.socket === socket) this._forceOffline('connection closed')
    })
  }

  async _writeAll(buf) {
    const sock = this.socket
    if (!sock || sock.destroyed) throw new Error('Not connected')
    await new Promise((resolve, reject) => {
      sock.write(buf, (err) => (err ? reject(err) : resolve()))
    })
  }

  _waitData() {
    return new Promise((resolve, reject) => {
      const sock = this.socket
      if (!sock || sock.destroyed) {
        reject(new Error('Not connected'))
        return
      }
      const ok = () => {
        cleanup()
        resolve()
      }
      const bad = (e) => {
        cleanup()
        reject(e || new Error('socket closed'))
      }
      function cleanup() {
        sock.off('data', ok)
        sock.off('error', bad)
        sock.off('close', bad)
      }
      sock.once('data', ok)
      sock.once('error', bad)
      sock.once('close', bad)
    })
  }

  async _readFrame() {
    const deadline = Date.now() + config.ioTimeoutMs
    for (;;) {
      if (this._rx.length >= 2) {
        const len = this._rx.readUInt16BE(0)
        if (len <= 0 || len > 65520) throw new Error(`Invalid frame length ${len}`)
        if (this._rx.length >= 2 + len) {
          const frame = Buffer.alloc(2 + len)
          this._rx.copy(frame, 0, 0, 2 + len)
          this._rx = this._rx.subarray(2 + len)
          return frame
        }
      }
      if (Date.now() > deadline) throw new Error('socket read timeout')
      await withTimeout(this._waitData(), Math.max(100, deadline - Date.now()), 'read')
    }
  }

  async sendIso(fields) {
    return runQueued(async () => {
      const frame = packIsoFrame(fields)
      await withTimeout(this._writeAll(frame), config.ioTimeoutMs, 'write')
      const respFrame = await withTimeout(this._readFrame(), config.ioTimeoutMs, 'read')
      return unpackIsoFrame(respFrame)
    })
  }

  /**
   * @returns {{ ok: boolean, request: object | null, response: object | null, error: string | null }}
   */
  async signOn(settings) {
    let request = null
    let response = null
    try {
      await this.connect(settings.hostIp, settings.hostPort)
      const stan = String(Math.floor(Math.random() * 999999)).padStart(6, '0')
      const { field12 } = nowStamp()
      request = {
        t: '1804',
        '7': field7Transmission(),
        '11': stan,
        '12': field12,
        '24': '801',
      }
      response = await this.sendIso(request)
      const rc = (response['39'] ?? '000').trim()
      if (rc && rc !== '000' && rc !== '00') {
        this._forceOffline(`Sign-on declined: ${rc}`)
        return { ok: false, request, response, error: `Sign-on declined: response code ${rc}` }
      }
      this.signedOn = true
      this.lastError = null
      this._startKeepalive()
      return { ok: true, request, response, error: null }
    } catch (e) {
      this._forceOffline(this.lastError || e.message)
      return { ok: false, request, response, error: e.message }
    }
  }

  /**
   * @returns {{ ok: boolean, request: object | null, response: object | null, error: string | null, skipped?: boolean }}
   */
  async signOff() {
    this._clearKeepalive()
    if (!this.socket || this.socket.destroyed) {
      this.signedOn = false
      return { ok: true, request: null, response: null, error: null, skipped: true }
    }
    let request = null
    let response = null
    try {
      const stan = String(Math.floor(Math.random() * 999999)).padStart(6, '0')
      const { field12 } = nowStamp()
      request = {
        t: '1804',
        '7': field7Transmission(),
        '11': stan,
        '12': field12,
        '24': '802',
      }
      response = await this.sendIso(request)
      this.signedOn = false
      return { ok: true, request, response, error: null }
    } catch (e) {
      this.lastError = e.message
      this.signedOn = false
      return { ok: false, request, response, error: e.message }
    } finally {
      if (this.socket && !this.socket.destroyed) this.socket.destroy()
      this.socket = null
      this._rx = Buffer.alloc(0)
    }
  }

  _startKeepalive() {
    this._clearKeepalive()
    this.keepaliveTimer = setInterval(() => {
      runQueued(async () => {
        if (!this.signedOn || !this.socket || this.socket.destroyed) return
        try {
          const stan = String(Math.floor(Math.random() * 999999)).padStart(6, '0')
          const { field12 } = nowStamp()
          const req = {
            t: '1804',
            '7': field7Transmission(),
            '11': stan,
            '12': field12,
            '24': '831',
          }
          await withTimeout(this.sendIso(req), config.ioTimeoutMs, 'keepalive')
        } catch (e) {
          this._forceOffline(`keepalive failed: ${e.message}`)
        }
      }).catch(() => {})
    }, config.keepaliveIntervalMs)
  }
}

export const tcpHostSession = new TcpHostSession()
