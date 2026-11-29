import { sha256 } from '@noble/hashes/sha256'
import { bytesToHex } from '@noble/hashes/utils'
import { CHUNK, safeName, type FileMeta, type Packet } from './protocol'
import { openSink, type FileSink, type SavedFile } from './storage'
import { token } from './signaling'

export type FileStatus = 'queued' | 'pending' | 'sending' | 'receiving' | 'verifying' | 'done' | 'failed'
export type FileActivity = FileMeta & {
  direction: 'sent' | 'received'; status: FileStatus; bytes: number; speed: number;
  error?: string; saved?: SavedFile;
}
type Progress = { time: number; bytes: number; speed: number }
type Outgoing = {
  file: File; activity: FileActivity; progress: Progress; accepted: boolean; ack: number; sent: number;
  done: boolean; ended: boolean; error?: string; changed?: () => void; controller: AbortController;
}
type Incoming = {
  activity: FileActivity; progress: Progress; hash: ReturnType<typeof sha256.create>;
  queued: number; bytes: number; ack: number; sink?: FileSink; opening: boolean; timer?: ReturnType<typeof setTimeout>;
}
type Transport = { send: (data: string | ArrayBuffer) => void; waitForBuffer: (signal: AbortSignal) => Promise<void> }
const ackInterval = 256 * 1024
const windowSize = 2 * 1024 * 1024
const idleTimeout = 90_000

const errorText = (error: unknown) => error instanceof Error ? error.message : '文件传输失败。'
const initialProgress = (): Progress => ({ time: performance.now(), bytes: 0, speed: 0 })

export class FileTransfers {
  private queue: Outgoing[] = []
  private out?: Outgoing
  private in?: Incoming
  private writes = Promise.resolve()
  private closed = false

  constructor(private transport: Transport, private update: (activity: FileActivity) => void) {}

  private send(packet: Packet) { this.transport.send(JSON.stringify(packet)) }
  private trySend(packet: Packet) { try { this.send(packet) } catch { /* Link closed. */ } }

  private report(activity: FileActivity, status: FileStatus, patch?: Partial<FileActivity>) {
    Object.assign(activity, patch, { status })
    this.update({ ...activity })
  }

  private progress(activity: FileActivity, sample: Progress, bytes: number) {
    const time = performance.now()
    const seconds = (time - sample.time) / 1000
    if (seconds < 0.22 && bytes < activity.size) return
    const instant = (bytes - sample.bytes) / Math.max(seconds, 0.001)
    const speed = sample.speed ? sample.speed * 0.55 + instant * 0.45 : instant
    Object.assign(sample, { time, bytes, speed })
    this.report(activity, activity.status, { bytes, speed })
  }

  enqueue(files: File[]) {
    if (this.closed) return
    for (const file of files) {
      const activity: FileActivity = { id: token(), name: safeName(file.name), size: file.size, direction: 'sent', status: 'queued', bytes: 0, speed: 0 }
      this.queue.push({ file, activity, progress: initialProgress(), accepted: false, ack: 0, sent: 0, done: false, ended: false, controller: new AbortController() })
      this.report(activity, 'queued')
    }
    void this.next()
  }

