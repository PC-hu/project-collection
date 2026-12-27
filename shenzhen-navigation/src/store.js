let opening
function database() {
  return opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('shenzhen-navigation', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('local')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('本地存储被占用'))
  })
}

export async function local(key, value) {
  const db = await database()
  return new Promise((resolve, reject) => {
    const writing = value !== undefined
    const tx = db.transaction('local', writing ? 'readwrite' : 'readonly')
    const store = tx.objectStore('local')
    const request = writing ? store.put(value, key) : store.get(key)
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
  })
}

function isPoint(point) {
  return Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)
    && point[0] >= 113.65 && point[0] <= 115.34 && point[1] >= 22.24 && point[1] <= 23.07
}

// Store only base graph references and the two user-selected coordinates.
// Display geometry and names are always reconstructed from the versioned data.
export function readEdits(backup, graph) {
  if (backup?.format !== 1 || !Array.isArray(backup.edits) || backup.edits.length > 1000)
    throw new Error('路网备份无效或超过 1000 项')
  if (backup.graph !== graph) throw new Error('路网版本不匹配，无法安全恢复')
  const seen = new Set()
  return backup.edits.map(item => {
    const { type, from, to, id } = item ?? {}
    let edit
    if (type === 'virtual' && isPoint(from) && isPoint(to) && String(from) !== String(to)) {
      edit = { type, from, to }
    } else if (['road', 'node'].includes(type) && Number.isSafeInteger(id) && id >= 0) {
      edit = { type, id }
    } else throw new Error('路网修改格式有误')
    const key = type === 'virtual' ? [String(from), String(to)].sort().join('/') : type + id
    if (seen.has(key)) throw new Error('路网中已有相同修改')
    seen.add(key)
    return edit
  })
}
