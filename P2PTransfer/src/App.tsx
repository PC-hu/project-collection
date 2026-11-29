import { ArrowLeftRight, Check, CircleHelp, Laptop2, LockKeyhole, ShieldCheck, Smartphone, Wifi, WifiOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Composer } from './components/Composer'
import { ConnectionDetails } from './components/ConnectionDetails'
import { ConnectionPanel, type PairModal } from './components/ConnectionPanel'
import { History } from './components/History'
import { Modal, ScanQr, ShowQr } from './components/PairDialog'
import { useTransfer } from './lib/useTransfer'

const home = import.meta.env.BASE_URL
const serviceWorkerUrl = new URL(`${home}sw.js`, location.origin).href
const isOfflineReady = () => navigator.serviceWorker?.controller?.scriptURL === serviceWorkerUrl

export default function App() {
  const transfer = useTransfer()
  const [online, setOnline] = useState(navigator.onLine)
  const [cached, setCached] = useState(isOfflineReady)
  const [modal, setModal] = useState<PairModal | null>(null)
  const [notice, setNotice] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const connected = transfer.view.stage === 'connected'

  useEffect(() => {
    function status() { setOnline(navigator.onLine) }
    function offlineReady() { setCached(isOfflineReady()) }
    window.addEventListener('online', status)
    window.addEventListener('offline', status)
    navigator.serviceWorker?.addEventListener('controllerchange', offlineReady)
    return () => {
      window.removeEventListener('online', status)
      window.removeEventListener('offline', status)
      navigator.serviceWorker?.removeEventListener('controllerchange', offlineReady)
      clearTimeout(timer.current)
    }
  }, [])

  function notify(message: string) {
    clearTimeout(timer.current)
    setNotice(message)
    timer.current = setTimeout(() => setNotice(''), 3300)
  }

  async function copy(value: string, success: string) {
    try { await navigator.clipboard.writeText(value); notify(success) }
    catch {
      setModal({ type: 'help' })
      notify('浏览器未允许访问剪贴板。')
      setManualCopy(value)
    }
  }

  const [manualCopy, setManualCopy] = useState('')
  function close() { setModal(null); setManualCopy('') }

  return <div className="app-shell">
    <header className="site-header">
      <div className="shell-width header-inner">
        <a className="wordmark" href={home} aria-label="直传首页"><span className="brand-mark"><ArrowLeftRight size={23} strokeWidth={2.3} /></span><span>直传<span className="wordmark-dot">.</span></span></a>
        <div className="header-actions">
          <button className="text-button help" onClick={() => setModal({ type: 'help' })}><CircleHelp size={17} />使用帮助</button>
          <span className={`network-status ${online ? 'available' : ''}`} title="浏览器网络状态">{online ? <Wifi size={15} /> : <WifiOff size={15} />}{online ? '网络在线' : '离线模式'}</span>
        </div>
      </div>
    </header>

    <main className="shell-width main-content">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <span className="hero-label"><span />P2P 设备互传</span>
          <h1 id="hero-title">设备之间，<em>直接传。</em></h1>
          <p>配对两台设备，在浏览器之间加密传输文字与文件。</p>
        </div>
        <div className={`hero-network ${connected ? 'network-active' : ''}`} aria-hidden="true">
          <div className="hero-device"><span className="device-icon"><Laptop2 size={33} strokeWidth={1.6} /></span><span>本机</span></div>
          <div className="hero-link"><span className="link-line" /><span className="link-core"><ArrowLeftRight size={24} strokeWidth={2} /></span><span className="link-line" /></div>
          <div className="hero-device"><span className="device-icon"><Smartphone size={31} strokeWidth={1.7} /></span><span>另一台设备</span></div>
        </div>
      </section>

      <div className="workbench">
        <ConnectionPanel transfer={transfer} open={setModal} copy={(value, success) => { void copy(value, success) }} />
        <Composer connected={connected} sendText={transfer.sendText} sendFiles={transfer.sendFiles} />
      </div>
      <History transfer={transfer} copy={(value, success) => { void copy(value, success) }} notify={notify} />
    </main>

    <footer className="shell-width site-footer"><span><LockKeyhole size={15} />端到端加密 · 无需注册</span><span><ShieldCheck size={16} />{cached ? '网页已缓存，可离线打开' : '文字和文件仅在建立连接的设备间传输'}</span></footer>

    {modal?.type === 'qr' && <Modal title={modal.offline ? '离线配对二维码' : '房间邀请二维码'} close={close}>
      <ShowQr key={modal.value} value={modal.value} label={modal.offline ? '在另一台设备上使用离线配对扫码。若有多张，请逐张扫描。' : '用另一台设备扫描二维码，或用浏览器打开邀请链接。'} />
    </Modal>}
    {modal?.type === 'scan' && <Modal title={modal.offline ? '扫描离线配对码' : '扫描房间邀请'} close={close}>
      <ScanQr complete={value => { const offline = modal.offline; close(); if (offline) void transfer.importSignal(value); else void transfer.joinRoom(value) }} />
    </Modal>}
    {modal?.type === 'diagnostics' && transfer.view.diagnostics && <Modal title="连接诊断" close={close} className="diagnostics-dialog">
      <ConnectionDetails value={transfer.view.diagnostics} copy={report => { void copy(report, '诊断报告已复制') }} />
    </Modal>}
    {modal?.type === 'help' && <Modal title={manualCopy ? '手动复制' : '使用帮助'} close={close}>
      {manualCopy ? <textarea className="manual-copy" aria-label="要复制的内容" readOnly value={manualCopy} onFocus={event => event.currentTarget.select()} rows={5} /> :
        <div className="help-content">
          <div><strong>在线房间</strong><p>一台设备创建房间，另一台通过房间码、链接或二维码加入。核对相同的验证码，并在两台设备上确认。</p></div>
          <div><strong>离线配对</strong><p>先在两台设备上打开过网页，再连接同一个 Wi-Fi。通过二维码或配对文字交换邀请和回复，随后确认验证码。</p></div>
          <div><strong>接收文件</strong><p>在传输记录中确认接收。支持时可直接选择保存位置，也可在校验完成后点击「保存文件」。</p></div>
        </div>}
    </Modal>}
    <div className="toast-area" role="status" aria-live="polite">{notice && <div className="toast"><Check size={17} />{notice}</div>}</div>
  </div>
}
