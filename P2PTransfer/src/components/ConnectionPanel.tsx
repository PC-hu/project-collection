import { Activity, Cable, Check, Clock3, Copy, Globe2, Link2, LoaderCircle, Plus, Power, QrCode, RotateCcw, ScanLine, ShieldCheck, Wifi } from 'lucide-react'
import { useEffect, useState } from 'react'
import { connectionKind } from '../lib/diagnostics'
import { formatRoom } from '../lib/signaling'
import { roomFrom, type Transfer } from '../lib/useTransfer'

export type PairModal = { type: 'qr'; value: string; offline: boolean } | { type: 'scan'; offline: boolean } | { type: 'help' | 'diagnostics' }
type Props = { transfer: Transfer; open: (modal: PairModal) => void; copy: (value: string, success: string) => void }

export function ConnectionPanel({ transfer, open, copy }: Props) {
  const { view } = transfer
  const [mode, setMode] = useState<'online' | 'offline'>('online')
  const [room, setRoom] = useState(() => roomFrom(location.hash))
  const active = view.stage !== 'idle' && view.stage !== 'lost'
  const selected = active ? view.plan?.mode ?? mode : mode
  const host = view.plan?.role === 'host'
  const retryOffline = view.stage === 'lost' && view.plan?.mode === 'offline'
  const activeRoom = view.plan?.mode === 'online' ? view.plan.host.room : undefined
  const share = activeRoom ? `${location.origin}${location.pathname}#room=${activeRoom}` : ''

  useEffect(() => {
    const read = () => { const value = roomFrom(location.hash); if (value) { setRoom(value); setMode('online') } }
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [])

  const statuses = { idle: '未连接', preparing: '准备中', waiting: '等待配对', connecting: '连接中', confirming: '待确认', connected: '已连接', recovering: '恢复中', lost: '已断开' }
  const busy = view.stage === 'preparing' || view.stage === 'connecting' || view.stage === 'recovering'
  const kind = connectionKind(view.diagnostics?.selected)

  return <section className="panel connection-panel" aria-labelledby="connection-title">
    <div className="panel-heading">
      <div className="heading-label"><span className="section-icon"><Link2 size={20} /></span><h2 id="connection-title">设备连接</h2></div>
      <span className={`status ${view.stage === 'connected' ? 'good' : active ? 'working' : ''}`} role="status"><i />{statuses[view.stage]}</span>
    </div>

    <div className="segments" role="group" aria-label="连接方式">
      <button aria-pressed={selected === 'online'} disabled={active && selected !== 'online'} onClick={() => { setMode('online'); if (view.error) transfer.disconnect() }}><Globe2 size={16} />在线房间</button>
      <button aria-pressed={selected === 'offline'} disabled={active && selected !== 'offline'} onClick={() => { setMode('offline'); if (view.error) transfer.disconnect() }}><Cable size={16} />离线配对</button>
    </div>

    {!active && selected === 'online' && <div className="connection-body">
      <button className="button primary full" onClick={transfer.startHost}><Plus size={20} />创建房间</button>
      <div className="divider"><span>或加入已有房间</span></div>
      <form className="join-form" onSubmit={event => { event.preventDefault(); void transfer.joinRoom(room) }}>
        <input aria-label="房间码或邀请链接" value={room} onChange={event => setRoom(event.target.value)} placeholder="输入房间码" autoComplete="off" spellCheck={false} maxLength={300} required />
        <button className="button secondary" type="submit">加入</button>
      </form>
      <button className="text-button scan-button" onClick={() => open({ type: 'scan', offline: false })}><ScanLine size={17} />扫描邀请二维码</button>
    </div>}

    {!active && selected === 'offline' && <div className="connection-body">
      {retryOffline ? (
        host
          ? <button className="button primary full" onClick={transfer.startOffline}><RotateCcw size={18} />生成新邀请</button>
          : <p className="field-hint">导入发起端的新邀请，再将回复发给对方。</p>
      ) : <>
        <p className="field-hint">让两台设备连接同一个允许设备互访的 Wi-Fi，交换二维码或配对文字。</p>
        <button className="button primary full" onClick={transfer.startOffline}><Plus size={20} />生成离线邀请</button>
        <div className="divider"><span>或导入另一台设备的邀请</span></div>
      </>}
      {(!retryOffline || !host) && <SignalField submit={transfer.importSignal} scan={() => open({ type: 'scan', offline: true })} />}
    </div>}

    {busy && <div className="connection-body in-progress" role="status"><LoaderCircle className="spinner" size={25} /><p>{view.stage === 'recovering' ? '正在恢复已有连接…' : view.stage === 'preparing' ? '正在收集可用的网络地址…' : '正在建立设备间通道…'}</p></div>}

    {selected === 'online' && view.stage === 'waiting' && activeRoom && <div className="connection-body">
      <div className="invite-code"><span>房间码</span><strong>{formatRoom(activeRoom)}</strong><button className="icon-button" aria-label="复制房间码" onClick={() => copy(formatRoom(activeRoom), '房间码已复制')}><Copy size={17} /></button></div>
      <div className="two-buttons">
        <button className="button secondary" onClick={() => copy(share, '邀请链接已复制')}><Link2 size={17} />复制链接</button>
        <button className="button secondary" onClick={() => open({ type: 'qr', value: share, offline: false })}><QrCode size={17} />邀请二维码</button>
      </div>
      {view.expires && <Expiry time={view.expires} />}
    </div>}

    {selected === 'offline' && view.stage === 'waiting' && view.outgoingSignal && <div className="connection-body">
      <p className="field-hint">{host ? '让另一台设备导入此邀请，再把回复导入本机。' : '将回复发回发起设备，两台设备随后核对验证码。'}</p>
      <div className="two-buttons">
        <button className="button secondary" onClick={() => copy(view.outgoingSignal!, '配对文字已复制')}><Copy size={16} />{host ? '复制邀请' : '复制回复'}</button>
        <button className="button secondary" onClick={() => open({ type: 'qr', value: view.outgoingSignal!, offline: true })}><QrCode size={17} />{host ? '邀请二维码' : '回复二维码'}</button>
      </div>
      {host && <SignalField label="粘贴回复信令" action="导入回复" submit={transfer.importSignal} scan={() => open({ type: 'scan', offline: true })} />}
    </div>}

    {view.stage === 'confirming' && <div className="connection-body">
      <div className="invite-code"><span>配对验证码</span><strong>{view.code}</strong><ShieldCheck size={20} /></div>
      <p className="field-hint">请核对两台设备显示的验证码。两边均确认后即可互传。</p>
      <button className="button primary full" disabled={view.confirmed} onClick={transfer.confirm}><Check size={18} />{view.confirmed ? '等待对方确认' : '验证码一致，确认连接'}</button>
    </div>}

    {view.stage === 'connected' && <div className="connection-body live-connection">
      <div className="live-icon"><Wifi size={27} /></div>
      <strong>{kind ?? '数据通道已连接'}</strong>
      <span>现在可以双向传输文字和文件</span>
    </div>}

    {view.error && <p className="feedback" role="alert">{view.error}</p>}
    {view.stage === 'lost' && view.plan?.mode === 'online' && selected === 'online' && <button className="button secondary full reconnect" onClick={transfer.reconnect}><RotateCcw size={16} />重新连接</button>}
    {(view.diagnostics || active) && <div className="connection-actions">
      {view.diagnostics && <button className="text-button" onClick={() => open({ type: 'diagnostics' })}><Activity size={16} />连接诊断</button>}
      {active && <button className="text-button disconnect" onClick={transfer.disconnect}><Power size={16} />{view.stage === 'connected' || view.stage === 'recovering' ? '断开连接' : '取消配对'}</button>}
    </div>}
  </section>
}

function SignalField({ submit, scan, label = '粘贴邀请信令', action = '导入邀请' }: {
  submit: (value: string) => Promise<void>; scan: () => void; label?: string; action?: string;
}) {
  const [value, setValue] = useState('')
  return <form className="signal-field" onSubmit={event => { event.preventDefault(); void submit(value) }}>
    <textarea aria-label={label} placeholder={label} value={value} onChange={event => setValue(event.target.value)} maxLength={34000} rows={2} spellCheck={false} />
    <div className="two-buttons"><button type="submit" className="button secondary" disabled={!value.trim()}>{action}</button><button type="button" className="button secondary" onClick={scan}><ScanLine size={16} />扫码导入</button></div>
  </form>
}

function Expiry({ time }: { time: number }) {
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.ceil((time - Date.now()) / 1000)))
  useEffect(() => {
    const timer = setInterval(() => setSeconds(Math.max(0, Math.ceil((time - Date.now()) / 1000))), 1000)
    return () => clearInterval(timer)
  }, [time])
  return <p className="expiry"><Clock3 size={15} />邀请在 {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')} 后过期</p>
}
