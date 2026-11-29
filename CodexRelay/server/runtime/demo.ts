import { setTimeout as wait } from 'node:timers/promises'
import type { AgentRuntime, Session } from './runtime.js'
import type { AgentConfig, RuntimeInfo } from '../../shared/protocol.js'

export class DemoRuntime implements AgentRuntime {
  available() { return true }
  async inspect(): Promise<RuntimeInfo> { return { auth: 'unavailable', models: [] } }
  quota() { return undefined }
  dispose() {}

  async open(agent: AgentConfig): Promise<Session> {
    return {
      id: `demo-${agent.id}`,
      async send(input, emit, signal) {
        const first = input.includes('"messages":[]')
        const reply = first
          ? '### 开篇立场\n\n**先把讨论变成可检验的选择。** 我会从影响范围、长期成本和可逆性三个维度判断。\n\n- 先明确目标与成功标准。\n- 用一个规模有限的实验检验核心假设。\n\n留给下一位的问题：哪些风险无法通过短期试验发现？'
          : '### 回应与补充\n\n我同意先明确验证标准。**短期试验还需要退出条件**，否则阶段性收益可能掩盖后续维护成本。\n\n建议同时记录效率、质量和回滚耗时。等到有对照数据后，再决定是否扩大范围。'
        await wait(400, undefined, { signal })
        for (const chunk of reply.match(/.{1,4}|\n/gu) ?? []) {
          await wait(36, undefined, { signal })
          emit({ type: 'text', text: chunk })
        }
      },
    }
  }
}
