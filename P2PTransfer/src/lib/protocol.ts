import { tokenPattern } from './signaling'

export const CHUNK = 16 * 1024
export const MAX_TEXT = 6000
export type FileMeta = { id: string; name: string; size: number }
export type Packet =
  | { type: 'text'; id: string; text: string }
  | ({ type: 'file-offer' } & FileMeta)
  | { type: 'file-accept' | 'file-done' | 'file-abort'; id: string }
  | { type: 'file-refuse'; id: string; reason: string }
  | { type: 'file-ack'; id: string; bytes: number }
  | { type: 'file-end'; id: string; hash: string }

export function readPacket(data: string): Packet | undefined {
  if (data.length > 40_000 || !data.startsWith('{')) return
  try {
    const p = JSON.parse(data) as Packet
    if (typeof p.id !== 'string' || !tokenPattern.test(p.id)) return
    switch (p.type) {
      case 'text': if (typeof p.text === 'string' && p.text.length <= MAX_TEXT) return p; break
      case 'file-offer':
        if (typeof p.name === 'string' && p.name.length > 0 && p.name.length <= 255 && Number.isSafeInteger(p.size) && p.size >= 0) {
          return { ...p, name: safeName(p.name) }
        }
        break
      case 'file-ack': if (Number.isSafeInteger(p.bytes) && p.bytes >= 0) return p; break
      case 'file-end': if (typeof p.hash === 'string' && /^[a-f0-9]{64}$/.test(p.hash)) return p; break
      case 'file-refuse': if (typeof p.reason === 'string' && p.reason.length <= 200) return p; break
      case 'file-accept': case 'file-done': case 'file-abort': return p
    }
  } catch { /* Ignore malformed control messages. */ }
}

export function safeName(name: string) {
  return name.replace(/[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '_').trim().replace(/^[. ]+|[. ]+$/g, '').slice(0, 255) || 'download'
}
