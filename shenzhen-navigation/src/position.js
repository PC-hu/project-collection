import { createFixFilter } from './guidance.js'

const options = { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
const messages = {
  1: '未获定位权限，请在浏览器设置中允许定位',
  2: '暂时无法获取位置，请检查 GPS 信号',
  3: '定位超时，请移至开阔处重试',
}

export const locationPoint = fix => [fix.coords.longitude, fix.coords.latitude]

export function available() {
  if (!isSecureContext || !navigator.geolocation) {
    throw new Error('定位需要 HTTPS 或 localhost，且浏览器须支持定位')
  }
}

export function current() {
  available()
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, e => reject(new Error(messages[e.code])), options)
  })
}

// Keep one active watch. Ignore callbacks already queued before stop/resume.
export function watch(mode, onFix, onError) {
  available()
  let id, generation = 0
  const accept = createFixFilter(mode)
  function clear() {
    generation++
    if (id != null) navigator.geolocation.clearWatch(id)
    id = null
  }
  function resume() {
    clear()
    if (document.hidden) return
    const current = generation
    id = navigator.geolocation.watchPosition(fix => {
      if (generation !== current) return
      if (accept(fix)) onFix(fix)
      else if (fix.coords.accuracy > 60) onError('定位精度较低，等待更准的位置', false)
    }, error => {
      if (generation === current) onError(messages[error.code], error.code === 1)
    }, options)
  }
  resume()
  document.addEventListener('visibilitychange', resume)
  return () => {
    clear()
    document.removeEventListener('visibilitychange', resume)
  }
}
