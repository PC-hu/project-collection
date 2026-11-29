export const ROOM_TTL = 600
export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const roomPattern = new RegExp(`^[${ROOM_ALPHABET}]{10}$`)
export const tokenPattern = /^[a-f0-9]{32}$/
export const MAX_SDP = 24_000

export const normalizeRoom = (value: string) => value.toUpperCase().replace(/[\s-]/g, '')
export const isRoom = (value: string) => roomPattern.test(value)
export const formatRoom = (value: string) => `${value.slice(0, 5)}-${value.slice(5)}`
export const token = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
export const roomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), byte => ROOM_ALPHABET[byte & 31]).join('')

export type Offer = { generation: string; sdp: string }
export type Host = { room: string; key: string }
export type Action =
  | ({ action: 'create' } & Host & Offer)
  | { action: 'offer'; room: string }
  | ({ action: 'answer' } & Host & Offer)
  | { action: 'poll'; room: string; key: string; generation: string }

export interface Signaling {
  create(host: Host, offer: Offer, signal: AbortSignal): Promise<void>
  readOffer(room: string, signal: AbortSignal): Promise<Offer>
  answer(guest: Host, answer: Offer, signal: AbortSignal): Promise<void>
  waitForAnswer(host: Host, generation: string, signal: AbortSignal): Promise<string>
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted()
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort)
      resolve()
    }, ms)
    function abort() {
      clearTimeout(timer)
      reject(signal?.reason)
    }
    signal?.addEventListener('abort', abort, { once: true })
  })
}

export class SignalingError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

export class HttpSignaling implements Signaling {
  constructor(private readonly endpoint: string) {}

  private async request<T>(body: Action, signal: AbortSignal): Promise<T> {
    let response: Response
    try {
      response = await fetch(this.endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), cache: 'no-store',
        signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
      })
    } catch {
      signal.throwIfAborted()
      throw new SignalingError('无法访问房间服务，请检查网络或使用离线配对。', 503)
    }
    const result = await response.json().catch(() => null)
    if (!response.ok || !result) throw new SignalingError(result?.error ?? '房间服务暂时不可用。', response.status)
    return result as T
  }

  async create(host: Host, offer: Offer, signal: AbortSignal) {
    await this.request({ action: 'create', ...host, ...offer }, signal)
  }

  readOffer(room: string, signal: AbortSignal) {
    return this.request<Offer>({ action: 'offer', room }, signal)
  }

  async answer(guest: Host, answer: Offer, signal: AbortSignal) {
    await this.request({ action: 'answer', ...guest, ...answer }, signal)
  }

  async waitForAnswer(host: Host, generation: string, signal: AbortSignal) {
    let failures = 0
    while (true) {
      try {
        const result = await this.request<{ sdp?: string }>({ action: 'poll', ...host, generation }, signal)
        if (result.sdp) return result.sdp
        failures = 0
      } catch (error) {
        if (!(error instanceof SignalingError) || error.status < 500 || ++failures > 4) throw error
      }
      await sleep(failures ? 3000 : 1500, signal)
    }
  }
}
