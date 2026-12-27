const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
let uid = 0
const pending = new Map()
worker.onmessage = ({ data: { id, value, error } }) => {
  const request = pending.get(id)
  if (error) request.reject(new Error(error))
  else request.resolve(value)
  pending.delete(id)
}
worker.onerror = () => {
  for (const { reject } of pending.values()) reject(new Error('无法启动路线计算，请刷新页面'))
  pending.clear()
}
export function ask(type, ...args) {
  const id = ++uid
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    worker.postMessage({ id, type, args })
  })
}
