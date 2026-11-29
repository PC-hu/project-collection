import { spawn } from 'node:child_process'
import type { SpawnOptionsWithoutStdio } from 'node:child_process'
import { existsSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { createInterface } from 'node:readline'

interface Frame {
  id?: number | string
  method?: string
  params?: unknown
  result?: unknown
  error?: { message: string; code?: number }
}

function launch() {
  const explicit = process.env.RELAY_CODEX_BIN
  const options: SpawnOptionsWithoutStdio = { windowsHide: true, stdio: 'pipe' }
  if (explicit || process.platform !== 'win32') return spawn(explicit || 'codex', ['app-server'], options)

  const platformPackage = `codex-win32-${process.arch}`
  const target = process.arch === 'arm64' ? 'aarch64' : 'x86_64'
  for (const dir of (process.env.Path ?? process.env.PATH ?? '').split(delimiter)) {
    if (!dir) continue
    const npmNative = join(dir, 'node_modules', '@openai', 'codex', 'node_modules', '@openai',
      platformPackage, 'vendor', `${target}-pc-windows-msvc`, 'bin', 'codex.exe')
    const standalone = join(dir, 'codex.exe')
    for (const executable of [standalone, npmNative]) {
      if (existsSync(executable)) return spawn(executable, ['app-server'], options)
    }
  }
  return spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/c', 'codex app-server'], options)
}

export class Rpc {
  private readonly child = launch()
  private readonly pending = new Map<number, { resolve: (result: unknown) => void; reject: (error: Error) => void }>()
  private readonly listeners = new Set<(method: string, params: unknown) => void>()
  private readonly closeListeners = new Set<(error: Error) => void>()
  private sequence = 0
  private failure?: Error
  private disposed = false
  private stderr = ''

  constructor() {
    const lines = createInterface({ input: this.child.stdout })
    lines.on('line', line => this.read(line))
    this.child.stderr.setEncoding('utf8')
    this.child.stderr.on('data', (chunk: string) => { this.stderr = (this.stderr + chunk).slice(-1600) })
    this.child.on('error', error => this.fail(error))
    this.child.stdin.on('error', error => this.fail(error))
    this.child.on('close', code => this.fail(new Error(
      `Codex App Server 已退出（${code ?? '信号'}）${this.stderr.trim() ? `，${this.stderr.trim()}` : ''}`,
    )))
  }

  async request<T>(method: string, params?: object, timeoutMs = 12_000): Promise<T> {
    if (this.failure) throw this.failure
    const id = ++this.sequence
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`Codex 请求超时（${method}）`))
      }, timeoutMs)
      this.pending.set(id, {
        resolve: result => { clearTimeout(timer); resolve(result as T) },
        reject: error => { clearTimeout(timer); reject(error) },
      })
      this.write({ id, method, params })
    })
  }

  notify(method: string) {
    this.write({ method })
  }

  get available() { return !this.failure }

  subscribe(listener: (method: string, params: unknown) => void, closed: (error: Error) => void) {
    this.listeners.add(listener)
    this.closeListeners.add(closed)
    return () => {
      this.listeners.delete(listener)
      this.closeListeners.delete(closed)
    }
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.fail(new Error('Codex App Server 已关闭'))
    this.child.stdin.end()
    const timer = setTimeout(() => this.child.kill(), 1500)
    timer.unref()
    this.child.once('close', () => clearTimeout(timer))
  }

  private write(frame: Frame) {
    if (!this.failure) this.child.stdin.write(JSON.stringify(frame) + '\n')
  }

  private read(line: string) {
    let frame: Frame
    try { frame = JSON.parse(line) } catch { return }
    if (!frame || typeof frame !== 'object') return
    if (frame.method && frame.id !== undefined) {
      const result = frame.method.endsWith('/requestApproval') &&
        ['item/commandExecution/requestApproval', 'item/fileChange/requestApproval'].includes(frame.method)
        ? { decision: 'decline' }
        : undefined
      this.write(result ? { id: frame.id, result } : {
        id: frame.id, error: { message: 'Relay supports debate text only', code: -32601 },
      })
    } else if (frame.method) {
      for (const listener of this.listeners) listener(frame.method, frame.params)
    } else if (typeof frame.id === 'number') {
      const request = this.pending.get(frame.id)
      this.pending.delete(frame.id)
      if (frame.error) request?.reject(new Error(frame.error.message))
      else request?.resolve(frame.result)
    }
  }

  private fail(error: Error) {
    if (this.failure) return
    this.failure = error
    for (const request of this.pending.values()) request.reject(error)
    this.pending.clear()
    for (const closed of this.closeListeners) closed(error)
  }
}
