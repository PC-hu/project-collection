export type SavedFile = { disk: true } | { disk: false; download: () => Promise<void> }
export interface FileSink {
  write(chunk: ArrayBuffer): Promise<void>
  finish(): Promise<SavedFile>
  abort(): Promise<void>
}

type Picker = (options: { suggestedName: string }) => Promise<FileSystemFileHandle>
const picker = (globalThis as typeof globalThis & { showSaveFilePicker?: Picker }).showSaveFilePicker
export const canSaveToDisk = Boolean(picker)
const memoryLimit = 16 * 1024 * 1024
let memoryReserved = 0
let transferFolder: Promise<FileSystemDirectoryHandle> | undefined

async function getFolder() {
  const root = await navigator.storage.getDirectory()
  const directory = await root.getDirectoryHandle('direct-transfer', { create: true })
  const cutoff = Date.now() - 24 * 60 * 60 * 1000
  void (async () => {
    for await (const name of (directory as FileSystemDirectoryHandle & { keys(): AsyncIterable<string> }).keys()) {
      if (/^\d+-[a-f0-9]{32}$/.test(name) && Number(name.split('-')[0]) < cutoff) await directory.removeEntry(name).catch(() => {})
    }
  })().catch(() => {})
  return directory
}

function download(file: Blob, name: string) {
  const url = URL.createObjectURL(file)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export async function openSink(id: string, name: string, size: number, saveToDisk: boolean): Promise<FileSink> {
  if (saveToDisk && picker) {
    const handle = await picker.call(globalThis, { suggestedName: name })
    const writer = await handle.createWritable()
    return {
      write: chunk => writer.write(chunk),
      async finish() { await writer.close(); return { disk: true } },
      abort: () => writer.abort(),
    }
  }

  let remove: (() => Promise<void>) | undefined
  try {
    transferFolder ??= getFolder()
    const directory = await transferFolder
    const tempName = `${Date.now()}-${id}`
    remove = () => directory.removeEntry(tempName)
    const handle = await directory.getFileHandle(tempName, { create: true })
    const writer = await handle.createWritable()
    return {
      write: chunk => writer.write(chunk),
      async finish() {
        await writer.close()
        return { disk: false, download: async () => download(await handle.getFile(), name) }
      },
      async abort() { await writer.abort().catch(() => {}); await remove?.() },
    }
  } catch {
    await remove?.().catch(() => {})
    if (size > memoryLimit - memoryReserved) throw new Error('此浏览器的内存暂存空间不足。请选择保存位置，或在支持本地存储的浏览器中重试。')
  }

  memoryReserved += size
  let chunks: ArrayBuffer[] = []
  let finished = false
  return {
    async write(chunk) { chunks.push(chunk) },
    async finish() {
      const file = new Blob(chunks, { type: 'application/octet-stream' })
      chunks = []
      finished = true
      return { disk: false, download: async () => download(file, name) }
    },
    async abort() { if (!finished) memoryReserved -= size; chunks = [] },
  }
}
