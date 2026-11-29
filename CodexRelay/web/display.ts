import { defaultDeveloperInstructions, type DebateConfig, type RunStatus } from '../shared/protocol.js'

export const statusText: Record<RunStatus, string> = {
  ready: '待开始', running: '进行中', pausing: '暂停中', paused: '已暂停',
  interrupting: '中断中', ending: '结束中', completed: '已完成',
  ended: '已结束', quota: '额度停止', failed: '运行失败',
}

const effortLabels: Record<string, string> = {
  default: '默认', none: '无', minimal: '极低', low: '低', medium: '中', high: '高', xhigh: '极高',
  max: '最大', ultra: '超高',
}

export const fallbackEfforts = ['minimal', 'low', 'medium', 'high', 'xhigh']

export function effortLabel(effort: string) {
  return Object.hasOwn(effortLabels, effort) ? effortLabels[effort] : effort
}

export const tones = ['violet', 'teal', 'blue', 'amber', 'rose', 'blue', 'teal', 'amber']
export const number = (value?: number) => value === undefined ? '—' : Intl.NumberFormat('zh-CN').format(value)
export const seconds = (value?: number) => value === undefined ? '—' : (value / 1000).toFixed(2)
export const dateTime = (value: number) => new Date(value).toLocaleString('zh-CN', {
  month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
})
export const clock = (value: number) => new Date(value).toLocaleTimeString('zh-CN', { hour12: false })

export function newAgent(index: number) {
  const roles = ['正方', '反方']
  return {
    id: crypto.randomUUID(),
    name: `Agent ${String.fromCharCode(65 + index)}`,
    role: roles[index] ?? '独立观察员',
    model: '',
    prompt: index === 0 ? '为辩题提出主张和证据，回应对方最有力的质疑。' :
      index === 1 ? '检验正方的假设，给出反例和备选方案。' : '',
    effort: 'default' as const,
  }
}

export function newDraft(): DebateConfig {
  return {
    topic: 'AI Agent 应该优先追求自主性，还是可控性？',
    rules: '先陈述立场，再回应其他参与者。每次发言给出具体依据，指出仍待验证的问题。',
    developerInstructions: defaultDeveloperInstructions,
    agents: [newAgent(0), newAgent(1)],
    rounds: 3,
    provider: 'codex',
    quotaFloor: 5,
  }
}