  private wait(out: Outgoing, until: () => boolean) {
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error('等待另一台设备响应超时。')), idleTimeout)
      function finish(error?: Error) {
        clearTimeout(timer)
        out.changed = undefined
        if (error) reject(error)
        else resolve()
      }
      out.changed = () => {
        if (out.error) finish(new Error(out.error))
        else if (until()) finish()
      }
      out.changed()
    })
  }

  private async next() {
    if (this.closed || this.out) return
    const out = this.queue.shift()
    if (!out) return
    this.out = out
    const { activity, file, controller } = out
    const { id, name, size } = activity
    try {
      this.report(activity, 'pending')
      this.send({ type: 'file-offer', id, name, size })
      await this.wait(out, () => out.accepted)
      this.report(activity, 'sending')
      out.progress = initialProgress()
      const hash = sha256.create()
      while (out.sent < size) {
        if (out.sent - out.ack >= windowSize) await this.wait(out, () => out.sent - out.ack < windowSize)
        await this.transport.waitForBuffer(controller.signal)
        const data = await file.slice(out.sent, out.sent + CHUNK).arrayBuffer()
        controller.signal.throwIfAborted()
        hash.update(new Uint8Array(data))
        this.transport.send(data)
        out.sent += data.byteLength
      }
      controller.signal.throwIfAborted()
      out.ended = true
      this.send({ type: 'file-end', id, hash: bytesToHex(hash.digest()) })
      await this.wait(out, () => out.done)
      this.report(activity, 'done', { bytes: size, speed: 0 })
    } catch (error) {
      this.trySend({ type: 'file-abort', id })
      this.report(activity, 'failed', { error: out.error ?? errorText(error), speed: 0 })
    } finally {
      this.out = undefined
      void this.next()
    }
  }

  handle(packet: Exclude<Packet, { type: 'text' }>) {
    if (this.closed) return
    const { id } = packet
    const out = this.out
    if (packet.type === 'file-offer') {
      if (this.in) { this.trySend({ type: 'file-refuse', id, reason: '上一份文件仍在接收。' }); return }
      const activity: FileActivity = { id, name: packet.name, size: packet.size, direction: 'received', status: 'pending', bytes: 0, speed: 0 }
      const incoming: Incoming = { activity, progress: initialProgress(), hash: sha256.create(), queued: 0, bytes: 0, ack: 0, opening: false }
      this.in = incoming
      this.arm(incoming)
      this.report(activity, 'pending')
    } else if (this.in?.activity.id === id && packet.type === 'file-end') {
      const incoming = this.in
      this.writes = this.writes.then(() => this.finish(incoming, packet.hash))
    } else if (this.in?.activity.id === id && packet.type === 'file-abort') {
      this.failIncoming(this.in, '对方停止了这次文件传输。', false)
    } else if (out?.activity.id === id) {
      if (packet.type === 'file-accept') out.accepted = true
      if (packet.type === 'file-ack' && out.accepted && packet.bytes > out.ack && packet.bytes <= out.sent) {
        out.ack = packet.bytes
        this.progress(out.activity, out.progress, out.ack)
        if (out.ack === out.activity.size) this.report(out.activity, 'verifying')
      }
      if (packet.type === 'file-done' && out.ended && out.ack === out.activity.size) out.done = true
      if (packet.type === 'file-refuse') this.stopOutgoing(out, packet.reason || '对方拒绝接收此文件。')
      out.changed?.()
    }
  }

  async accept(id: string, saveToDisk: boolean) {
    const incoming = this.in
    if (!incoming || incoming.activity.id !== id || incoming.sink || incoming.opening) return
    incoming.opening = true
    try {
      const sink = await openSink(id, incoming.activity.name, incoming.activity.size, saveToDisk)
      if (this.in !== incoming) { await sink.abort().catch(() => {}); return }
      incoming.sink = sink
      incoming.progress = initialProgress()
      this.report(incoming.activity, 'receiving')
      this.arm(incoming)
      this.send({ type: 'file-accept', id })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError' && this.in === incoming) return
      this.failIncoming(incoming, errorText(error), true)
    } finally {
      incoming.opening = false
    }
  }

  decline(id: string) {
    if (this.in?.activity.id === id && !this.in.sink) this.failIncoming(this.in, '已拒绝接收此文件。', true)
  }

  receive(data: ArrayBuffer) {
    const incoming = this.in
    if (!incoming?.sink || !(data instanceof ArrayBuffer)) return
    if (!data.byteLength || data.byteLength > CHUNK || incoming.bytes + incoming.queued + data.byteLength > incoming.activity.size ||
        incoming.queued + data.byteLength > windowSize + CHUNK) {
      this.failIncoming(incoming, '接收的文件分片无效。', true)
      return
    }
    incoming.queued += data.byteLength
    this.writes = this.writes.then(async () => {
      if (this.in !== incoming || !incoming.sink) return
      try {
        await incoming.sink.write(data)
        if (this.in !== incoming) return
        incoming.queued -= data.byteLength
        incoming.bytes += data.byteLength
        incoming.hash.update(new Uint8Array(data))
        if (incoming.bytes - incoming.ack >= ackInterval || incoming.bytes === incoming.activity.size) {
          incoming.ack = incoming.bytes
          this.send({ type: 'file-ack', id: incoming.activity.id, bytes: incoming.bytes })
        }
        this.progress(incoming.activity, incoming.progress, incoming.bytes)
        this.arm(incoming)
      } catch (error) { this.failIncoming(incoming, errorText(error), true) }
    })
  }

  private async finish(incoming: Incoming, expected: string) {
    if (this.in !== incoming || !incoming.sink) return
    const { activity, bytes, sink } = incoming
    try {
      if (bytes !== activity.size || bytesToHex(incoming.hash.digest()) !== expected) throw new Error('完整性校验失败，请重新发送文件。')
      this.report(activity, 'verifying', { bytes })
      this.arm(incoming)
      const saved = await sink.finish()
      if (this.in !== incoming) return
      clearTimeout(incoming.timer)
      this.in = undefined
      this.report(activity, 'done', { bytes, speed: 0, saved })
      this.trySend({ type: 'file-done', id: activity.id })
    } catch (error) { this.failIncoming(incoming, errorText(error), true) }
  }

  private arm(incoming: Incoming) {
    clearTimeout(incoming.timer)
    incoming.timer = setTimeout(() => this.failIncoming(incoming, '文件传输等待超时。', true), idleTimeout)
  }

  private failIncoming(incoming: Incoming, reason: string, notify: boolean) {
    if (this.in !== incoming) return
    clearTimeout(incoming.timer)
    this.in = undefined
    void incoming.sink?.abort().catch(() => {})
    this.report(incoming.activity, 'failed', { error: reason, speed: 0 })
    if (notify) this.trySend({ type: 'file-refuse', id: incoming.activity.id, reason: reason.slice(0, 200) })
  }

  private stopOutgoing(out: Outgoing, reason: string) {
    out.error = reason
    out.controller.abort(new Error(reason))
    out.changed?.()
  }

  close(reason: string) {
    this.closed = true
    if (this.in) this.failIncoming(this.in, reason, false)
    if (this.out) this.stopOutgoing(this.out, reason)
    for (const { activity } of this.queue) this.report(activity, 'failed', { error: reason })
    this.queue = []
  }
}
