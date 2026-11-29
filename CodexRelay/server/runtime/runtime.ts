import type { AgentConfig, Provider, QuotaWindow, RuntimeInfo, Usage } from '../../shared/protocol.js'

export type RuntimeEvent =
  | { type: 'text'; text: string; replace?: boolean }
  | { type: 'usage'; usage: Usage }

export interface Session {
  id: string
  send(input: string, emit: (event: RuntimeEvent) => void, signal: AbortSignal): Promise<void>
}

export interface AgentRuntime {
  available(): boolean
  open(agent: AgentConfig, instructions: string, threadId?: string): Promise<Session>
  inspect(): Promise<RuntimeInfo>
  quota(): QuotaWindow[] | undefined
  dispose(): void
}

export type RuntimeFactory = (provider: Provider, onQuota: (windows: QuotaWindow[]) => void) => AgentRuntime

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
