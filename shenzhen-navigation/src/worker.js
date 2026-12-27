import { Router } from './engine/index.js'
import { local } from './store.js'

let router

async function load(bytes) {
  const data = new Uint8Array(bytes)
  // Some servers already return the decompressed response.
  const buffer = data[0] === 0x1f && data[1] === 0x8b
    ? await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : bytes
  return new Router(buffer)
}

async function init(url) {
  const cached = await local('base').catch(() => null)
  if (cached?.version === __GRAPH__) {
    try {
      router = await load(cached.bytes)
      return
    } catch { /* replace corrupt cache */ }
  }
  const response = await fetch(url)
  if (!response.ok) throw new Error('无法下载深圳路网')
  const bytes = await response.arrayBuffer()
  router = await load(bytes)
  await local('base', { version: __GRAPH__, bytes }).catch(() => {})
}

function overlays(edits, mode) {
  return edits.map(edit => {
    if (edit.type !== 'virtual') {
      const item = router.get(edit.type, edit.id)
      if (!item) throw new Error('找不到对应道路或节点')
      return item
    }
    const line = router.virtual(edit.from, edit.to, mode)
    if (!line) throw new Error('无法连接两端，请在地图上选择不同的两点')
    return line
  })
}

const actions = {
  init, overlays,
  segment: id => router.get('road', id),
  search: query => router.search(query),
  pick: (point, type) => router.pick(point, type),
  nodes: bounds => router.nodes(bounds),
  route: request => ({
    route: router.route(request),
    original: request.edits.length ? router.route({ ...request, edits: [] }) : null,
  }),
}

self.onmessage = async ({ data: { id, type, args } }) => {
  try {
    const value = await actions[type](...args)
    self.postMessage({ id, value })
  } catch (error) {
    self.postMessage({ id, error: error.message })
  }
}
