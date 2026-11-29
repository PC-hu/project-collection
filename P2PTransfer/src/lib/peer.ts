import { sha256 } from '@noble/hashes/sha256'
import { ConnectionDiagnostics, type ConnectionContext, type Diagnostics, type FailureStage } from './diagnostics'
import { sleep } from './signaling'

type PeerEvents = {
  open: (code: string) => void
  ready: () => void
  state: (state: 'recovering' | 'restored') => void
  diagnostics: (value: Diagnostics) => void
  end: (message: string) => void
  message: (data: string | ArrayBuffer) => void
}

const offlineFailureMessages: Record<FailureStage, string> = {
  candidates: '未找到本机可用的网络地址。请检查 Wi-Fi 和浏览器网络设置。',
  signaling: '离线信令交换未完成。请重新交换邀请和回复。',
  ice: '未能建立局域网连接。请确认发起端已导入回复，并检查 Wi-Fi 是否允许两台设备互访。',
  'data-channel': '局域网已连通，但数据通道未能打开。请重新配对。',
  verification: '无法计算配对验证码。请重新配对。',
  disconnected: '设备连接已中断。请检查两台设备的 Wi-Fi 后重新配对。',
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
  private diagnostics: ConnectionDiagnostics
  private channel?: RTCDataChannel
  private closed = false
  private localConfirmed = false
  private remoteConfirmed = false
  private restoring = false
  private ready = false
  private opened = false
  private gatheringCandidates = false
  private timeout?: ReturnType<typeof setTimeout>
  private monitor?: ReturnType<typeof setInterval>
  private responseAt = 0
  private tickAt = 0

  constructor(private events: PeerEvents, private context: ConnectionContext) {
    if (!globalThis.RTCPeerConnection || !globalThis.isSecureContext) throw new Error('请在支持 WebRTC 的浏览器中通过 HTTPS 打开此页面。')
    this.pc = new RTCPeerConnection({ iceServers: context.mode === 'offline' ? [] : iceServers(), iceTransportPolicy: 'all' })
    this.diagnostics = new ConnectionDiagnostics(this.pc, context, events.diagnostics)
    this.pc.ondatachannel = event => {
      if (!this.channel && event.channel.label === 'direct-v1') this.attach(event.channel)
      else event.channel.close()
    }
    this.pc.onconnectionstatechange = () => this.updateState()
    this.pc.oniceconnectionstatechange = () => this.updateState()
  }

  async offer(signal: AbortSignal) {
    this.gatheringCandidates = true
    this.attach(this.pc.createDataChannel('direct-v1', { ordered: true }))
    await this.pc.setLocalDescription(await this.pc.createOffer())
    return this.gather(signal)
  }

  async answer(sdp: string, signal: AbortSignal) {
    await this.pc.setRemoteDescription({ type: 'offer', sdp })
    this.diagnostics.refresh()
    this.gatheringCandidates = true
    await this.pc.setLocalDescription(await this.pc.createAnswer())
    this.onChannelOpen()
    return this.gather(signal)
  }

  async acceptAnswer(sdp: string) {
    await this.pc.setRemoteDescription({ type: 'answer', sdp })
    this.diagnostics.refresh()
    this.onChannelOpen()
  }

  private async gather(signal: AbortSignal) {
    for (let elapsed = 0; this.pc.iceGatheringState !== 'complete' && elapsed < 6500; elapsed += 100) {
      await sleep(100, signal)
    }
    signal.throwIfAborted()
    const sdp = this.pc.localDescription?.sdp
    if (!sdp || !/^a=candidate:/m.test(sdp)) {
      throw new Error(this.context.mode === 'offline' ? offlineFailureMessages.candidates : '未找到可用的网络地址。请检查 Wi-Fi 或切换网络。')
    }
    this.gatheringCandidates = false
    if (this.pc.iceGatheringState !== 'complete') this.note('已达到候选收集等待上限，使用当前收集到的候选')
    this.diagnostics.refresh()
    return sdp
  }

  note(message: string) { this.diagnostics.note(message) }

  startTimeout() {
    if (this.opened || this.closed) return
    clearTimeout(this.timeout)
    this.timeout = setTimeout(() => this.failConnection('建立连接超时。请检查两台设备的网络后重试。'), 32_000)
  }

  private onChannelOpen = () => {
    if (this.opened || this.closed || this.channel?.readyState !== 'open') return
    const local = this.pc.localDescription
    const remote = this.pc.remoteDescription
    // The channel can open before the offerer has applied the reply SDP.
    if (!local || !remote) return
    this.opened = true
    clearTimeout(this.timeout)
    this.responseAt = this.tickAt = Date.now()
    try { this.events.open(verificationCode(local.sdp, remote.sdp)) }
    catch { this.failConnection('无法计算配对验证码。', 'verification'); return }
    this.monitor = setInterval(() => this.checkPeer(), 5000)
  }

  private attach(channel: RTCDataChannel) {
    this.channel = channel
    channel.binaryType = 'arraybuffer'
    channel.bufferedAmountLowThreshold = 256 * 1024
    this.diagnostics.attach(channel)
    channel.onopen = this.onChannelOpen
    channel.onclose = () => this.failConnection('设备连接已断开。')
    channel.onerror = () => this.failConnection('数据通道发生异常，连接已断开。')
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
    this.onChannelOpen()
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
      this.failConnection('设备间连接中断，点击重新连接后重试。')
    } else if (this.opened && (connection === 'disconnected' || ice === 'disconnected') && !this.restoring) {
      this.restoring = true
      this.events.state('recovering')
      this.timeout = setTimeout(() => this.failConnection('连接未能恢复，请重新连接。'), 20_000)
    } else if (this.restoring && connection === 'connected' && ['connected', 'completed'].includes(ice)) {
      this.restoring = false
      this.responseAt = Date.now()
      clearTimeout(this.timeout)
      this.events.state('restored')
    }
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

  failureStage(): FailureStage {
    if (this.opened) return 'disconnected'
    const ice = this.pc.iceConnectionState
    if (ice === 'connected' || ice === 'completed') return 'data-channel'
    if (this.gatheringCandidates) return 'candidates'
    if (this.pc.localDescription && this.pc.remoteDescription) return 'ice'
    return 'signaling'
  }

  private failConnection(message: string, stage = this.failureStage()) {
    this.fail(this.context.mode === 'offline' ? offlineFailureMessages[stage] : message, stage)
  }

  private fail(message: string, stage = this.failureStage()) {
    if (this.closed) return
    this.close(false, message, stage)
    this.events.end(message)
  }

  close(notify: boolean, reason: string, failureStage?: FailureStage) {
    if (this.closed) return this.diagnostics.finish(reason)
    this.closed = true
    clearTimeout(this.timeout)
    clearInterval(this.monitor)
    if (notify && this.channel?.readyState === 'open') {
      try { this.send('@bye') } catch { /* The channel is closing. */ }
    }
    // Keep the last states and measurements for diagnosis after disconnection.
    const diagnostics = this.diagnostics.finish(reason, failureStage)
    this.channel?.close()
    this.pc.close()
    return diagnostics
  }
}
