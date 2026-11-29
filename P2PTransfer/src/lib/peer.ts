import { sha256 } from '@noble/hashes/sha256'
import { sleep } from './signaling'

export type ConnectionKind = '局域网直连' | '公网直连' | 'TURN 中继' | '正在检测'
type PeerEvents = {
  open: (code: string) => void
  ready: () => void
  state: (state: 'recovering' | 'restored') => void
  kind: (kind: ConnectionKind) => void
  end: (message: string) => void
  message: (data: string | ArrayBuffer) => void
}

function iceServers(): RTCIceServer[] {
  const value = import.meta.env.VITE_ICE_SERVERS
  if (!value) return [{ urls: 'stun:stun.l.google.com:19302' }]
  try {
    const list: unknown = JSON.parse(value)
    if (!Array.isArray(list)) throw new Error()
    return list as RTCIceServer[]
  } catch { throw new Error('ICE 服务器配置无效。') }
}

function verificationCode(local: string, remote: string) {
  const fingerprints = [local, remote].map(sdp => {
    const lines = sdp.match(/^a=fingerprint:[\da-z-]+ [\da-f:]+/gim)
    if (!lines?.length) throw new Error('未找到设备加密指纹。')
    return [...new Set(lines)].sort().join('\n')
  })
  const hash = sha256(new TextEncoder().encode(fingerprints.sort().join('\n\n')))
  return String(new DataView(hash.buffer).getUint32(0) % 1_000_000).padStart(6, '0')
}

export class Peer {
  private pc: RTCPeerConnection
  private channel?: RTCDataChannel
  private closed = false
  private localConfirmed = false
  private remoteConfirmed = false
  private restoring = false
  private ready = false
  private opened = false
  private timeout?: ReturnType<typeof setTimeout>
  private monitor?: ReturnType<typeof setInterval>
  private responseAt = 0
  private tickAt = 0

  constructor(private events: PeerEvents, offline: boolean) {
    if (!globalThis.RTCPeerConnection || !globalThis.isSecureContext) throw new Error('请在支持 WebRTC 的浏览器中通过 HTTPS 打开此页面。')
    this.pc = new RTCPeerConnection({ iceServers: offline ? [] : iceServers(), iceTransportPolicy: 'all' })
    this.pc.ondatachannel = event => {
      if (!this.channel && event.channel.label === 'direct-v1') this.attach(event.channel)
      else event.channel.close()
    }
    this.pc.onconnectionstatechange = () => this.updateState()
    this.pc.oniceconnectionstatechange = () => this.updateState()
  }

  async offer(signal: AbortSignal) {
    this.attach(this.pc.createDataChannel('direct-v1', { ordered: true }))
    await this.pc.setLocalDescription(await this.pc.createOffer())
    return this.gather(signal)
  }

  async answer(sdp: string, signal: AbortSignal) {
    await this.pc.setRemoteDescription({ type: 'offer', sdp })
    await this.pc.setLocalDescription(await this.pc.createAnswer())
    return this.gather(signal)
  }

  acceptAnswer(sdp: string) {
    return this.pc.setRemoteDescription({ type: 'answer', sdp })
  }

  private async gather(signal: AbortSignal) {
    for (let elapsed = 0; this.pc.iceGatheringState !== 'complete' && elapsed < 6500; elapsed += 100) {
      await sleep(100, signal)
    }
    signal.throwIfAborted()
    const sdp = this.pc.localDescription?.sdp
    if (!sdp || !/^a=candidate:/m.test(sdp)) throw new Error('未找到可用的网络地址。请检查 Wi-Fi 或切换网络。')
    return sdp
  }

  startTimeout() {
    if (this.opened || this.closed) return
    clearTimeout(this.timeout)
    this.timeout = setTimeout(() => this.fail('建立连接超时。请检查两台设备的网络后重试。'), 32_000)
  }

  private attach(channel: RTCDataChannel) {
    this.channel = channel
    channel.binaryType = 'arraybuffer'
    channel.bufferedAmountLowThreshold = 256 * 1024
    const onOpen = () => {
      if (this.opened || this.closed) return
      this.opened = true
      clearTimeout(this.timeout)
      this.responseAt = this.tickAt = Date.now()
      try { this.events.open(verificationCode(this.pc.localDescription?.sdp ?? '', this.pc.remoteDescription?.sdp ?? '')) }
      catch { this.fail('无法计算配对验证码。'); return }
      void this.inspectPath()
      this.monitor = setInterval(() => this.checkPeer(), 5000)
    }
    channel.onopen = onOpen
    channel.onclose = () => this.fail('设备连接已断开。')
    channel.onerror = () => this.fail('数据通道发生异常，连接已断开。')
    channel.onmessage = ({ data }: MessageEvent<string | ArrayBuffer>) => {
      this.responseAt = Date.now()
      if (data === '@approve') {
        this.remoteConfirmed = true
        this.checkApproval()
      } else if (data === '@bye') {
        this.fail('另一台设备已断开连接。')
      } else if (data === '@ping') {
        this.heartbeat('@pong')
      } else if (data !== '@pong' && this.ready) {
        this.events.message(data)
      }
    }
    if (channel.readyState === 'open') onOpen()
  }

