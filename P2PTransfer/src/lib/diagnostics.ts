export type Candidate = {
  id: string
  side: 'local' | 'remote'
  type?: string
  protocol?: string
  address?: string
  mdnsName?: string
  port?: number
  priority?: number
  server?: string
  relayProtocol?: string
}

export type CandidatePair = {
  id: string
  local?: Candidate
  remote?: Candidate
  state?: string
  nominated?: boolean
  priority?: string
  rtt?: number
  checksSent?: number
  responses?: number
}

export type ConnectionContext = { mode: 'online' | 'offline'; role: 'host' | 'guest' }
export type FailureStage = 'candidates' | 'signaling' | 'ice' | 'data-channel' | 'verification' | 'disconnected'

export type Diagnostics = ConnectionContext & {
  started: number
  sampled: number
  closed: boolean
  servers: string[]
  states: { gathering: string; ice: string; peer: string; channel: string }
  events: { at: number; message: string }[]
  failureStage?: FailureStage
  candidates: Candidate[]
  pairs: CandidatePair[]
  selected?: CandidatePair
  iceRole?: string
  dtlsState?: string
  statsUnavailable?: boolean
  sent?: number
  received?: number
  sendRate?: number
  receiveRate?: number
  buffered?: number
}

type CandidateStats = RTCStats & {
  candidateType?: string; protocol?: string; address?: string; ip?: string; port?: number
  priority?: number; url?: string; relayProtocol?: string
}
type PairStats = RTCIceCandidatePairStats & { selected?: boolean }
type TransportStats = RTCTransportStats & { iceRole?: string }
type IceTransport = RTCIceTransport & { role?: string }
type Traffic = { id: string; at: number; sent?: number; received?: number }
const interval = 2000

// Keep scheme, hostname and port. Credentials and URL parameters never enter the report.
function serverName(url?: string) {
  return url?.match(/^(stun[s]?|turn[s]?):(\[[\da-f:.]+\]|[\w.-]+)(:\d+)?(?=$|\?)/i)?.[0]
}

function mdnsName(address?: string) {
  return address && /\.local\.?$/i.test(address) ? address : undefined
}

function parseCandidate(line: string, side: Candidate['side']): Candidate | undefined {
  const [foundation, component, protocol, priority, address, port, tag, type] = line.trim().split(/\s+/)
  if (!foundation.startsWith('candidate:') || component !== '1' || tag !== 'typ' || !type) return
  return {
    id: [side, foundation, protocol, priority, address, port, type].join('/'), side, type,
    protocol: protocol.toLowerCase(), priority: Number(priority), address, mdnsName: mdnsName(address), port: Number(port),
  }
}

function sdpCandidates(sdp: string | undefined, side: Candidate['side']) {
  return (sdp?.match(/^a=candidate:[^\r\n]+/gm) ?? []).flatMap(line => parseCandidate(line.slice(2), side) ?? [])
}

function matchingCandidate(candidate: Candidate, candidates: Candidate[]) {
  const matches = candidates.filter(item =>
    item.side === candidate.side && item.type === candidate.type && item.protocol === candidate.protocol &&
    item.port === candidate.port && (item.address === candidate.address ||
      (item.priority === candidate.priority && (!item.address || !candidate.address ||
        item.mdnsName || candidate.mdnsName))),
  )
  return matches.length === 1 ? matches[0] : undefined
}

function mergeCandidates(reported: Iterable<Candidate>, signaled: Candidate[]) {
  const candidates = new Map<string, Candidate>()
  const matched = new Set<string>()
  for (const candidate of reported) {
    const fromSdp = matchingCandidate(candidate, signaled)
    if (fromSdp) matched.add(fromSdp.id)
    candidates.set(candidate.id, {
      ...candidate, address: candidate.address ?? fromSdp?.address, mdnsName: candidate.mdnsName ?? fromSdp?.mdnsName,
    })
  }
  for (const candidate of signaled) {
    if (!matched.has(candidate.id)) candidates.set(candidate.id, candidate)
  }
  return candidates
}

function sortCandidates(candidates: Iterable<Candidate>) {
  return [...candidates].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))
}

function pairPriority(local?: Candidate, remote?: Candidate, role?: string) {
  if (local?.priority === undefined || remote?.priority === undefined || !['controlling', 'controlled'].includes(role ?? '')) return
  const g = role === 'controlling' ? local.priority : remote.priority
  const d = role === 'controlling' ? remote.priority : local.priority
  if (!Number.isInteger(g) || !Number.isInteger(d) || g < 0 || d < 0) return
  return ((BigInt(Math.min(g, d)) << 32n) + 2n * BigInt(Math.max(g, d)) + (g > d ? 1n : 0n)).toString()
}

function rate(current: number | undefined, previous: number | undefined, elapsed: number) {
  if (current !== undefined && previous !== undefined && current >= previous && elapsed > 0) return (current - previous) * 1000 / elapsed
}

