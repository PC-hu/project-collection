import { Redis } from '@upstash/redis'
import { createRoomHandler, reply } from '../server/rooms.js'

let handle: ReturnType<typeof createRoomHandler> | undefined

export default {
  async fetch(request: Request) {
    const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL
    const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN
    if (!url || !token) return reply(503)
    handle ??= createRoomHandler(new Redis({ url, token, automaticDeserialization: false }))
    const ip = request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim() ?? request.headers.get('x-real-ip') ?? 'unknown'
    return handle(request, ip)
  },
}
