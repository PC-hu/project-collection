import { EventEmitter } from 'node:events'
import { randomUUID } from 'node:crypto'
import { defaultDeveloperInstructions, type AgentConfig, type Control, type DebateConfig, type LiveEvent, type Message, type Run, type Snapshot } from '../shared/protocol.js'
import { SpeedSampler } from './metrics.js'
import type { AgentRuntime, RuntimeFactory, Session } from './runtime/runtime.js'
import { errorText } from './runtime/runtime.js'
import type { Store } from './store.js'

export interface Schedule {
  next(snapshot: Readonly<Snapshot>): { agent: AgentConfig; round: number } | undefined
}

export const roundRobin: Schedule = {
  next({ run }) {
    const { config: { agents, rounds }, nextTurn: turn } = run
    const round = Math.floor(turn / agents.length) + 1
    if (rounds === null || round <= rounds) return { agent: agents[turn % agents.length], round }
  },
}

export class RequestError extends Error {
  constructor(readonly statusCode: number, message: string) { super(message) }
}

interface LiveRun {
  snapshot: Snapshot
  runtime: AgentRuntime
  initialized: boolean
  sessions: Map<string, { session: Session; cursor: number }>
  abort?: AbortController
  task?: Promise<void>
}

const terminal = new Set<Run['status']>(['completed', 'ended', 'quota', 'failed'])

function instructions(agent: AgentConfig, config: DebateConfig) {
  return [
    config.developerInstructions ?? defaultDeveloperInstructions,
    `姓名：${agent.name}。角色：${agent.role}。`,
    `辩题：${config.topic}`,
    `规则：${config.rules || '陈述理由，回应其他参与者，指出分歧或可验证的条件。'}`,
    agent.prompt,
  ].filter(Boolean).join('\n')
}

export class Orchestrator {
  private readonly events = new EventEmitter().setMaxListeners(0)
  private live?: LiveRun

  constructor(
    private readonly store: Store, private readonly createRuntime: RuntimeFactory,
    private readonly schedule: Schedule,
  ) {}

  list() { return this.store.list() }

  get(id: string) {
    const snapshot = this.live?.snapshot.run.id === id ? this.live.snapshot : this.store.snapshot(id)
    if (!snapshot) throw new RequestError(404, '找不到该辩论')
    return snapshot
  }

  create(config: DebateConfig) {
    const now = Date.now()
    const run: Run = {
      id: randomUUID(), config, status: 'ready', createdAt: now, updatedAt: now, nextTurn: 0,
    }
    this.store.saveRun(run)
    return { run, messages: [] }
  }

  subscribe(id: string, listener: (event: LiveEvent) => void) {
    listener({ type: 'snapshot', data: this.get(id) })
    if (this.live?.snapshot.run.id === id) {
      const windows = this.live.runtime.quota()
      if (windows) listener({ type: 'quota', windows })
    }
    this.events.on(id, listener)
    return () => this.events.off(id, listener)
  }

  control(id: string, action: Control) {
    const snapshot = this.get(id)
    const { run } = snapshot
    if ((action === 'start' && run.status === 'ready') || (action === 'resume' && run.status === 'paused')) {
      if (this.live && this.live.snapshot.run.id !== id) throw new RequestError(409, '请先结束当前辩论')
      if (this.live && !this.live.runtime.available()) this.release(this.live)
      const live = this.live ?? this.attach(snapshot)
      this.setStatus(run, 'running')
      this.launch(live)
    } else if (action === 'pause' && run.status === 'running') {
      this.setStatus(run, 'pausing', '当前发言完成后暂停。')
    } else if (action === 'interrupt' && (run.status === 'running' || run.status === 'pausing')) {
      this.setStatus(run, 'interrupting')
      if (this.live?.abort) this.live.abort.abort()
      else this.live?.runtime.dispose()
    } else if (action === 'end' && !terminal.has(run.status) && run.status !== 'ending') {
      if (this.live?.snapshot.run.id === id && this.live.task) {
        this.setStatus(run, 'ending')
        if (this.live.abort) this.live.abort.abort()
        else this.live.runtime.dispose()
      } else {
        this.setStatus(run, 'ended')
        if (this.live?.snapshot.run.id === id) this.release(this.live)
      }
    } else {
      throw new RequestError(409, '当前状态无法执行此操作')
    }
    return run
  }

  note(id: string, text: string) {
    const { run, messages } = this.get(id)
    if (terminal.has(run.status) || run.status === 'ending') throw new RequestError(409, '该辩论已结束')
    const message: Message = { id: randomUUID(), text, startedAt: Date.now(), status: 'completed' }
    this.store.saveMessage(id, message)
    messages.push(message)
    this.emit(id, { type: 'message', message })
    return message
  }

  async close() {
    const live = this.live
    if (!live) return
    if (live.task) {
      this.setStatus(live.snapshot.run, 'interrupting')
      live.abort?.abort()
      live.runtime.dispose()
      await live.task
    }
    this.release(live)
  }

  private attach(snapshot: Snapshot): LiveRun {
    const runtime = this.createRuntime(snapshot.run.config.provider, windows => {
      this.emit(snapshot.run.id, { type: 'quota', windows })
    })
    const live = { snapshot, runtime, initialized: false, sessions: new Map() }
    this.live = live
    return live
  }

  private launch(live: LiveRun) {
    live.task = this.drive(live).catch(error => {
      const { run } = live.snapshot
      run.activeAgent = undefined
      this.setStatus(run, 'failed', errorText(error))
    }).finally(() => {
      live.task = undefined
      if (terminal.has(live.snapshot.run.status)) this.release(live)
    })
  }

