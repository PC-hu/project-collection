import { useEffect, useRef, useState } from 'react'
import type { Diagnostics } from './diagnostics'
import { FileTransfers, type FileActivity } from './files'
import { decodeSignal, encodeSignal } from './offline'
import { Peer } from './peer'
import { MAX_TEXT, readPacket } from './protocol'
import { HttpSignaling, ROOM_TTL, SignalingError, isRoom, normalizeRoom, roomCode, sleep, token, type Host } from './signaling'

export type TextActivity = { id: string; direction: 'sent' | 'received'; text: string }
export type Activity = (TextActivity | FileActivity) & { time: number }
type Plan = { mode: 'online'; role: 'host' | 'guest'; host: Host } | { mode: 'offline'; role: 'host' | 'guest' }
type Stage = 'idle' | 'preparing' | 'waiting' | 'connecting' | 'confirming' | 'connected' | 'recovering' | 'lost'
type View = {
  stage: Stage; plan?: Plan; code?: string; confirmed?: boolean; error?: string;
  diagnostics?: Diagnostics; outgoingSignal?: string; expires?: number;
}
type Session = { peer: Peer; controller: AbortController; files: FileTransfers; plan: Plan; id?: string }
const signaling = new HttpSignaling(`${import.meta.env.BASE_URL}api/rooms`)

export function roomFrom(value: string) {
  const text = value.trim()
  if (text.includes('#')) {
    const params = new URLSearchParams(text.slice(text.indexOf('#') + 1))
    return normalizeRoom(params.get('room') ?? '')
  }
  return normalizeRoom(text)
}

