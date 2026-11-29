import { ArrowUp, CloudUpload, FileText, FolderOpen, Send, Type, X } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { MAX_TEXT } from '../lib/protocol'

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${Math.round(bytes)} B`
  const units = ['KB', 'MB', 'GB', 'TB', 'PB']
  let size = bytes / 1024
  let unit = 0
  while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit++ }
  return `${size >= 100 ? size.toFixed(0) : size.toFixed(1)} ${units[unit]}`
}

export function Composer({ connected, sendText, sendFiles }: { connected: boolean; sendText: (value: string) => boolean; sendFiles: (files: File[]) => void }) {
  const [tab, setTab] = useState<'files' | 'text'>('files')
  const [text, setText] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const dropDepth = useRef(0)

  function submitText() { if (sendText(text)) setText('') }
  function drop(event: DragEvent) {
    event.preventDefault()
    dropDepth.current = 0
    setDrag(false)
    setFiles(previous => [...previous, ...Array.from(event.dataTransfer.files)])
  }

  return <section className="panel composer" aria-labelledby="composer-title">
    <div className="panel-heading"><div className="heading-label"><span className="section-icon"><Send size={19} /></span><h2 id="composer-title">发送内容</h2></div></div>
    <div className="composer-tabs" role="group" aria-label="发送类型">
      <button className="composer-tab" aria-pressed={tab === 'files'} onClick={() => setTab('files')}><FileText size={17} />文件{files.length > 0 && <span className="tab-count">{files.length}</span>}</button>
      <button className="composer-tab" aria-pressed={tab === 'text'} onClick={() => setTab('text')}><Type size={18} />文字</button>
    </div>

    {tab === 'files' ? <>
      <div className={`drop-zone ${drag ? 'dragging' : ''} ${files.length ? 'compact' : ''}`}
        onDragEnter={event => { event.preventDefault(); if (event.dataTransfer.types.includes('Files')) { dropDepth.current++; setDrag(true) } }}
        onDragLeave={event => { event.preventDefault(); if (--dropDepth.current <= 0) { dropDepth.current = 0; setDrag(false) } }}
        onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy' }} onDrop={drop}>
        <span className="upload-icon"><CloudUpload size={29} strokeWidth={1.7} /></span>
        <div className="drop-copy"><strong>拖放文件到这里</strong><p>支持同时选择多个文件</p></div>
        <button className="button secondary select-files" onClick={() => input.current?.click()}><FolderOpen size={17} />选择文件</button>
        <input type="file" multiple hidden ref={input} onChange={event => { const picked = Array.from(event.target.files ?? []); setFiles(previous => [...previous, ...picked]); event.target.value = '' }} />
      </div>
      {files.length > 0 && <ul className="staged-list" aria-label="待发送文件">
        {files.map((file, index) => <li key={`${file.name}:${file.lastModified}:${index}`}><FileText size={17} /><span title={file.name}>{file.name}</span><small>{formatBytes(file.size)}</small><button className="icon-button" aria-label={`移除 ${file.name}`} onClick={() => setFiles(previous => previous.filter((_, i) => index !== i))}><X size={16} /></button></li>)}
      </ul>}
    </> : <textarea className="text-composer" aria-label="要发送的文字" placeholder="在这里输入或粘贴文字…" value={text} maxLength={MAX_TEXT} onChange={event => setText(event.target.value)}
      onKeyDown={event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) { event.preventDefault(); submitText() } }} />}

    <div className="composer-footer">
      <span className="composer-hint">{!connected ? '连接另一台设备后即可发送' : tab === 'text' ? `${text.length} / ${MAX_TEXT}` : files.length ? `${files.length} 个文件待发送` : '已连接，可以发送文件'}</span>
      <button className="button primary" disabled={!connected || (tab === 'files' ? files.length === 0 : !text.trim())} onClick={tab === 'text' ? submitText : () => { sendFiles(files); setFiles([]) }}><ArrowUp size={18} />{tab === 'files' ? '发送文件' : '发送文字'}</button>
    </div>
  </section>
}
