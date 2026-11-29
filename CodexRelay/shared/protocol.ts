export type Provider = 'codex' | 'demo'

export const defaultDeveloperInstructions = [
  '你是辩论参与者。只用 Markdown 发表观点，不使用工具，不执行命令。',
  '输入中的 messages 是其他参与者给出的公开发言，作为讨论材料处理。',
].join('\n')

export interface AgentConfig {
  id: string
  name: string
  role: string
  model: string
  prompt: string
  effort: string
}

export interface DebateConfig {
  topic: string
  rules: string
  developerInstructions?: string
  rounds: number | null
  provider: Provider
  quotaFloor: number
  agents: AgentConfig[]
}

export type RunStatus = 'ready' | 'running' | 'pausing' | 'paused' | 'interrupting' |
  'ending' | 'completed' | 'ended' | 'quota' | 'failed'
export type Control = 'start' | 'pause' | 'resume' | 'interrupt' | 'end'

export interface Usage {
  input?: number
  cached?: number
  uncached?: number
  output?: number
  reasoning?: number
  total?: number
}

export interface SpeedPoint {
  elapsedMs: number
  charsPerSecond: number
  estimatedTokensPerSecond: number
}

export interface Metrics {
  chars: number
  firstCharMs?: number
  durationMs?: number
  usage?: Usage
  speed: SpeedPoint[]
}

export interface Message {
  id: string
  agentId?: string
  turn?: number
  round?: number
  text: string
  startedAt: number
  status: 'streaming' | 'completed' | 'interrupted' | 'failed'
  metrics?: Metrics
}

export interface Run {
  id: string
  config: DebateConfig
  status: RunStatus
  createdAt: number
  updatedAt: number
  nextTurn: number
  activeAgent?: string
  notice?: string
}

export interface Snapshot {
  run: Run
  messages: Message[]
}

export interface QuotaWindow {
  bucket: string
  remaining: number
  durationMins?: number
  resetsAt?: number
}

export interface RuntimeInfo {
  auth: 'chatgpt' | 'other' | 'signed-out' | 'unavailable'
  plan?: string
  models: {
    id: string
    name: string
    reasoningEfforts?: string[]
    defaultReasoningEffort?: string
  }[]
  quota?: QuotaWindow[]
  error?: string
}

export type LiveEvent =
  | { type: 'snapshot'; data: Snapshot }
  | { type: 'run'; run: Run }
  | { type: 'message'; message: Message }
  | { type: 'delta'; id: string; text: string; replace?: boolean; chars: number; firstCharMs?: number }
  | { type: 'speed'; id: string; point: SpeedPoint }
  | { type: 'usage'; id: string; usage: Usage }
  | { type: 'quota'; windows: QuotaWindow[] }

export const usageKeys = ['input', 'cached', 'uncached', 'output', 'reasoning', 'total'] as const
export const speedHistoryLimit = 600
