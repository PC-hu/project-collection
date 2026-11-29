import { existsSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import websocket from '@fastify/websocket'
import { z } from 'zod'
import { Orchestrator, RequestError, roundRobin } from './orchestrator.js'
import { CodexRuntime } from './runtime/codex.js'
import { DemoRuntime } from './runtime/demo.js'
import { errorText } from './runtime/runtime.js'
import { defaultDeveloperInstructions, type RuntimeInfo } from '../shared/protocol.js'
import { Store } from './store.js'

const agent = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(40),
  role: z.string().trim().min(1).max(100),
  model: z.string().trim().max(128),
  prompt: z.string().trim().max(8000),
  effort: z.string().trim().max(40).regex(/^[a-z][a-z0-9_-]*$/),
})

const debate = z.object({
  topic: z.string().trim().min(1).max(300),
  rules: z.string().trim().max(8000),
  developerInstructions: z.string().trim().max(8000).default(defaultDeveloperInstructions),
  rounds: z.number().int().positive().safe().nullable(),
  provider: z.enum(['codex', 'demo']),
  quotaFloor: z.number().min(0).max(100),
  agents: z.array(agent).min(2).max(8),
}).refine(config => new Set(config.agents.map(item => item.id)).size === config.agents.length, 'Agent ID 必须唯一')

function validate<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input)
  if (result.success) return result.data
  const issue = result.error.issues[0]
  throw new RequestError(400, `配置无效：${issue.path.join('.') || '输入'}（${issue.message}）`)
}

const dataPath = resolve(process.env.RELAY_DATA_DIR || 'data')
mkdirSync(dataPath, { recursive: true })
const store = new Store(join(dataPath, 'relay.sqlite'))
const runtimeCwd = join(dataPath, 'debate-workspace')
const app = Fastify({ logger: true, bodyLimit: 128 * 1024 })
const relay = new Orchestrator(store, (provider, onQuota) => provider === 'demo' ?
  new DemoRuntime() : new CodexRuntime(runtimeCwd, onQuota), roundRobin)

app.addHook('onRequest', (request, reply, done) => {
  // The app controls a locally authenticated process. Reject remote origins and DNS rebinding.
  const host = request.headers.host ?? ''
  const origin = request.headers.origin
  const validHost = /^(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(host)
  if (!validHost || (origin && origin !== `http://${host}` && origin !== `https://${host}`) ||
    request.headers['sec-fetch-site'] === 'cross-site') {
    void reply.code(403).send({ message: '仅允许本地页面访问' })
    return
  }
  done()
})

app.setErrorHandler<{ statusCode?: number; message: string }>((error, request, reply) => {
  const code = error?.statusCode ?? 500
  if (code >= 500) request.log.error(error)
  void reply.code(code).send({ message: code >= 500 ? '本地服务发生错误' : error?.message })
})

await app.register(websocket, { options: { maxPayload: 2048 } })
app.get('/api/settings', () => ({ config: store.settings() ?? null }))
app.post('/api/settings', request => {
  const config = validate(debate, request.body)
  store.saveSettings(config)
  return config
})
app.get('/api/runs', () => relay.list())
app.post('/api/runs', (request, reply) => reply.code(201).send(relay.create(validate(debate, request.body))))
app.get<{ Params: { id: string } }>('/api/runs/:id', request => relay.get(request.params.id))
app.post<{ Params: { id: string } }>('/api/runs/:id/control', request => {
  const data = validate(z.object({ action: z.enum(['start', 'pause', 'resume', 'interrupt', 'end']) }), request.body)
  return relay.control(request.params.id, data.action)
})
app.post<{ Params: { id: string } }>('/api/runs/:id/messages', (request, reply) => {
  const { text } = validate(z.object({ text: z.string().trim().min(1).max(8000) }), request.body)
  return reply.code(201).send(relay.note(request.params.id, text))
})

let probe: Promise<RuntimeInfo> | undefined
app.get('/api/runtime', () => {
  if (probe) return probe
  const runtime = new CodexRuntime(runtimeCwd, () => {})
  probe = runtime.inspect().catch((error): RuntimeInfo => ({
    auth: 'unavailable', models: [], error: errorText(error),
  })).finally(() => {
    runtime.dispose()
    probe = undefined
  })
  return probe
})

app.get<{ Params: { id: string } }>('/ws/:id', { websocket: true, preValidation: async request => {
  relay.get(request.params.id)
} }, (socket, request) => {
  const unsubscribe = relay.subscribe(request.params.id, event => {
    if (socket.readyState !== 1) return
    if (socket.bufferedAmount > 2 * 1024 * 1024) {
      socket.terminate()
      return
    }
    socket.send(JSON.stringify(event))
  })
  socket.on('error', () => socket.terminate())
  socket.once('close', unsubscribe)
})

const assets = resolve('dist/web')
if (existsSync(join(assets, 'index.html'))) await app.register(fastifyStatic, { root: assets })

app.addHook('onClose', async () => {
  await relay.close()
  store.close()
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close().catch(error => {
    app.log.error(error)
    process.exitCode = 1
  }))
}

try {
  await app.listen({ port: Number(process.env.PORT || 4310), host: '127.0.0.1' })
} catch (error) {
  app.log.error(error)
  await app.close()
  process.exitCode = 1
}
