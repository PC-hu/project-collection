import { mkdirSync } from 'node:fs'
import type { AgentConfig, QuotaWindow, RuntimeInfo, Usage } from '../../shared/protocol.js'
import { usageKeys } from '../../shared/protocol.js'
import { Rpc } from './rpc.js'
import { errorText } from './runtime.js'
import type { AgentRuntime, RuntimeEvent, Session } from './runtime.js'

type Counter = Partial<Record<'inputTokens' | 'cachedInputTokens' | 'outputTokens' |
  'reasoningOutputTokens' | 'totalTokens', number>>
type Limits = { rateLimits?: Bucket; rateLimitsByLimitId?: Record<string, Bucket> }
type Bucket = {
  limitId?: string | null
  primary?: Window | null
  secondary?: Window | null
}
type Window = { usedPercent: number; windowDurationMins?: number; resetsAt?: number }

interface CodexModel {
  model: string
  displayName: string
  supportedReasoningEfforts?: { reasoningEffort: string }[] | null
  defaultReasoningEffort?: string | null
}

interface Turn {
  id: string
  status: string
  error?: { message?: string }
}

interface TurnNotification {
  threadId?: string
  turnId?: string
  turn?: Turn
  itemId?: string
  delta?: string
  item?: { id: string; type: string; text?: string }
  tokenUsage?: { total?: Counter; last?: Counter }
}

function counters(raw?: Counter): Usage {
  return {
    input: raw?.inputTokens,
    cached: raw?.cachedInputTokens,
    output: raw?.outputTokens,
    reasoning: raw?.reasoningOutputTokens,
    total: raw?.totalTokens,
  }
}

function turnUsage(total: Usage, baseline: Usage, last: Usage, fresh: boolean): Usage {
  const result: Usage = {}
  for (const key of usageKeys) {
    const current = total[key]
    const before = fresh ? 0 : baseline[key]
    if (typeof current === 'number' && typeof before === 'number' && current >= before) {
      result[key] = current - before
    } else if (typeof last[key] === 'number') {
      result[key] = last[key]
    }
  }
  if (result.input !== undefined && result.cached !== undefined) {
    result.uncached = Math.max(0, result.input - result.cached)
  }
  return result
}

function inferBaseline(total: Usage, last: Usage): Usage {
  const baseline: Usage = {}
  for (const key of usageKeys) {
    const current = total[key]
    const delta = last[key]
    if (current !== undefined && delta !== undefined && current >= delta) baseline[key] = current - delta
  }
  return baseline
}

export class CodexRuntime implements AgentRuntime {
  private readonly rpc = new Rpc()
  private readonly ready: Promise<unknown>
  private readonly limits = new Map<string, QuotaWindow[]>()

  constructor(private readonly cwd: string, private readonly publishQuota: (value: QuotaWindow[]) => void) {
    this.ready = this.rpc.request('initialize', {
      clientInfo: { name: 'codex_relay', title: 'Codex Relay', version: '0.1.0' },
    }).then(() => this.rpc.notify('initialized'))
    void this.ready.catch(() => {})
    this.rpc.subscribe((method, params) => {
      if (method === 'account/rateLimits/updated' && params) this.updateLimits(params as Limits)
    }, () => {})
  }

  available() { return this.rpc.available }

  async open(agent: AgentConfig, instructions: string, threadId?: string): Promise<Session> {
    await this.ready
    mkdirSync(this.cwd, { recursive: true })
    const response = await this.rpc.request<{ thread: { id: string } }>(
      threadId ? 'thread/resume' : 'thread/start',
      {
        ...(threadId ? { threadId, excludeTurns: true } : {}),
        ...(agent.model ? { model: agent.model } : {}),
        cwd: this.cwd,
        approvalPolicy: 'never',
        sandbox: 'read-only',
        developerInstructions: instructions,
        config: { mcp_servers: {}, web_search: 'disabled', 'features.shell_tool': false },
      },
      30_000,
    )
    const id = response.thread.id
    let baseline: Usage | undefined
    let fresh = !threadId
    return {
      id,
      send: (input, emit, signal) => this.send(id, agent, input, emit, signal, (total, last) => {
        if (!baseline && !fresh) baseline = inferBaseline(total, last)
        const usage = turnUsage(total, baseline ?? {}, last, fresh)
        if (Object.keys(usage).length) emit({ type: 'usage', usage })
      }, total => {
        baseline = total
        fresh = false
      }),
    }
  }

