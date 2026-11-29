import { Redis } from '@upstash/redis'
import { isRoom, MAX_SDP, ROOM_TTL, tokenPattern, type Action } from '../src/lib/signaling.js'

type Result = { status: number; sdp?: string; generation?: string }
type Room = { key: string; offer: string; generation: string; guest?: string; answer?: string; expires: number }
type Store = (action: Action) => Promise<Result>

const script = `
local key = KEYS[1]
local action, token, id, sdp, ttl = unpack(ARGV)
local host = redis.call('HGET', key, 'host')
if action == 'create' then
  if host and host ~= token then return {409} end
  if host and redis.call('HGET', key, 'id') == id then return {200} end
  redis.call('HSET', key, 'host', token, 'id', id, 'offer', sdp)
  redis.call('HDEL', key, 'answer', 'guest')
  redis.call('EXPIRE', key, ttl)
  return {200}
end
if not host then return {404} end
if action == 'offer' then
  if redis.call('HEXISTS', key, 'guest') == 1 then return {409} end
  return {200, redis.call('HGET', key, 'offer'), redis.call('HGET', key, 'id')}
end
if action == 'poll' and host ~= token then return {403} end
if redis.call('HGET', key, 'id') ~= id then return {410} end
if action == 'answer' then
  local guest = redis.call('HGET', key, 'guest')
  if guest then
    if guest == token and redis.call('HGET', key, 'answer') == sdp then return {200} end
    return {409}
  end
  redis.call('HSET', key, 'guest', token, 'answer', sdp)
  return {200}
end
return {200, redis.call('HGET', key, 'answer') or ''}
`

function redisStore(redis: Redis): Store {
  return async action => {
    const [status, sdp, generation] = await redis.eval<unknown[], [number, string?, string?]>(script,
      [`p2p:room:${action.room}`], [action.action, 'key' in action ? action.key : '',
        'generation' in action ? action.generation : '', 'sdp' in action ? action.sdp : '', ROOM_TTL],
    )
    return { status, sdp, generation }
  }
}

function memoryStore(): Store {
  const rooms = new Map<string, Room>()
  return async action => {
    const now = Date.now()
    for (const [key, room] of rooms) if (room.expires <= now) rooms.delete(key)
    const room = rooms.get(action.room)
    if (action.action === 'create') {
      if (room && room.key !== action.key) return { status: 409 }
      if (room?.generation !== action.generation) {
        rooms.set(action.room, { key: action.key, offer: action.sdp, generation: action.generation, expires: now + ROOM_TTL * 1000 })
      }
      return { status: 200 }
    }
    if (!room) return { status: 404 }
    if (action.action === 'offer') return room.guest ? { status: 409 } : { status: 200, sdp: room.offer, generation: room.generation }
    if (action.action === 'poll' && room.key !== action.key) return { status: 403 }
    if (room.generation !== action.generation) return { status: 410 }
    if (action.action === 'poll') return { status: 200, sdp: room.answer }
    if (room.guest && (room.guest !== action.key || room.answer !== action.sdp)) return { status: 409 }
    room.guest = action.key
    room.answer = action.sdp
    return { status: 200 }
  }
}

const rateScript = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], 60) end
return count
`

const errors: Record<number, string> = {
  400: '房间请求格式不正确。', 403: '房间凭证无效。', 404: '房间不存在或已过期，请核对房间码。',
  405: '请求方法不支持。', 409: '房间已有两台设备，请让发起方重新连接。', 410: '房间已更新，请重新加入。',
  413: '信令数据过大。', 429: '房间请求过于频繁，请稍后再试。', 503: '房间服务暂时不可用，可使用离线配对。',
}

export const reply = (status: number, data: object = {}) => Response.json(
  status === 200 ? data : { error: errors[status] },
  { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } },
)

function validate(value: unknown): value is Action {
  if (!value || typeof value !== 'object') return false
  const { action, room, key, generation, sdp } = value as Record<string, unknown>
  if (typeof room !== 'string' || !isRoom(room)) return false
  if (action === 'offer') return true
  if (typeof key !== 'string' || !tokenPattern.test(key) || typeof generation !== 'string' || !tokenPattern.test(generation)) return false
  if (action === 'poll') return true
  return (action === 'create' || action === 'answer') && typeof sdp === 'string' &&
    sdp.length <= MAX_SDP && sdp.startsWith('v=0') && /(?:^|\n)m=application /.test(sdp)
}

export function createRoomHandler(redis?: Redis) {
  const store = redis ? redisStore(redis) : memoryStore()
  const counters = new Map<string, number>()
  let activeMinute = 0
  return async (request: Request, ip: string) => {
    if (request.method !== 'POST') return reply(405)
    if (!request.headers.get('content-type')?.startsWith('application/json')) return reply(400)
    const maxBody = 32_768
    if (Number(request.headers.get('content-length')) > maxBody) return reply(413)
    let action: unknown
    try {
      const body = await request.text()
      if (body.length > maxBody) return reply(413)
      action = JSON.parse(body)
    } catch { return reply(400) }
    if (!validate(action)) return reply(400)
    try {
      const minute = Math.floor(Date.now() / 60_000)
      const group = action.action === 'poll' ? 'poll' : 'write'
      const key = `p2p:rate:${minute}:${ip}:${group}`
      if (minute !== activeMinute) {
        activeMinute = minute
        counters.clear()
      }
      const count = redis ? await redis.eval<[], number>(rateScript, [key], []) : (counters.get(key) ?? 0) + 1
      if (!redis) counters.set(key, count)
      if (count > (action.action === 'poll' ? 400 : 36)) return reply(429)
      const { status, sdp, generation } = await store(action)
      return reply(status, { sdp, generation })
    } catch {
      return reply(503)
    }
  }
}