export function endpoint(candidate: Candidate | undefined) {
  if (!candidate?.address) return candidate?.port ? `地址未公开，端口 ${candidate.port}` : '地址未公开'
  const address = candidate.address.includes(':') ? `[${candidate.address}]` : candidate.address
  return candidate.port ? `${address}:${candidate.port}` : address
}

export function connectionKind(pair?: CandidatePair) {
  const local = pair?.local?.type
  const remote = pair?.remote?.type
  if (!local || !remote) return
  if (local === 'relay' || remote === 'relay') return 'TURN 中继'
  return local === 'host' && remote === 'host' ? '主机地址直连' : '反射地址直连'
}

export class ConnectionDiagnostics {
  private snapshot: Diagnostics
  private channel?: RTCDataChannel
  private iceTransport?: IceTransport
  private timer?: ReturnType<typeof setInterval>
  private reading = false
  private hasSampledStats = false
  private previousTraffic?: Traffic
  private lastPath?: Pick<Diagnostics, 'selected' | 'sampled' | 'sent' | 'received' | 'sendRate' | 'receiveRate' | 'buffered'>

  constructor(private pc: RTCPeerConnection, context: ConnectionContext, private publish: (value: Diagnostics) => void) {
    const started = Date.now()
    const servers = (pc.getConfiguration().iceServers ?? []).flatMap(server => server.urls)
      .flatMap(url => serverName(url) ?? [])
    this.snapshot = {
      mode: context.mode, role: context.role, started, sampled: started, closed: false, servers,
      states: this.readStates(), candidates: [], pairs: [],
      events: [{ at: started, message: '开始配对' }],
    }
    publish(this.snapshot)
    pc.addEventListener('icegatheringstatechange', this.refresh)
    pc.addEventListener('iceconnectionstatechange', this.refresh)
    pc.addEventListener('connectionstatechange', this.refresh)
    pc.addEventListener('icecandidate', this.refresh)
    pc.addEventListener('icecandidateerror', this.onCandidateError)
  }

  private onCandidateError = (event: RTCPeerConnectionIceErrorEvent) => {
    const server = serverName(event.url)
    this.note(`ICE 服务器探测错误 ${event.errorCode}${server ? ` · ${server}` : ''}`)
  }

  attach(channel: RTCDataChannel) {
    this.channel = channel
    channel.addEventListener('open', this.refresh)
    this.refresh()
  }

  note(message: string) {
    if (this.snapshot.closed) return
    this.addEvent(message)
    this.publish(this.snapshot)
  }

  private addEvent(message: string) {
    const { events } = this.snapshot
    this.snapshot = { ...this.snapshot, events: [...events.slice(-59), { at: Date.now(), message }] }
  }

  private readStates() {
    return {
      gathering: this.pc.iceGatheringState, ice: this.pc.iceConnectionState,
      peer: this.pc.connectionState, channel: this.channel?.readyState ?? '未创建',
    }
  }

  private signaledCandidates() {
    return [
      ...sdpCandidates(this.pc.localDescription?.sdp, 'local'),
      ...sdpCandidates(this.pc.remoteDescription?.sdp, 'remote'),
    ]
  }

  private refreshSignaledCandidates() {
    return sortCandidates(mergeCandidates(this.snapshot.candidates, this.signaledCandidates()).values())
  }

  private recordStates(states: Diagnostics['states']) {
    const names = { gathering: '收集候选', ice: 'ICE 检查', peer: '设备连接', channel: '数据通道' }
    for (const key of Object.keys(names) as (keyof typeof names)[]) {
      if (states[key] !== this.snapshot.states[key]) this.addEvent(`${names[key]} · ${states[key]}`)
    }
    this.snapshot = { ...this.snapshot, states }
  }

  refresh = () => {
    if (this.snapshot.closed) return
    this.recordStates(this.readStates())
    const transport = this.pc.sctp?.transport.iceTransport
    if (transport && this.iceTransport !== transport) {
      this.iceTransport?.removeEventListener('selectedcandidatepairchange', this.refresh)
      this.iceTransport = transport
      transport.addEventListener('selectedcandidatepairchange', this.refresh)
    }
    if (this.pc.remoteDescription && !this.timer) this.timer = setInterval(this.refresh, interval)
    void this.sample()
  }

