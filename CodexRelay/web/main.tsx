import {
  AudioLines, ChevronRight, CircleHelp, Clock3, History, MessageCircle, MessagesSquare, Monitor,
  Pause, Play, Plus, Radio, Send, Settings2, Square, Terminal, Users, X, Zap,
} from 'lucide-react'
import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { AgentConfig, Control, DebateConfig, LiveEvent, Message, QuotaWindow, Run, RuntimeInfo, Snapshot } from '../shared/protocol.js'
import { api, useLive } from './client.js'
import { ConfigDialog } from './config.js'
import { clock, dateTime, effortLabel, newDraft, statusText, tones } from './display.js'
import { MetricsPanel, runtimeLabel } from './metrics.js'
import './style.css'

function App() {
  const [draft, setDraft] = useState(newDraft)
  const [loadingSettings, setLoadingSettings] = useState(true)
  const [id, setId] = useState<string>()
  const [runs, setRuns] = useState<Run[]>([])
  const [initial, setInitial] = useState<Snapshot>()
  const [runtime, setRuntime] = useState<RuntimeInfo>()
  const [quota, setQuota] = useState<QuotaWindow[]>()
  const [refreshing, setRefreshing] = useState(true)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [sendingNote, setSendingNote] = useState(false)
  const [mobilePane, setMobilePane] = useState<'discussion' | 'history' | 'metrics'>('discussion')
  const updateRun = useCallback((run: Run) => {
    setRuns(list => [run, ...list.filter(item => item.id !== run.id)].sort((a, b) => b.updatedAt - a.updatedAt))
  }, [])
  const onEvent = useCallback((event: LiveEvent) => {
    if (event.type === 'quota') setQuota(event.windows)
    if (event.type === 'run') updateRun(event.run)
    if (event.type === 'snapshot') updateRun(event.data.run)
  }, [updateRun])
  const { snapshot: live, connected } = useLive(id, onEvent)
  const snapshot = live ?? (initial?.run.id === id ? initial : undefined)
  const run = snapshot?.run ?? runs.find(item => item.id === id)
  const config = run?.config ?? draft
  const messages = snapshot?.messages ?? []
  const status = run?.status ?? 'ready'
  const round = Math.min(config.rounds ?? Infinity, Math.floor((run?.nextTurn ?? 0) / config.agents.length) + 1)
  const roundLabel = config.rounds === null
    ? (run ? `第 ${round} 轮 · 不限轮数` : '不限轮数')
    : (run ? `第 ${round} / ${config.rounds} 轮` : `最多 ${config.rounds} 轮`)
  const scrollbox = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const active = ['running', 'pausing', 'interrupting', 'ending'].includes(status)
  const writable = !!run && ['ready', 'running', 'pausing', 'paused', 'interrupting'].includes(status)

  const refresh = useCallback(() => {
    setRefreshing(true)
    void api<RuntimeInfo>('/api/runtime').then(info => {
      setRuntime(info)
      setQuota(info.quota)
    }).catch((reason: Error) => setRuntime({ auth: 'unavailable', models: [], error: reason.message }))
      .finally(() => setRefreshing(false))
  }, [])

  const loadSettings = useCallback(async () => {
    setLoadingSettings(true)
    try {
      const { config } = await api<{ config: DebateConfig | null }>('/api/settings')
      setDraft(config ?? newDraft())
    } catch (reason) {
      setError((reason as Error).message)
    } finally {
      setLoadingSettings(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    void loadSettings()
    void api<Run[]>('/api/runs').then(list => {
      setRuns(current => [...current, ...list.filter(run => !current.some(item => item.id === run.id))])
    }).catch(reason => setError(reason.message))
  }, [loadSettings, refresh])

  useEffect(() => {
    const element = scrollbox.current
    if (element && follow.current) element.scrollTop = element.scrollHeight
  }, [id, messages])

  function reset() {
    setId(undefined)
    setInitial(undefined)
    void loadSettings()
    setError('')
    setNote('')
    follow.current = true
    setMobilePane('discussion')
  }

  async function saveSettings(value: DebateConfig) {
    setDraft(await api<DebateConfig>('/api/settings', value))
    setError('')
  }

  async function toggleProvider() {
    setBusy(true)
    try {
      await saveSettings({ ...draft, provider: draft.provider === 'demo' ? 'codex' : 'demo' })
    } catch (reason) {
      setError((reason as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function selectRun(runId: string) {
    setId(runId)
    setInitial(undefined)
    setError('')
    setNote('')
    follow.current = true
    setMobilePane('discussion')
    try { setInitial(await api<Snapshot>(`/api/runs/${runId}`)) }
    catch (reason) { setError((reason as Error).message) }
  }

  async function perform(action: Control) {
    setBusy(true)
    setError('')
    try {
      let target = id
      if (!target && action === 'start') {
        const created = await api<Snapshot>('/api/runs', draft)
        target = created.run.id
        setInitial(created)
        updateRun(created.run)
        setId(target)
      }
      if (!target) return
      const changed = await api<Run>(`/api/runs/${target}/control`, { action })
      if (!connected || !id) {
        updateRun(changed)
        setInitial(await api<Snapshot>(`/api/runs/${target}`))
      }
    } catch (reason) {
      setError((reason as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function postNote(event: React.FormEvent) {
    event.preventDefault()
    if (!id || !note.trim() || sendingNote) return
    const sending = note
    setSendingNote(true)
    try {
      await api(`/api/runs/${id}/messages`, { text: sending })
      setNote(current => current === sending ? '' : current)
      if (!connected) setInitial(await api<Snapshot>(`/api/runs/${id}`))
    } catch (reason) { setError((reason as Error).message) }
    finally { setSendingNote(false) }
  }

  return <div className="app">
    <header className="topbar">
      <div className="brand"><div className="brand-icon"><AudioLines size={23} strokeWidth={2.3} /></div>
        <span>Relay<span className="brand-period">.</span></span></div>
      <div className="top-separator" />
      <span className="top-title">多 Agent 辩论平台</span>
      <div className="top-status">
        <span className="local-badge"><Monitor size={14} />本地工作区</span>
        <span className="connection"><i className={`dot ${connected ? 'green' : ''}`} />{id ? connected ? '实时连接' : '连接中' : '等待会话'}</span>
      </div>
    </header>
    <nav className="mobile-nav" aria-label="视图">
      {([['discussion', '讨论'], ['history', '历史'], ['metrics', '观测']] as const).map(([pane, name]) =>
        <button type="button" key={pane} className={mobilePane === pane ? 'selected' : ''} onClick={() => setMobilePane(pane)}>{name}</button>)}
    </nav>
    <div className={`layout show-${mobilePane}`}>
      <aside className="sidebar" aria-label="辩论历史">
        <button type="button" className="button primary new-button" onClick={reset} disabled={busy || loadingSettings}><Plus size={18} />新建辩论</button>
        <div className="sidebar-label"><History size={16} /><h2>辩论历史</h2></div>
        <div className="history-list">
          {runs.map(item => <button type="button" key={item.id} onClick={() => void selectRun(item.id)} disabled={busy}
            className={`history-item ${id === item.id ? 'selected' : ''}`} title={item.config.topic} aria-current={id === item.id ? 'true' : undefined}>
            <MessageCircle size={16} /><span><strong>{item.config.topic}</strong>
              <small>{dateTime(item.updatedAt)} · {statusText[item.status]}</small></span>
          </button>)}
          {!runs.length && <div className="history-empty">运行后的辩论会显示在这里。</div>}
        </div>
        <div className="sidebar-footer"><span className="terminal-icon"><Terminal size={17} /></span>
          <span><strong>Codex App Server</strong><small title={runtime?.error}>{runtimeLabel(runtime)}</small></span></div>
      </aside>

      <main className="workspace">
        <div className="workspace-inner">
          <section className="debate-header">
            <div className="breadcrumb"><MessagesSquare size={15} /> 辩论工作台 <ChevronRight size={13} /> <span>{run ? '辩论记录' : '新建辩论'}</span></div>
            <div className="title-row"><h1>{config.topic}</h1><span className={`run-pill ${status}`}><i className={`dot ${active ? 'green' : ''}`} />{statusText[status]}</span></div>
            <div className="run-info"><span><Users size={15} />{config.agents.length} 个 Agent</span><span className="meta-dot" />
              <span><Clock3 size={15} />{roundLabel}</span>
              {config.provider === 'demo' && <span className="demo-tag">演示模式</span>}
            </div>
            <div className="agent-strip">
              {config.agents.map((agent, index) => <AgentCard key={agent.id} agent={agent} index={index}
                state={run?.activeAgent === agent.id ? '发言中' : active || status === 'paused' ? '等待' : '空闲'} />)}
            </div>
            <div className="toolbar">
              <button className="button secondary" type="button" onClick={() => setEditing(true)}
                disabled={busy || (id ? !run : loadingSettings)}>
                <Settings2 size={16} />{run ? '查看配置' : '辩论设置'}</button>
              {!id && <button className="button subtle" type="button" disabled={busy || loadingSettings} onClick={() => void toggleProvider()}>
                <Zap size={15} />{config.provider === 'demo' ? '使用 Codex' : '切换演示模式'}</button>}
              <div className="toolbar-spacer" />
              {(status === 'ready' || status === 'paused') && <button type="button" className="button primary"
                disabled={busy || (id ? !run : loadingSettings)} onClick={() => void perform(status === 'paused' ? 'resume' : 'start')}>
                <Play size={16} fill="currentColor" />{status === 'paused' ? '继续辩论' : '开始辩论'}</button>}
              {status === 'running' && <button type="button" className="button secondary" disabled={busy} onClick={() => void perform('pause')}><Pause size={16} />暂停</button>}
              {(status === 'running' || status === 'pausing') && <button type="button" className="button secondary" disabled={busy} onClick={() => void perform('interrupt')}><Square size={14} />中断发言</button>}
              {writable && <button type="button" className="button secondary end-button" disabled={busy} onClick={() => void perform('end')}>结束辩论</button>}
            </div>
          </section>
          {(error || run?.notice) && <div role={error || status === 'failed' ? 'alert' : 'status'} className={`notice ${error || status === 'failed' ? 'notice-error' : ''}`}>
            <CircleHelp size={16} /><span>{error || run?.notice}</span>
            {error && <button type="button" className="icon-button" onClick={() => setError('')} aria-label="关闭消息"><X size={15} /></button>}
          </div>}
          <section className="discussion" aria-labelledby="discussion-title">
            <div className="discussion-top"><div className="discussion-title"><MessageCircle size={19} /><h2 id="discussion-title">讨论记录</h2></div>
              <span>{messages.length} 条消息</span></div>
            <div className="timeline" ref={scrollbox} onScroll={event => {
              const el = event.currentTarget
              follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 72
            }}>
              {messages.length ? messages.map(message => {
                const index = config.agents.findIndex(item => item.id === message.agentId)
                return <TranscriptMessage key={message.id} message={message} agent={config.agents[index]} index={index} />
              }) : <div className="empty-state">
                <div className="empty-art" aria-hidden="true"><span /><span /><div><MessagesSquare size={30} strokeWidth={1.6} /></div></div>
                <h3>{active ? '正在准备讨论' : status === 'ready' ? '辩论尚未开始' : '暂无发言记录'}</h3>
                {status === 'ready' && <p>开始辩论后，Agent 的发言将在这里实时显示。</p>}
              </div>}
            </div>
            <form className="composer" onSubmit={postNote}>
              <label className="visually-hidden" htmlFor="note">向讨论补充</label>
              <input id="note" value={note} onChange={event => setNote(event.target.value)} maxLength={8000}
                disabled={!writable} placeholder={writable ? '补充观点或提出问题…' : '辩论进行时可加入讨论'} />
              <button className="send-button" type="submit" aria-label="发送补充" disabled={!writable || !note.trim() || sendingNote}><Send size={16} /></button>
            </form>
          </section>
        </div>
      </main>
      <MetricsPanel key={id ?? 'draft'} config={config} messages={messages} runtime={runtime} quota={quota} refreshing={refreshing} refresh={refresh} />
    </div>
    {editing && <ConfigDialog config={config} runtime={runtime} onClose={() => setEditing(false)} onSave={run ? undefined : async value => {
      await saveSettings(value)
      setEditing(false)
    }} />}
  </div>
}

function AgentCard({ agent, index, state }: { agent: AgentConfig; index: number; state: string }) {
  return <div className="agent-card">
    <span className={`avatar ${tones[index]}`}>{String.fromCharCode(65 + index)}</span>
    <div className="agent-text"><div><strong>{agent.name}</strong><span className="role">{agent.role}</span></div>
      <small>{agent.model || '默认模型'} · 推理{effortLabel(agent.effort)}</small></div>
    <span className={`agent-state ${state === '发言中' ? 'talking' : ''}`}><i className={`dot ${state === '发言中' ? 'green' : ''}`} />{state}</span>
  </div>
}

const markdownPlugins = [remarkGfm]

const TranscriptMessage = memo(function TranscriptMessage({ message, agent, index }: {
  message: Message; agent?: AgentConfig; index: number
}) {
  return <article className="transcript-message">
    <span className={`avatar ${agent ? tones[index] : 'neutral'}`}>{agent ? String.fromCharCode(65 + index) : '你'}</span>
    <div className="message-content">
      <div className="message-header">
        <strong>{agent?.name ?? '你'}</strong>{message.round && <span>第 {message.round} 轮</span>}<time>{clock(message.startedAt)}</time>
        {message.status === 'streaming' && <span className="stream-tag"><Radio size={12} />发言中</span>}
        {message.status === 'interrupted' && <span>已中断</span>}
        {message.status === 'failed' && <span>发言失败</span>}
      </div>
      <div className="markdown"><Markdown skipHtml remarkPlugins={markdownPlugins} components={{
        a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
        img: ({ alt }) => <span>{alt}</span>,
      }}>{message.text || (message.status === 'streaming' ? '等待首字…' : '')}</Markdown></div>
    </div>
  </article>
})

createRoot(document.getElementById('root')!).render(<App />)
