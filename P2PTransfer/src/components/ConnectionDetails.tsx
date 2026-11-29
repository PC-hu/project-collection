import { Copy } from 'lucide-react'
import { connectionKind, endpoint, type Candidate, type CandidatePair, type Diagnostics } from '../lib/diagnostics'
import { formatBytes } from './Composer'

const candidateTypes: Record<string, string> = {
  host: 'host · 主机地址', srflx: 'srflx · STUN 映射', prflx: 'prflx · 探测发现', relay: 'relay · TURN 中继',
}
const pairStates: Record<string, string> = {
  frozen: '冻结', waiting: '等待检查', 'in-progress': '检查中', failed: '检查失败', succeeded: '检查通过',
}
const failureStages: Record<NonNullable<Diagnostics['failureStage']>, string> = {
  candidates: '收集本机候选',
  signaling: '交换信令',
  ice: 'ICE 连通性检查',
  'data-channel': '打开数据通道',
  verification: '生成配对验证码',
  disconnected: '数据通道打开后断线',
}
const bytes = (value?: number) => value === undefined ? '—' : formatBytes(value)
const speed = (value?: number) => value === undefined ? '—' : `${formatBytes(value)}/s`
const latency = (value?: number) => value === undefined ? '—' : `${(value * 1000).toFixed(1)} ms`

function CandidateRow({ candidate, selected }: { candidate: Candidate; selected: boolean }) {
  const type = candidate.type ?? '未知类型'
  return <li className={selected ? 'diagnostics-selected' : undefined}>
    <strong>{candidateTypes[type] ?? type}{candidate.protocol && ` · ${candidate.protocol.toUpperCase()}`}{selected && ' · 已选中'}</strong>
    <code>{endpoint(candidate)}</code>
    {candidate.mdnsName && <span>mDNS 候选{candidate.mdnsName !== candidate.address && ` · ${candidate.mdnsName}`}</span>}
    {candidate.priority !== undefined && <span>优先级 {candidate.priority}</span>}
    {candidate.server && <span>{candidate.server}{candidate.relayProtocol && ` · 到 TURN 使用 ${candidate.relayProtocol.toUpperCase()}`}</span>}
    {!candidate.server && candidate.relayProtocol && <span>到 TURN 使用 {candidate.relayProtocol.toUpperCase()}</span>}
  </li>
}

function PairRow({ pair, selected }: { pair: CandidatePair; selected: boolean }) {
  const { state, nominated, local, remote, priority, rtt, checksSent, responses } = pair
  return <li className={selected ? 'diagnostics-selected' : undefined}>
    <strong>{selected ? '已选中 · ' : ''}{state ? pairStates[state] ?? state : '检查状态未公开'}{nominated && ' · 已提名'}</strong>
    <code>{endpoint(local)} → {endpoint(remote)}</code>
    <span>{[local?.type && remote?.type && `${local.type} ↔ ${remote.type}`,
      priority && `组合优先级 ${priority}`, rtt !== undefined && `RTT ${latency(rtt)}`,
      checksSent !== undefined && `探测请求 ${checksSent}`, responses !== undefined && `响应 ${responses}`,
    ].filter(Boolean).join(' · ')}</span>
  </li>
}

function Path({ selected }: { selected: CandidatePair }) {
  const { local, remote } = selected
  const hops = [
    { label: '本机', address: local?.type === 'relay' ? undefined : endpoint(local) },
    ...(local?.type === 'relay' ? [{ label: '本机 TURN', address: endpoint(local) }] : []),
    ...(remote?.type === 'relay' ? [{ label: '对端 TURN', address: endpoint(remote) }] : []),
    { label: '对端', address: remote?.type === 'relay' ? undefined : endpoint(remote) },
  ]
  return <ol className="diagnostics-path" aria-label="数据路径">
    {hops.map(hop => <li key={hop.label}><strong>{hop.label}</strong>{hop.address && <code>{hop.address}</code>}</li>)}
  </ol>
}