  async inspect(): Promise<RuntimeInfo> {
    await this.ready
    const [account, models, limits] = await Promise.allSettled([
      this.rpc.request<{ account: { type: string; planType?: string } | null; requiresOpenaiAuth?: boolean }>(
        'account/read', { refreshToken: false },
      ),
      this.rpc.request<{ data: CodexModel[] }>('model/list', { limit: 100 }),
      this.rpc.request<Limits>('account/rateLimits/read'),
    ])
    if (limits.status === 'fulfilled') this.updateLimits(limits.value)
    const user = account.status === 'fulfilled' ? account.value.account : undefined
    return {
      auth: account.status === 'rejected' ? 'unavailable' :
        user?.type === 'chatgpt' ? 'chatgpt' :
          user || account.value.requiresOpenaiAuth === false ? 'other' : 'signed-out',
      plan: user?.planType,
      models: models.status === 'fulfilled' ? models.value.data.map(model => ({
        id: model.model,
        name: model.displayName,
        reasoningEfforts: model.supportedReasoningEfforts?.map(option => option.reasoningEffort),
        defaultReasoningEffort: model.defaultReasoningEffort ?? undefined,
      })) : [],
      quota: this.quota(),
      error: account.status === 'rejected' ? errorText(account.reason) : undefined,
    }
  }

  quota() {
    return this.limits.size ? Array.from(this.limits.values()).flat() : undefined
  }

  dispose() { this.rpc.dispose() }

  private updateLimits(data: Limits) {
    const buckets = {
      ...(data.rateLimits ? { [data.rateLimits.limitId || 'codex']: data.rateLimits } : {}),
      ...data.rateLimitsByLimitId,
    }
    for (const [id, bucket] of Object.entries(buckets)) {
      const windows = [bucket.primary, bucket.secondary].flatMap(window =>
        window && Number.isFinite(window.usedPercent) ? [{
          bucket: id,
          remaining: Math.max(0, Math.min(100, 100 - window.usedPercent)),
          durationMins: window.windowDurationMins ?? undefined,
          resetsAt: window.resetsAt == null ? undefined : window.resetsAt * 1000,
        }] : [],
      )
      this.limits.set(id, windows)
    }
    if (Object.keys(buckets).length) this.publishQuota(this.quota() ?? [])
  }

  private async send(
    threadId: string, agent: AgentConfig, input: string,
    emit: (event: RuntimeEvent) => void, signal: AbortSignal,
    updateUsage: (total: Usage, last: Usage) => void, commitUsage: (total: Usage) => void,
  ) {
    signal.throwIfAborted()
    let turnId: string | undefined
    let total: Usage | undefined
    let text = ''
    let stopRequested = false
    let interruptTimer: NodeJS.Timeout | undefined
    const items = new Map<string, string>()
    const finish = Promise.withResolvers<void>()
    // A close or terminal notification can arrive before the turn/start response.
    void finish.promise.catch(() => {})
    const interrupt = () => {
      if (!turnId || stopRequested) return
      stopRequested = true
      interruptTimer = setTimeout(() => {
        this.dispose()
        finish.reject(signal.reason)
      }, 5000)
      void this.rpc.request('turn/interrupt', { threadId, turnId }, 4000).catch(() => {
        this.dispose()
        finish.reject(signal.reason)
      })
    }
    const updateText = (id: string, value: string) => {
      items.set(id, value)
      const next = Array.from(items.values()).join('\n\n')
      if (text === next) return
      emit(next.startsWith(text) ? { type: 'text', text: next.slice(text.length) } :
        { type: 'text', text: next, replace: true })
      text = next
    }
    const off = this.rpc.subscribe((method, params) => {
      const event = params as TurnNotification | undefined
      if (event?.threadId !== threadId) return
      const id = event.turnId ?? event.turn?.id
      if (!id || (turnId && id !== turnId)) return
      turnId = id
      if (signal.aborted && method !== 'turn/completed') interrupt()

      if (method === 'item/agentMessage/delta' && event.itemId && typeof event.delta === 'string') {
        updateText(event.itemId, (items.get(event.itemId) ?? '') + event.delta)
      } else if (method === 'item/completed' && event.item?.type === 'agentMessage' && typeof event.item.text === 'string') {
        updateText(event.item.id, event.item.text)
      } else if (method === 'thread/tokenUsage/updated' && event.tokenUsage) {
        total = event.tokenUsage.total ? counters(event.tokenUsage.total) : undefined
        updateUsage(total ?? {}, counters(event.tokenUsage.last))
      } else if (method === 'turn/completed' && event.turn) {
        if (event.turn.status === 'completed') finish.resolve()
        else finish.reject(new Error(event.turn.error?.message ?? `Codex 发言状态：${event.turn.status}`))
      }
    }, finish.reject)
    const watchdog = setTimeout(() => {
      this.dispose()
      finish.reject(new Error('Codex 发言超过 10 分钟'))
    }, 600_000)
    signal.addEventListener('abort', interrupt, { once: true })
    try {
      const response = await this.rpc.request<{ turn: Turn }>('turn/start', {
        threadId,
        input: [{ type: 'text', text: input, text_elements: [] }],
        ...(agent.effort !== 'default' ? { effort: agent.effort } : {}),
      }, 15_000)
      turnId = response.turn.id
      if (signal.aborted) interrupt()
      await finish.promise
    } catch (error) {
      if (!turnId) this.dispose()
      throw error
    } finally {
      if (total) commitUsage(total)
      clearTimeout(watchdog)
      clearTimeout(interruptTimer)
      off()
      signal.removeEventListener('abort', interrupt)
    }
  }
}
