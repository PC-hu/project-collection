import { Plus, Settings2, Trash2, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { AgentConfig, DebateConfig, RuntimeInfo } from '../shared/protocol.js'
import { effortLabel, fallbackEfforts, newAgent, tones } from './display.js'

export function ConfigDialog({ config, runtime, onSave, onClose }: {
  config: DebateConfig
  runtime?: RuntimeInfo
  onSave?: (config: DebateConfig) => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const readOnly = !onSave
  useEffect(() => { dialog.current?.showModal() }, [])

  return <dialog ref={dialog} onCancel={onClose} className="config-dialog" aria-labelledby="config-title">
    <form onSubmit={event => {
      event.preventDefault()
      if (!onSave) return
      const data = new FormData(event.currentTarget)
      onSave({
        topic: String(data.get('topic')).trim(), rules: String(data.get('rules')).trim(),
        rounds: Number(data.get('rounds')), provider: data.get('provider') as DebateConfig['provider'],
        quotaFloor: Number(data.get('quotaFloor')), agents: agentsFromForm(data),
      })
    }}>
      <header><div className="dialog-title"><Settings2 size={19} /><h2 id="config-title">{readOnly ? '本次辩论配置' : '辩论设置'}</h2></div>
        <button type="button" className="icon-button" aria-label="关闭设置" onClick={onClose}><X size={19} /></button></header>
      <div className="config-body">
        <label>辩题<input name="topic" maxLength={300} defaultValue={config.topic} readOnly={readOnly} required /></label>
        <label>辩论规则<textarea name="rules" maxLength={8000} rows={3} defaultValue={config.rules} readOnly={readOnly} /></label>
        <div className="config-grid">
          <label>运行时<select name="provider" defaultValue={config.provider} disabled={readOnly}><option value="codex">Codex App Server</option><option value="demo">演示运行时</option></select></label>
          <label>最大轮数<input type="number" name="rounds" min={1} max={30} defaultValue={config.rounds} readOnly={readOnly} required /></label>
          <label>额度停止阈值（%）<input type="number" name="quotaFloor" min={0} max={100} defaultValue={config.quotaFloor} readOnly={readOnly} required /></label>
        </div>
        <small>每轮按顺序由所有 Agent 各发言一次。额度阈值设为 0 时关闭自动停止。</small>
        <AgentFields agents={config.agents} models={runtime?.models ?? []} readOnly={readOnly} />
      </div>
      <footer><button type="button" className="button secondary" onClick={onClose}>{readOnly ? '关闭' : '取消'}</button>
        {!readOnly && <button type="submit" className="button primary">保存配置</button>}</footer>
    </form>
  </dialog>
}

function AgentFields({ agents, models, readOnly }: {
  agents: AgentConfig[]; models: RuntimeInfo['models']; readOnly: boolean
}) {
  const [entries, setEntries] = useState(agents)
  return <>
    <div className="config-section"><h3>参与 Agent</h3>
      {!readOnly && <button type="button" className="button secondary compact" disabled={entries.length >= 8}
        onClick={() => setEntries(list => [...list, newAgent(list.length)])}><Plus size={15} />添加 Agent</button>}</div>
    {!readOnly && !models.length && <small>暂无 Codex 模型列表。可使用 CLI 默认模型或填写自定义模型 ID。</small>}
    {entries.map((agent, index) => <fieldset key={agent.id} className="agent-field">
      <legend><span className={`avatar mini ${tones[index]}`}>{String.fromCharCode(65 + index)}</span> Agent {index + 1}</legend>
      <input type="hidden" name="agentId" value={agent.id} />
      {!readOnly && entries.length > 2 && <button type="button" className="icon-button remove-agent" aria-label={`移除 Agent ${index + 1}`}
        onClick={() => setEntries(list => list.filter(entry => entry.id !== agent.id))}><Trash2 size={16} /></button>}
      <div className="config-grid agent-grid">
        <label>名称<input name={`${agent.id}:name`} defaultValue={agent.name} maxLength={40} readOnly={readOnly} required /></label>
        <label>角色<input name={`${agent.id}:role`} defaultValue={agent.role} maxLength={100} readOnly={readOnly} required /></label>
        {readOnly ? <>
          <label>模型<input value={agent.model || '使用 CLI 默认模型'} readOnly /></label>
          <label>推理强度<input value={effortLabel(agent.effort)} readOnly /></label>
        </> : <ModelFields agent={agent} models={models} />}
      </div>
      <label>提示词<textarea name={`${agent.id}:prompt`} defaultValue={agent.prompt} maxLength={8000} rows={2} readOnly={readOnly} /></label>
    </fieldset>)}
  </>
}

function ModelFields({ agent, models }: { agent: AgentConfig; models: RuntimeInfo['models'] }) {
  const [modelId, setModelId] = useState(agent.model)
  const [useCustom, setUseCustom] = useState(false)
  const [effort, setEffort] = useState(agent.effort)
  const [adjusted, setAdjusted] = useState(false)
  const noticeId = useId()
  const detected = models.find(model => model.id === modelId.trim())
  const custom = useCustom || (!!modelId && !detected)
  const selection = custom ? 'custom' : detected ? `model:${detected.id}` : 'default'
  const allowed = detected?.reasoningEfforts
  const incompatible = effort !== 'default' && allowed !== undefined && !allowed.includes(effort)
  const effectiveEffort = incompatible ? 'default' : effort
  const options = new Set(allowed ?? [...fallbackEfforts, effectiveEffort])
  options.delete('default')
  const defaultEffort = detected?.defaultReasoningEffort

  function changeModel(nextId: string) {
    const nextEfforts = models.find(model => model.id === nextId.trim())?.reasoningEfforts
    const reset = effectiveEffort !== 'default' && nextEfforts !== undefined && !nextEfforts.includes(effectiveEffort)
    setModelId(nextId)
    setEffort(reset ? 'default' : effectiveEffort)
    setAdjusted(reset || incompatible)
  }

  return <>
    <div className="model-fields">
      <label>模型
        <select value={selection} onChange={event => {
          const value = event.target.value
          setUseCustom(value === 'custom')
          changeModel(value.startsWith('model:') ? value.slice('model:'.length) : '')
        }}>
          <option value="default">使用 CLI 默认模型</option>
          {models.map(model => <option key={model.id} value={`model:${model.id}`}>
            {model.name === model.id ? model.id : `${model.name} (${model.id})`}
          </option>)}
          <option value="custom">自定义模型…</option>
        </select>
      </label>
      <input type="hidden" name={`${agent.id}:model`} value={modelId} />
      {custom && <label>自定义模型 ID
        <input value={modelId} onChange={event => changeModel(event.target.value)} maxLength={128}
          pattern={'.*\\S.*'} required />
      </label>}
    </div>
    <div className="model-fields">
      <label>推理强度
        <select name={`${agent.id}:effort`} value={effectiveEffort}
          aria-describedby={adjusted || incompatible ? noticeId : undefined}
          onChange={event => { setEffort(event.target.value); setAdjusted(false) }}>
          <option value="default">{defaultEffort && defaultEffort !== 'default'
            ? `默认（${effortLabel(defaultEffort)}）` : '默认'}</option>
          {Array.from(options, option => <option value={option} key={option}>{effortLabel(option)}</option>)}
        </select>
      </label>
      {(adjusted || incompatible) && <small id={noticeId} role="status">该模型不支持原推理强度，已切换为默认。</small>}
    </div>
  </>
}

function agentsFromForm(data: FormData): AgentConfig[] {
  return data.getAll('agentId').map(value => {
    const id = String(value)
    const field = (key: string) => String(data.get(`${id}:${key}`) ?? '').trim()
    return { id, name: field('name'), role: field('role'), model: field('model'), prompt: field('prompt'), effort: field('effort') }
  })
}
