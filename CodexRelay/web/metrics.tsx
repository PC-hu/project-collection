import { Activity, CircleGauge, Database, RefreshCw, Timer, Zap } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { usageKeys } from '../shared/protocol.js'
import type { DebateConfig, Message, QuotaWindow, RuntimeInfo, SpeedPoint, Usage } from '../shared/protocol.js'
import { dateTime, number, seconds } from './display.js'

const labels = ['输入', '缓存输入', '非缓存输入', '输出', '推理', '总计']
const palette = ['#7453dd', '#159e94']

export function runtimeLabel(info?: RuntimeInfo) {
  if (!info) return '正在检测 Codex'
  if (info.auth === 'chatgpt') return info.plan ? `ChatGPT · ${info.plan}` : 'ChatGPT 已登录'
  if (info.auth === 'other') return 'Codex 已认证'
  return info.auth === 'signed-out' ? 'Codex 未登录' : 'Codex 不可用'
}

export function MetricsPanel({ config, messages, runtime, quota, refresh, refreshing }: {
  config: DebateConfig; messages: Message[]; runtime?: RuntimeInfo; quota?: QuotaWindow[]
  refresh: () => void; refreshing: boolean
}) {
  const [agent, setAgent] = useState('')
  const [turn, setTurn] = useState('')
  const agentId = config.agents.some(value => value.id === agent) ? agent : ''
  const relevant = messages.filter(message => message.agentId && (!agentId || message.agentId === agentId))
  const selected = relevant.find(message => message.id === turn) ?? relevant.at(-1)
  const metrics = selected?.metrics
  const speed = metrics?.speed.at(-1)
  const cumulative: Usage = {}
  let comparableInput = 0
  let comparableCached = 0
  let usageCount = 0
  for (const message of relevant) {
    const usage = message.metrics?.usage
    if (!usage) continue
    usageCount++
    if (usage.input !== undefined && usage.cached !== undefined) {
      comparableInput += usage.input
      comparableCached += usage.cached
    }
    for (const key of usageKeys) {
      if (usage[key] !== undefined) cumulative[key] = (cumulative[key] ?? 0) + usage[key]
    }
  }
  const names = new Map(config.agents.map(item => [item.id, item.name]))
  const windows = quota ?? runtime?.quota

  return <aside className="metrics-panel" aria-label="运行观测">
    <header className="metrics-heading"><span className="heading-icon"><Activity size={17} /></span><h2>运行观测</h2></header>
    <section className="metric-section">
      <div className="section-title"><h3>输出速度</h3><span className="tag"><span className={selected?.status === 'streaming' ? 'dot green' : 'dot'} />{selected?.status === 'streaming' ? '实时' : selected ? '已记录' : '待采样'}</span></div>
      <div className="metric-filters">
        <select aria-label="选择观测 Agent" value={agentId} onChange={event => { setAgent(event.target.value); setTurn('') }}>
          <option value="">全部 Agent</option>
          {config.agents.map(value => <option key={value.id} value={value.id}>{value.name}</option>)}
        </select>
        <select aria-label="选择发言" value={relevant.some(item => item.id === turn) ? turn : ''} onChange={event => setTurn(event.target.value)}>
          <option value="">最新发言</option>
          {relevant.map(item => <option key={item.id} value={item.id}>#{item.turn} · {item.agentId && names.get(item.agentId)}</option>)}
        </select>
      </div>
      <div className="metric-grid">
        <Stat icon={<Activity size={14} />} color="purple" label="可见字符" value={speed?.charsPerSecond.toFixed(1) ?? '—'} unit="字符/s" />
        <Stat icon={<Zap size={14} />} color="aqua" label="估算 Token" value={speed?.estimatedTokensPerSecond.toFixed(1) ?? '—'} unit="Token/s" />
      </div>
      <SpeedChart points={metrics?.speed} />
      <div className="chart-legend"><span><i />字符/s</span><span><i />估算 Token/s</span></div>
      <div className="timing">
        <span><Timer size={15} />首字延迟 <strong>{seconds(metrics?.firstCharMs)} <small>s</small></strong></span>
        <span><CircleGauge size={15} />发言耗时 <strong>{seconds(metrics?.durationMs)} <small>s</small></strong></span>
      </div>
    </section>
    <section className="metric-section">
      <div className="section-title"><h3><Database size={15} /> 实际 Token 用量</h3><span className="muted micro">{usageCount}/{relevant.length} 已上报</span></div>
      <table className="usage-table">
        <thead><tr><th scope="col">类型</th><th scope="col">本次</th><th scope="col">累计</th></tr></thead>
        <tbody>{usageKeys.map((key, index) => <tr key={key}><th scope="row">{labels[index]}</th>
          <td>{number(metrics?.usage?.[key])}</td><td>{number(cumulative[key])}</td></tr>)}
        <tr className="cache-row"><th scope="row">缓存命中率</th><td>{hitRate(metrics?.usage)}</td>
          <td>{hitRate({ input: comparableInput, cached: comparableCached })}</td></tr></tbody>
      </table>
    </section>
    <section className="metric-section quota-section">
      <div className="section-title"><h3><Zap size={15} /> 订阅额度</h3>
        <button type="button" className="icon-button" aria-label="刷新 Codex 状态" title="刷新 Codex 状态"
          disabled={refreshing} onClick={refresh}><RefreshCw size={15} className={refreshing ? 'spinning' : ''} /></button></div>
      <div className="quota-status muted" title={runtime?.error}>{config.provider === 'demo' ? '演示运行时 · 无订阅额度' : runtimeLabel(runtime)}</div>
      {config.provider === 'codex' && windows?.map((window, index) => <div className="quota-window" key={`${window.bucket}-${index}`}>
        <div><span>{window.bucket}{window.durationMins ? ` · ${window.durationMins} 分钟` : ''}</span><strong>{window.remaining}%</strong></div>
        <progress max={100} value={window.remaining} aria-label={`${window.bucket} 剩余额度`} />
        {window.resetsAt && <small>重置于 {dateTime(window.resetsAt)}</small>}
      </div>)}
      {config.provider === 'codex' && runtime?.auth === 'signed-out' &&
        <small className="muted">请在启动 Relay 的同一用户下运行 <code>codex login</code>，然后刷新。</small>}
      {config.provider === 'codex' && runtime?.auth === 'unavailable' && runtime.error &&
        <details className="runtime-error"><summary>查看连接错误</summary><small>{runtime.error}</small></details>}
      {config.provider === 'codex' && (runtime?.auth === 'chatgpt' || runtime?.auth === 'other') && !windows?.length &&
        <small className="muted">Codex 未返回额度窗口</small>}
    </section>
  </aside>
}

function hitRate(value?: Usage) {
  return value?.input && value.cached !== undefined ? `${(value.cached * 100 / value.input).toFixed(1)}%` : '—'
}

function Stat({ icon, color, label, value, unit }: {
  icon: React.ReactNode; color: string; label: string; value: string; unit: string
}) {
  return <div className="stat">
    <div className={`stat-label ${color}`}>{icon}<span>{label}</span></div>
    <div className="stat-value">{value}<span>{unit}</span></div>
  </div>
}

function SpeedChart({ points }: { points?: SpeedPoint[] }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const element = canvas.current
    if (!element) return
    const draw = () => {
      const { width, height } = element.getBoundingClientRect()
      const ratio = window.devicePixelRatio || 1
      element.width = Math.round(width * ratio)
      element.height = Math.round(height * ratio)
      const context = element.getContext('2d')
      if (!context || width < 55) return
      context.scale(ratio, ratio)
      const left = 32
      const right = width - 8
      const top = 12
      const bottom = height - 22
      const max = Math.max(20, Math.ceil(Math.max(0, ...(points ?? []).map(point =>
        Math.max(point.charsPerSecond, point.estimatedTokensPerSecond))) / 20) * 20)
      const maxTime = Math.max(10_000, Math.ceil((points?.at(-1)?.elapsedMs ?? 0) / 10_000) * 10_000)
      context.font = '10px ui-monospace, monospace'
      context.fillStyle = '#737487'
      context.strokeStyle = '#eae9f0'
      context.textAlign = 'right'
      for (let index = 0; index <= 4; index++) {
        const y = bottom - (bottom - top) * index / 4
        context.fillText(String(max * index / 4), left - 6, y + 3)
        context.beginPath()
        context.moveTo(left, y)
        context.lineTo(right, y)
        context.stroke()
      }
      for (let index = 0; index <= 2; index++) {
        context.textAlign = index === 0 ? 'left' : index === 2 ? 'right' : 'center'
        context.fillText(`${maxTime * index / 2000}s`, left + (right - left) * index / 2, height - 4)
      }
      const data = points ?? []
      for (const [index, key] of (['charsPerSecond', 'estimatedTokensPerSecond'] as const).entries()) {
        context.strokeStyle = palette[index]
        context.lineWidth = 1.8
        context.beginPath()
        context.moveTo(left, bottom)
        for (const point of data) context.lineTo(left + (right - left) * point.elapsedMs / maxTime,
          bottom - (bottom - top) * point[key] / max)
        context.stroke()
      }
    }
    const observer = new ResizeObserver(draw)
    observer.observe(element)
    draw()
    return () => observer.disconnect()
  }, [points])

  return <canvas className="speed-chart" ref={canvas} role="img"
    aria-label={points?.length ? '可见字符和估算 Token 的每秒速度曲线' : '暂无输出速度数据'} />
}
