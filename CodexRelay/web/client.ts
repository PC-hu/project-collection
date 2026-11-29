import { useEffect, useState } from 'react'
import { speedHistoryLimit } from '../shared/protocol.js'
import type { LiveEvent, Snapshot } from '../shared/protocol.js'

const backendUnavailable = '无法连接本地后端。请用 Node.js 22.13 或更高版本运行 npm run dev，并查看 server 日志。'

export async function api<T>(path: string, body?: object): Promise<T> {
  let response: Response
  let text: string
  try {
    response = await fetch(path, body && {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    text = await response.text()
  } catch {
    throw new Error(backendUnavailable)
  }
  let result: unknown
  try { result = JSON.parse(text) } catch {
    if (response.status >= 500) throw new Error(backendUnavailable)
    throw new Error(`本地后端返回了无效响应（HTTP ${response.status}）。`)
  }
  if (!response.ok) {
    const message = result && typeof result === 'object' && 'message' in result ? result.message : undefined
    throw new Error(typeof message === 'string' && message ? message : `本地请求失败（HTTP ${response.status}）。`)
  }
  return result as T
}

function applyEvent(snapshot: Snapshot | undefined, event: LiveEvent): Snapshot | undefined {
  if (event.type === 'snapshot') return event.data
  if (!snapshot || event.type === 'quota') return snapshot
  if (event.type === 'run') return { ...snapshot, run: event.run }
  const messages = [...snapshot.messages]
  const index = messages.findIndex(message => message.id === (event.type === 'message' ? event.message.id : event.id))
  if (event.type === 'message') {
    if (index < 0) messages.push(event.message)
    else messages[index] = event.message
  } else {
    const previous = messages[index]
    if (!previous?.metrics) return snapshot
    const metrics = { ...previous.metrics }
    const message = { ...previous, metrics }
    if (event.type === 'delta') {
      message.text = event.replace ? event.text : message.text + event.text
      metrics.chars = event.chars
      metrics.firstCharMs = event.firstCharMs
    } else if (event.type === 'speed') {
      metrics.speed = [...metrics.speed, event.point].slice(-speedHistoryLimit)
    } else {
      metrics.usage = event.usage
    }
    messages[index] = message
  }
  return { ...snapshot, messages }
}

export function useLive(id: string | undefined, onEvent: (event: LiveEvent) => void) {
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const [connectedId, setConnectedId] = useState<string>()
  useEffect(() => {
    if (!id) return
    let open = true
    let socket: WebSocket
    let timer: number
    let delay = 300
    function connect() {
      socket = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws/${id}`)
      socket.onopen = () => { if (open) { setConnectedId(id); delay = 300 } }
      socket.onmessage = ({ data }) => {
        if (!open) return
        const event = JSON.parse(data) as LiveEvent
        setSnapshot(previous => applyEvent(previous, event))
        onEvent(event)
      }
      socket.onclose = () => {
        if (!open) return
        setConnectedId(undefined)
        timer = window.setTimeout(connect, delay)
        delay = Math.min(delay * 2, 5000)
      }
    }
    connect()
    return () => {
      open = false
      window.clearTimeout(timer)
      socket.close()
    }
  }, [id, onEvent])
  return { snapshot: id && snapshot?.run.id === id ? snapshot : undefined, connected: !!id && id === connectedId }
}