export function useTransfer() {
  const [view, setView] = useState<View>({ stage: 'idle' })
  const [activity, setActivity] = useState<Activity[]>([])
  const current = useRef<Session | undefined>(undefined)
  const lastPlan = useRef<Plan | undefined>(undefined)

  function stop(reason: string, notify = false) {
    const session = current.current
    if (!session) return
    current.current = undefined
    session.controller.abort()
    session.files.close(reason)
    return session.peer.close(notify, reason)
  }

  useEffect(() => () => { stop('页面已关闭。') }, [])

  function add(item: FileActivity | TextActivity) {
    setActivity(previous => {
      const index = previous.findIndex(row => row.id === item.id && row.direction === item.direction)
      if (index === -1) return [{ ...item, time: Date.now() }, ...previous]
      return previous.map((row, i) => i === index ? { ...item, time: row.time } : row)
    })
  }

  function lose(plan: Plan, message: string) {
    const diagnostics = stop(message)
    setView({ stage: 'lost', plan, error: message, diagnostics })
  }

  function create(plan: Plan) {
    stop('连接已重置。')
    lastPlan.current = plan
    setView({ stage: 'preparing', plan })
    const controller = new AbortController()
    const update = (patch: Partial<View>) => {
      if (!controller.signal.aborted) setView(previous => ({ ...previous, ...patch }))
    }
    let ready = false
    const peer = new Peer({
      open: code => {
        peer.note('数据通道已打开，等待双方核对验证码')
        update({ stage: 'confirming', code })
      },
      ready: () => {
        ready = true
        peer.note('双方已确认，可以传输')
        update({ stage: 'connected', outgoingSignal: undefined, expires: undefined })
      },
      state: state => {
        peer.note(state === 'recovering' ? '连接暂时中断，等待恢复' : '连接已恢复')
        update({ stage: state === 'recovering' ? 'recovering' : ready ? 'connected' : 'confirming' })
      },
      diagnostics: diagnostics => update({ diagnostics }),
      end: message => { if (!controller.signal.aborted) lose(plan, message) },
      message: data => {
        if (typeof data !== 'string') { files.receive(data); return }
        const packet = readPacket(data)
        if (packet?.type === 'text') add({ id: packet.id, text: packet.text, direction: 'received' })
        else if (packet) files.handle(packet)
      },
    }, plan.mode === 'offline')
    const files = new FileTransfers(peer, add)
    const session: Session = { plan, peer, files, controller }
    current.current = session
    return session
  }

  function patch(session: Session, updates: Partial<View>) {
    if (current.current === session) setView(previous => ({ ...previous, ...updates }))
  }

  async function run(plan: Plan, work: (session: Session, signal: AbortSignal) => Promise<void>) {
    let session: Session | undefined
    try {
      session = create(plan)
      await work(session, session.controller.signal)
    } catch (error) {
      if (!session || current.current === session) lose(plan, error instanceof Error ? error.message : '连接建立失败，请重试。')
    }
  }

  function startHost(host = { room: roomCode(), key: token() }) {
    return run({ mode: 'online', role: 'host', host }, async (session, signal) => {
      const generation = token()
      const sdp = await session.peer.offer(signal)
      session.peer.note('正在上传房间邀请')
      await signaling.create(host, { generation, sdp }, signal)
      session.peer.note('房间已创建，等待对端回复')
      const expires = Date.now() + ROOM_TTL * 1000
      patch(session, { stage: 'waiting', expires })
      const deadline = AbortSignal.timeout(ROOM_TTL * 1000)
      let answer: string
      try { answer = await signaling.waitForAnswer(host, generation, AbortSignal.any([signal, deadline])) }
      catch (error) {
        if (deadline.aborted && !signal.aborted) throw new Error('房间已过期，请重新连接以生成邀请。')
        throw error
      }
      session.peer.note('已收到对端回复，正在应用候选')
      patch(session, { stage: 'connecting', expires: undefined })
      await session.peer.acceptAnswer(answer)
      session.peer.startTimeout()
    })
  }

  function joinRoom(value: string, retry = false) {
    const room = roomFrom(value)
    if (!isRoom(room)) {
      setView(previous => ({ ...previous, error: '请输入 10 位房间码或粘贴邀请链接。' }))
      return
    }
    const host = { room, key: token() }
    return run({ mode: 'online', role: 'guest', host }, async (session, signal) => {
      patch(session, { stage: 'connecting' })
      session.peer.note('正在读取房间邀请')
      let offer
      const deadline = Date.now() + (retry ? 25_000 : 0)
      while (!offer) {
        try { offer = await signaling.readOffer(room, signal) }
        catch (error) {
          if (!(error instanceof SignalingError) || ![404, 409, 410].includes(error.status) || Date.now() >= deadline) throw error
          await sleep(1500, signal)
        }
      }
      session.peer.note('已收到房间邀请，正在生成回复')
      const sdp = await session.peer.answer(offer.sdp, signal)
      session.peer.note('正在上传配对回复')
      await signaling.answer(host, { sdp, generation: offer.generation }, signal)
      session.peer.note('配对回复已上传')
      session.peer.startTimeout()
    })
  }

  function startOffline() {
    return run({ mode: 'offline', role: 'host' }, async (session, signal) => {
      const id = session.id = token()
      const sdp = await session.peer.offer(signal)
      session.peer.note('已生成离线邀请，等待导入回复')
      patch(session, { stage: 'waiting', outgoingSignal: encodeSignal({ id, type: 'offer', sdp }) })
    })
  }

  async function importSignal(value: string) {
    const session = current.current
    try {
      const incoming = decodeSignal(value)
      if (session?.plan.mode === 'offline' && session.plan.role === 'host' && session.id) {
        if (incoming.type !== 'answer' || incoming.id !== session.id) throw new Error('请导入本次配对对应的回复信令。')
        patch(session, { stage: 'connecting', error: undefined, outgoingSignal: undefined })
        try {
          session.peer.note('已导入离线回复，正在应用候选')
          await session.peer.acceptAnswer(incoming.sdp)
          session.peer.startTimeout()
        } catch {
          if (current.current === session) lose(session.plan, '无法应用回复信令，请重新生成配对码。')
        }
        return
      }
      if (incoming.type !== 'offer') throw new Error('请导入发起设备生成的邀请信令。')
      await run({ mode: 'offline', role: 'guest' }, async (next, signal) => {
        next.peer.note('已导入离线邀请，正在生成回复')
        const sdp = await next.peer.answer(incoming.sdp, signal)
        next.peer.note('已生成离线回复，等待对端导入')
        patch(next, { stage: 'waiting', outgoingSignal: encodeSignal({ id: incoming.id, type: 'answer', sdp }) })
      })
    } catch (error) {
      setView(previous => ({ ...previous, error: error instanceof Error ? error.message : '离线配对失败。' }))
    }
  }

  function confirm() {
    if (!current.current) return
    try {
      current.current.peer.note('本机已确认验证码')
      current.current.peer.confirm()
      patch(current.current, { confirmed: true })
    } catch (error) {
      if (current.current) lose(current.current.plan, error instanceof Error ? error.message : '连接已断开。')
    }
  }

  function reconnect() {
    const plan = lastPlan.current
    if (plan?.mode === 'online' && plan.role === 'host') void startHost(plan.host)
    else if (plan?.mode === 'online') void joinRoom(plan.host.room, true)
    else if (plan?.role === 'host') void startOffline()
    else setView({ stage: 'idle' })
  }

  function disconnect() {
    const diagnostics = stop('已断开设备连接。', true)
    lastPlan.current = undefined
    setView({ stage: 'idle', diagnostics })
  }

  function sendText(text: string) {
    const trimmed = text.trim()
    if (view.stage !== 'connected' || !current.current || !trimmed || text.length > MAX_TEXT) return false
    const id = token()
    try {
      current.current.peer.send(JSON.stringify({ type: 'text', id, text }))
      add({ id, text, direction: 'sent' })
      return true
    } catch {
      lose(current.current.plan, '发送失败，设备连接已断开。')
      return false
    }
  }

  return {
    view, activity, startHost: () => startHost(), joinRoom, startOffline, importSignal, confirm, reconnect, disconnect, sendText,
    sendFiles: (files: File[]) => { if (view.stage === 'connected') current.current?.files.enqueue(files) },
    acceptFile: (id: string, save: boolean) => current.current?.files.accept(id, save),
    declineFile: (id: string) => current.current?.files.decline(id),
  }
}

export type Transfer = ReturnType<typeof useTransfer>