export function ConnectionDetails({ value, copy }: { value: Diagnostics; copy: (report: string) => void }) {
  const { selected, states, closed, candidates, pairs } = value
  const local = candidates.filter(candidate => candidate.side === 'local')
  const remote = candidates.filter(candidate => candidate.side === 'remote')
  const kind = connectionKind(selected)
  const checks = selected ? [selected, ...pairs.filter(pair => pair.id !== selected.id)] : pairs
  const role = value.iceRole === 'controlling' ? '主控' : value.iceRole === 'controlled' ? '受控' : '—'
  return <div className="diagnostics">
    <section aria-labelledby="diagnostics-path-title">
      <h3 id="diagnostics-path-title">{closed ? '断开前的路径' : '当前路径'}{kind ? ` · ${kind}` : ''}</h3>
      {selected ? <Path selected={selected} /> : <p className="diagnostics-hint">浏览器尚未报告选中的候选对。</p>}
      <p className="diagnostics-hint">WebRTC 显示两端候选和 TURN 中继。中间路由器的 IP 跳点可通过系统的 traceroute 或 tracert 另行探测，结果可能随协议和方向变化。</p>
      <dl className="diagnostics-stats">
        <div><dt>ICE 往返延迟</dt><dd>{latency(selected?.rtt)}</dd></div>
        <div><dt>路径发送 / 接收速率</dt><dd>{speed(value.sendRate)} / {speed(value.receiveRate)}</dd></div>
        <div><dt>路径累计发送 / 接收</dt><dd>{bytes(value.sent)} / {bytes(value.received)}</dd></div>
        <div><dt>数据通道发送排队</dt><dd>{bytes(value.buffered)}</dd></div>
      </dl>
      <p className="diagnostics-hint">{closed ? '连接结束，保留最后采样。' : '约每 2 秒采样。'} 文件记录里的速度按对端确认或本机写入的文件字节计算，可与路径流量对照。</p>
    </section>
    <details open>
      <summary>候选与选路 · 本机 {local.length} / 对端 {remote.length} / 候选对 {checks.length}</summary>
      <p className="diagnostics-hint">浏览器 ICE 按优先级发起连通性检查，由主控端提名可用路径。选中标记来自浏览器报告，实际路径还取决于检查结果和浏览器的选路策略。</p>
      <p className="diagnostics-hint">ICE 角色 {role} · 服务器 {value.servers.join('、') || '未配置'}</p>
      {value.statsUnavailable && <p className="diagnostics-hint">浏览器暂未返回连接统计。这里显示信令中的候选和已有的统计。</p>}
      {[
        { name: '本机候选', list: local, selected: selected?.local },
        { name: '对端候选', list: remote, selected: selected?.remote },
      ].map(group => <div key={group.name}>
        <h4>{group.name}</h4>
        {group.list.length ? <ul className="diagnostics-list">{group.list.map(candidate =>
          <CandidateRow key={candidate.id} candidate={candidate} selected={candidate.id === group.selected?.id} />,
        )}</ul> : <p className="diagnostics-hint">暂无候选。</p>}
      </div>)}
      <h4>候选对检查</h4>
      {checks.length ? <ul className="diagnostics-list">{checks.map(pair =>
        <PairRow key={pair.id} pair={pair} selected={pair.id === selected?.id} />,
      )}</ul> : <p className="diagnostics-hint">浏览器尚未报告候选对。</p>}
    </details>
    <details open>
      <summary>连接时间线</summary>
      <dl className="diagnostics-stats">
        <div><dt>配对方式 / 设备角色</dt><dd>{value.mode === 'offline' ? '离线配对' : '在线房间'} / {value.role === 'host' ? '发起端' : '接收端'}</dd></div>
        {value.failureStage && <div><dt>失败阶段</dt><dd>{failureStages[value.failureStage]}</dd></div>}
        <div><dt>收集 / ICE 检查</dt><dd>{states.gathering} / {states.ice}</dd></div>
        <div><dt>设备连接 / 数据通道</dt><dd>{states.peer} / {states.channel}</dd></div>
        {value.dtlsState && <div><dt>DTLS</dt><dd>{value.dtlsState}</dd></div>}
      </dl>
      <ol className="diagnostics-timeline">
        {value.events.map((event, index) => <li key={`${event.at}-${index}`}>
          <span>+{((event.at - value.started) / 1000).toFixed(2)} s</span><span>{event.message}</span>
        </li>)}
      </ol>
    </details>
    <div className="diagnostics-footer">
      <button type="button" className="button secondary small" onClick={() => copy(JSON.stringify(value, null, 2))}><Copy size={16} />复制诊断报告</button>
      <p className="diagnostics-hint">报告可能包含设备 IP 和端口。</p>
    </div>
  </div>
}