  private checkPeer() {
    const now = Date.now()
    if (now - this.tickAt > 10_000) this.responseAt = now
    this.tickAt = now
    if (now - this.responseAt > 45_000 && document.visibilityState === 'visible') {
      this.fail('另一台设备长时间无响应，连接已断开。')
      return
    }
    if (!this.restoring) this.heartbeat('@ping')
    void this.inspectPath()
  }

  private heartbeat(data: string) {
    if (this.channel?.readyState !== 'open' || this.channel.bufferedAmount >= 256 * 1024) return
    try { this.send(data) } catch { /* Connection events handle channel failures. */ }
  }

  private updateState() {
    if (this.closed) return
    const connection = this.pc.connectionState
    const ice = this.pc.iceConnectionState
    if (connection === 'failed' || ice === 'failed' || connection === 'closed') {
      this.fail('设备间连接中断，点击重新连接后重试。')
    } else if (this.opened && (connection === 'disconnected' || ice === 'disconnected') && !this.restoring) {
      this.restoring = true
      this.events.state('recovering')
      this.timeout = setTimeout(() => this.fail('连接未能恢复，请重新连接。'), 20_000)
    } else if (this.restoring && connection === 'connected' && ['connected', 'completed'].includes(ice)) {
      this.restoring = false
      this.responseAt = Date.now()
      clearTimeout(this.timeout)
      this.events.state('restored')
    }
  }

  private async inspectPath() {
    try {
      const stats = await this.pc.getStats()
      const records = [...stats.values()]
      const transport = records.find(item => item.type === 'transport' && item.selectedCandidatePairId)
      const pair = (transport && stats.get(transport.selectedCandidatePairId)) ?? records.find(item =>
        item.type === 'candidate-pair' && item.state === 'succeeded' && (item.selected || item.nominated),
      )
      if (!pair || this.closed) return
      const local = stats.get(pair.localCandidateId)?.candidateType
      const remote = stats.get(pair.remoteCandidateId)?.candidateType
      if (!local || !remote) return
      this.events.kind(local === 'relay' || remote === 'relay' ? 'TURN 中继' :
        local === 'host' && remote === 'host' ? '局域网直连' : '公网直连')
    } catch { /* A browser may omit candidate statistics. */ }
  }

  confirm() {
    this.send('@approve')
    this.localConfirmed = true
    this.checkApproval()
  }

  private checkApproval() {
    if (!this.ready && this.localConfirmed && this.remoteConfirmed) {
      this.ready = true
      this.events.ready()
    }
  }

  send(data: string | ArrayBuffer) {
    if (this.channel?.readyState !== 'open') throw new Error('设备连接已断开。')
    if (typeof data === 'string') this.channel.send(data)
    else this.channel.send(data)
  }

  async waitForBuffer(signal: AbortSignal) {
    const channel = this.channel
    if (!channel || channel.readyState !== 'open') throw new Error('设备连接已断开。')
    if (channel.bufferedAmount < 512 * 1024) return
    await new Promise<void>((resolve, reject) => {
      signal.throwIfAborted()
      const notify = () => { cleanup(); resolve() }
      const stop = () => { cleanup(); reject(new Error('传输已停止。')) }
      function cleanup() {
        channel?.removeEventListener('bufferedamountlow', notify)
        channel?.removeEventListener('close', stop)
        signal.removeEventListener('abort', stop)
      }
      channel.addEventListener('bufferedamountlow', notify)
      channel.addEventListener('close', stop)
      signal.addEventListener('abort', stop)
      if (channel.bufferedAmount <= channel.bufferedAmountLowThreshold) notify()
    })
  }

  private fail(message: string) {
    if (this.closed) return
    this.close()
    this.events.end(message)
  }

  close(notify = false) {
    if (this.closed) return
    this.closed = true
    clearTimeout(this.timeout)
    clearInterval(this.monitor)
    if (notify && this.channel?.readyState === 'open') {
      try { this.send('@bye') } catch { /* The channel is closing. */ }
    }
    this.channel?.close()
    this.pc.close()
  }
}
