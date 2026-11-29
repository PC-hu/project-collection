import { deflateSync, Inflate, strToU8 } from 'fflate'
import { MAX_SDP, token, tokenPattern } from './signaling'

export type OfflineSignal = { id: string; type: 'offer' | 'answer'; sdp: string }
const prefix = 'DC1:'
const framePrefix = 'DC1Q:'
const frameSize = 420

export function encodeSignal(signal: OfflineSignal) {
  const bytes = deflateSync(strToU8(JSON.stringify(signal)))
  return prefix + btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

export function decodeSignal(value: string): OfflineSignal {
  const input = value.trim()
  try {
    if (!input.startsWith(prefix) || input.length > 34_000 || !/^[\w-]+$/.test(input.slice(prefix.length))) throw new Error()
    const compressed = Uint8Array.from(atob(input.slice(prefix.length).replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0))
    let data = ''
    const decoder = new TextDecoder()
    const inflate = new Inflate((bytes, final) => {
      data += decoder.decode(bytes, { stream: !final })
      if (data.length > MAX_SDP + 4000) throw new Error()
    })
    for (let i = 0; i < compressed.length; i += 64) inflate.push(compressed.subarray(i, i + 64), i + 64 >= compressed.length)
    const result = JSON.parse(data) as OfflineSignal
    if (typeof result.id !== 'string' || !tokenPattern.test(result.id) || !['offer', 'answer'].includes(result.type) || typeof result.sdp !== 'string' ||
        result.sdp.length > MAX_SDP || !result.sdp.startsWith('v=0') || !/(?:^|\n)m=application /.test(result.sdp)) throw new Error()
    return result
  } catch {
    throw new Error('离线信令无效，请完整复制或扫描另一台设备的二维码。')
  }
}

export function qrFrames(value: string) {
  if (value.length <= frameSize) return [value]
  const count = Math.ceil(value.length / frameSize)
  const id = token().slice(0, 8)
  return Array.from({ length: count }, (_, i) => `${framePrefix}${id}:${i + 1}:${count}:${value.slice(i * frameSize, (i + 1) * frameSize)}`)
}

export class FrameCollector {
  private frames = new Map<number, string>()
  private group = ''

  add(value: string): { value?: string; received?: number; total?: number } {
    if (!value.startsWith(framePrefix)) return { value }
    const match = /^DC1Q:([a-f0-9]{8}):(\d{1,2}):(\d{1,2}):([\w:-]{1,420})$/.exec(value)
    if (!match) throw new Error('无法识别此配对二维码。')
    const [, id, part, count, body] = match
    const index = Number(part)
    const total = Number(count)
    if (index < 1 || index > total || total < 2 || total > 81) throw new Error('二维码分片无效。')
    const group = `${id}:${count}`
    if (this.group !== group) this.frames.clear()
    this.group = group
    this.frames.set(index, body)
    if (this.frames.size < total) return { received: this.frames.size, total }
    return { value: Array.from({ length: total }, (_, i) => this.frames.get(i + 1)).join('') }
  }
}
