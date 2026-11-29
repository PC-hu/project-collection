import { Camera, ChevronLeft, ChevronRight, ImagePlus, ScanLine, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { FrameCollector, qrFrames } from '../lib/offline'

export function Modal({ title, close, children, className }: { title: string; close: () => void; children: ReactNode; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  return <dialog ref={dialog} className={className} aria-label={title} onCancel={close} onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="dialog-inner">
      <div className="dialog-head"><h2>{title}</h2><button type="button" className="icon-button" aria-label="关闭" onClick={close}><X size={20} /></button></div>
      {children}
    </div>
  </dialog>
}

export function ShowQr({ value, label }: { value: string; label: string }) {
  const [frames] = useState(() => qrFrames(value))
  const [part, setPart] = useState(0)
  const [source, setSource] = useState('')
  const [error, setError] = useState(false)
  useEffect(() => {
    let ignore = false
    void import('qrcode').then(module => module.default.toDataURL(frames[part], {
      width: 360, margin: 3, errorCorrectionLevel: 'M', color: { dark: '#142042', light: '#ffffff' },
    })).then(result => { if (!ignore) setSource(result) }).catch(() => { if (!ignore) setError(true) })
    return () => { ignore = true }
  }, [frames, part])

  return <div className="qr-content">
    <p>{label}</p>
    {error ? <p className="feedback">二维码生成失败，请交换配对文字。</p> : <div className="qr-image">{source && <img src={source} alt={`配对二维码 ${part + 1}/${frames.length}`} />}</div>}
    {frames.length > 1 && <div className="qr-controls">
      <button className="icon-button" disabled={part === 0} aria-label="上一张二维码" onClick={() => { setSource(''); setPart(part - 1) }}><ChevronLeft size={20} /></button>
      <span aria-live="polite">{part + 1} / {frames.length}</span>
      <button className="icon-button" disabled={part === frames.length - 1} aria-label="下一张二维码" onClick={() => { setSource(''); setPart(part + 1) }}><ChevronRight size={20} /></button>
    </div>}
  </div>
}

export function ScanQr({ complete }: { complete: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const collector = useRef<FrameCollector | undefined>(undefined)
  const decode = useRef<Promise<typeof import('jsqr').default> | undefined>(undefined)
  const cameraRequest = useRef<AbortController | undefined>(undefined)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [requesting, setRequesting] = useState(false)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState('')
  const completeRef = useRef(complete)
  useEffect(() => { completeRef.current = complete }, [complete])
  useEffect(() => () => cameraRequest.current?.abort(), [])

  function toggleCamera() {
    setError('')
    if (stream) {
      cameraRequest.current?.abort()
      cameraRequest.current = undefined
      setStream(null)
      return
    }
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setError(window.isSecureContext ? '此浏览器无法访问相机，可选择二维码图片。' : '请通过 HTTPS 或本机 localhost 打开页面后使用相机。')
      return
    }
    if (requesting) return

    const request = new AbortController()
    cameraRequest.current = request
    setRequesting(true)
    void navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }).then(media => {
      const stop = () => media.getTracks().forEach(track => track.stop())
      if (request.signal.aborted) { stop(); return }
      request.signal.addEventListener('abort', stop, { once: true })
      setStream(media)
      setRequesting(false)
    }, error => {
      if (request.signal.aborted) return
      cameraRequest.current = undefined
      setRequesting(false)
      setError(error?.name === 'NotAllowedError' ? '请在浏览器中允许相机权限，然后重试。' : '无法访问相机，请检查设备后重试，或选择二维码图片。')
    })
  }

  async function read(source: CanvasImageSource, width: number, height: number, canvas: HTMLCanvasElement, allow = () => true) {
    const scale = Math.min(1, 1024 / Math.max(width, height))
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return false
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
    decode.current ??= import('jsqr').then(module => module.default)
    const decoder = await decode.current
    if (!allow()) return false
    const result = decoder(pixels.data, pixels.width, pixels.height, { inversionAttempts: 'dontInvert' })
    if (!result) return false
    collector.current ??= new FrameCollector()
    const frame = collector.current.add(result.data)
    if (frame.value) completeRef.current(frame.value)
    else setProgress(`已扫描 ${frame.received} / ${frame.total} 张，请展示下一张。`)
    return true
  }

  useEffect(() => {
    const element = video.current
    if (!stream || !element) return
    element.srcObject = stream
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    const canvas = document.createElement('canvas')
    const tick = async () => {
      if (stopped) return
      try {
        if (element.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          await read(element, element.videoWidth, element.videoHeight, canvas, () => !stopped)
        }
      } catch (error) { if (!stopped) setError(error instanceof Error ? error.message : '无法识别二维码。') }
      if (!stopped) timer = setTimeout(tick, 190)
    }
    void tick()
    return () => {
      stopped = true
      clearTimeout(timer)
      element.srcObject = null
    }
  }, [stream])

  async function fromImage(file?: File) {
    if (!file) return
    setError('')
    try {
      const bitmap = await createImageBitmap(file)
      try {
        if (!await read(bitmap, bitmap.width, bitmap.height, document.createElement('canvas'))) setError('图片中未识别到二维码。')
      } finally { bitmap.close() }
    } catch { setError('无法识别此图片，请尝试更清晰的二维码。') }
  }

  return <div className="scanner">
    <div className="scanner-view">{stream ? <video ref={video} autoPlay playsInline muted /> : <ScanLine size={40} strokeWidth={1.4} />}</div>
    {progress && <p role="status">{progress}</p>}
    {error && <p className="feedback" role="alert">{error}</p>}
    <div className="dialog-actions">
      <button className="button primary" disabled={requesting} onClick={toggleCamera}><Camera size={18} />{stream ? '关闭相机' : requesting ? '请求相机权限…' : '打开相机'}</button>
      <button className="button secondary" onClick={() => input.current?.click()}><ImagePlus size={18} />选择图片</button>
      <input ref={input} type="file" accept="image/*" hidden onChange={event => { void fromImage(event.target.files?.[0]); event.target.value = '' }} />
    </div>
  </div>
}