  private async sample() {
    if (this.reading) return
    this.reading = true
    let records: RTCStats[] = []
    let statsUnavailable = false
    try { records = [...(await this.pc.getStats()).values()] }
    catch { statsUnavailable = true }
    finally { this.reading = false }
    if (this.snapshot.closed) return
    if (statsUnavailable && this.hasSampledStats) {
      this.snapshot = { ...this.snapshot, statsUnavailable, candidates: this.refreshSignaledCandidates() }
      this.publish(this.snapshot)
      return
    }
    this.hasSampledStats = !statsUnavailable

    const at = Date.now()
    const reported: Candidate[] = []
    for (const item of records as CandidateStats[]) {
      if (item.type !== 'local-candidate' && item.type !== 'remote-candidate') continue
      const address = item.address || item.ip || undefined
      reported.push({
        id: item.id, side: item.type === 'local-candidate' ? 'local' : 'remote',
        type: item.candidateType, protocol: item.protocol, address, mdnsName: mdnsName(address),
        port: item.port, priority: item.priority, server: serverName(item.url), relayProtocol: item.relayProtocol,
      })
    }
    const candidates = mergeCandidates(reported, this.signaledCandidates())

    const transports = records.filter((item): item is TransportStats => item.type === 'transport')
    const transport = transports.find(item => item.selectedCandidatePairId) ?? transports[0]
    const iceRole = transport?.iceRole ?? this.iceTransport?.role
    const pairStats = records.filter((item): item is PairStats => item.type === 'candidate-pair')
    const pairs = pairStats.map(item => {
      const local = candidates.get(item.localCandidateId)
      const remote = candidates.get(item.remoteCandidateId)
      return {
        id: item.id, local, remote, state: item.state, nominated: item.nominated,
        priority: pairPriority(local, remote, iceRole), rtt: item.currentRoundTripTime,
        checksSent: item.requestsSent, responses: item.responsesReceived,
      }
    })
    const nativePair = this.iceTransport?.getSelectedCandidatePair?.()
    const nativeLocal = nativePair?.local && parseCandidate(nativePair.local.candidate, 'local')
    const nativeRemote = nativePair?.remote && parseCandidate(nativePair.remote.candidate, 'remote')
    const local = nativeLocal && (matchingCandidate(nativeLocal, [...candidates.values()]) ?? nativeLocal)
    const remote = nativeRemote && (matchingCandidate(nativeRemote, [...candidates.values()]) ?? nativeRemote)
    const legacyId = pairStats.find(item => item.selected)?.id
    const selectedId = transport?.selectedCandidatePairId ?? legacyId
    const statsPair = pairs.find(item => selectedId ? item.id === selectedId :
      local && remote && item.local?.id === local.id && item.remote?.id === remote.id)
    const selected = statsPair ? { ...statsPair, local: statsPair.local ?? local, remote: statsPair.remote ?? remote } :
      local && remote ? { id: selectedId ?? `${local.id}|${remote.id}`, local, remote, priority: pairPriority(local, remote, iceRole) } : undefined
    if (local) candidates.set(local.id, local)
    if (remote) candidates.set(remote.id, remote)

    const last = this.snapshot
    if (selected && last.selected?.id !== selected.id) {
      const kind = connectionKind(selected)
      this.addEvent(`${last.selected ? '切换路径' : '选中路径'}${kind ? ` · ${kind}` : ''} · ${endpoint(selected.local)} → ${endpoint(selected.remote)}`)
    } else if (last.selected && !selected && !statsUnavailable) {
      this.addEvent('浏览器暂未报告选中路径')
    }

    const measured = pairStats.find(item => item.id === selected?.id)
    const previous = this.previousTraffic
    if (measured && (!previous || previous.id !== measured.id || at - previous.at >= interval - 100)) {
      const { id, bytesSent: sent, bytesReceived: received } = measured
      this.previousTraffic = { id, at, sent, received }
      const elapsed = at - (previous?.at ?? at)
      this.snapshot = {
        ...this.snapshot, sent, received, sampled: at,
        sendRate: rate(sent, previous?.id === id ? previous.sent : undefined, elapsed),
        receiveRate: rate(received, previous?.id === id ? previous.received : undefined, elapsed),
      }
    } else if (!measured) {
      this.previousTraffic = undefined
      this.snapshot = { ...this.snapshot, sent: undefined, received: undefined, sendRate: undefined, receiveRate: undefined, sampled: at }
    }
    this.snapshot = {
      ...this.snapshot, statsUnavailable, selected, pairs, iceRole, dtlsState: transport?.dtlsState,
      candidates: sortCandidates(candidates.values()),
      buffered: this.channel?.bufferedAmount,
    }
    if (selected) {
      const { sampled, sent, received, sendRate, receiveRate, buffered } = this.snapshot
      this.lastPath = { selected, sampled, sent, received, sendRate, receiveRate, buffered }
    }
    this.publish(this.snapshot)
  }

  finish(reason: string, failureStage?: FailureStage) {
    if (!this.snapshot.closed) {
      clearInterval(this.timer)
      this.iceTransport?.removeEventListener('selectedcandidatepairchange', this.refresh)
      this.recordStates(this.readStates())
      // Some SDP parser errors echo the invalid input line.
      this.addEvent(reason.replace(/a=ice-(?:pwd|ufrag):\S+/gi, 'ICE 凭据已隐藏'))
      const candidates = this.refreshSignaledCandidates()
      this.snapshot = { ...this.snapshot, ...this.lastPath, candidates, failureStage, closed: true }
    }
    return this.snapshot
  }
}