  private async drive(live: LiveRun) {
    const { run } = live.snapshot
    // Defer dispatch until the task is registered for all control operations.
    await Promise.resolve()
    if (run.status === 'running' && !live.initialized && run.config.provider === 'codex') {
      try {
        const info = await live.runtime.inspect()
        if (info.auth === 'signed-out') throw new Error('请先在终端运行 codex login，再创建辩论。')
        if (info.auth === 'unavailable') throw new Error(info.error || '无法读取本地 Codex 登录状态')
      } catch (error) {
        if (!this.canceling(live)) throw error
      }
      live.initialized = true
    }

    while (run.status === 'running') {
      const next = this.schedule.next(live.snapshot)
      if (!next) {
        this.setStatus(run, 'completed')
        return
      }
      const floor = run.config.quotaFloor
      const quota = floor > 0 && live.runtime.quota()?.find(window =>
        window.bucket === 'codex' && window.remaining <= floor &&
        (window.resetsAt === undefined || window.resetsAt > Date.now()),
      )
      if (quota) {
        this.setStatus(run, 'quota', `Codex 剩余额度 ${quota.remaining}% 已达到 ${floor}% 的停止阈值。`)
        return
      }
      await this.speak(live, next.agent, next.round)
    }

    if (run.status === 'pausing' || run.status === 'interrupting') {
      this.setStatus(run, 'paused', run.status === 'interrupting' ? '当前发言已中断，可继续后续讨论。' : undefined)
    } else if (run.status === 'ending') {
      this.setStatus(run, 'ended')
    }
  }

  private async speak(live: LiveRun, agent: AgentConfig, round: number) {
    const { run, messages } = live.snapshot
    let state = live.sessions.get(agent.id)
    if (!state) {
      const checkpoint = this.store.checkpoint(run.id, agent.id)
      let session: Session
      try {
        session = await live.runtime.open(agent, instructions(agent, run.config), checkpoint?.id)
      } catch (error) {
        if (run.status !== 'ending' && run.status !== 'interrupting') throw error
        return
      }
      state = { session, cursor: checkpoint?.cursor ?? 0 }
      live.sessions.set(agent.id, state)
      this.store.saveCheckpoint(run.id, agent.id, { id: session.id, cursor: state.cursor })
    }
    if (run.status !== 'running') return

    const cursor = messages.length
    const unseen = messages.slice(state.cursor, cursor)
      .filter(message => message.agentId !== agent.id && message.status === 'completed')
      .map(message => ({
        speaker: run.config.agents.find(candidate => candidate.id === message.agentId)?.name ?? '用户',
        round: message.round,
        text: message.text,
      }))
    const input = JSON.stringify({ round, instruction: '请发表本轮观点。', messages: unseen })
    const started = performance.now()
    const message: Message = {
      id: randomUUID(), agentId: agent.id, round, turn: run.nextTurn + 1,
      text: '', status: 'streaming', startedAt: Date.now(), metrics: { chars: 0, speed: [] },
    }
    const controller = new AbortController()
    live.abort = controller
    run.activeAgent = agent.id
    this.store.transaction(() => {
      this.store.saveRun(run)
      this.store.saveMessage(run.id, message)
    })
    messages.push(message)
    this.emit(run.id, { type: 'run', run })
    this.emit(run.id, { type: 'message', message })
    const metrics = message.metrics!
    const sampler = new SpeedSampler()
    const timer = setInterval(() => {
      const point = sampler.sample(message)
      if (point) this.emit(run.id, { type: 'speed', id: message.id, point })
      this.store.saveMessage(run.id, message)
    }, 1000)
    let failure: string | undefined
    try {
      await state.session.send(input, event => {
        if (event.type === 'text') {
          message.text = event.replace ? event.text : message.text + event.text
          metrics.chars = Array.from(message.text).length
          if (metrics.chars && metrics.firstCharMs === undefined) metrics.firstCharMs = Math.round(performance.now() - started)
          this.emit(run.id, {
            type: 'delta', id: message.id, text: event.text, replace: event.replace,
            chars: metrics.chars, firstCharMs: metrics.firstCharMs,
          })
        } else {
          metrics.usage = event.usage
          this.emit(run.id, { type: 'usage', id: message.id, usage: event.usage })
        }
      }, controller.signal)
      message.status = 'completed'
    } catch (error) {
      message.status = controller.signal.aborted ? 'interrupted' : 'failed'
      if (!controller.signal.aborted) failure = errorText(error)
    } finally {
      clearInterval(timer)
      live.abort = undefined
    }
    sampler.sample(message, true)
    metrics.durationMs = Math.round(performance.now() - started)
    run.nextTurn++
    run.activeAgent = undefined
    run.updatedAt = Date.now()
    state.cursor = cursor
    if (failure) {
      run.status = 'failed'
      run.notice = failure
    }
    this.store.transaction(() => {
      this.store.saveMessage(run.id, message)
      this.store.saveCheckpoint(run.id, agent.id, { id: state.session.id, cursor })
      this.store.saveRun(run)
    })
    this.emit(run.id, { type: 'message', message })
    this.emit(run.id, { type: 'run', run })
  }

  private setStatus(run: Run, status: Run['status'], notice?: string) {
    Object.assign(run, { status, notice, updatedAt: Date.now() })
    this.store.saveRun(run)
    this.emit(run.id, { type: 'run', run })
  }

  private canceling(live: LiveRun) {
    return live.snapshot.run.status === 'ending' || live.snapshot.run.status === 'interrupting'
  }

  private emit(id: string, event: LiveEvent) { this.events.emit(id, event) }

  private release(live: LiveRun) {
    if (this.live !== live) return
    this.live = undefined
    live.runtime.dispose()
  }
}
