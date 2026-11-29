import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Copy, Download, FileCheck2, FileText, History as HistoryIcon, MessageSquareText } from 'lucide-react'
import { canSaveToDisk } from '../lib/storage'
import type { Activity, Transfer } from '../lib/useTransfer'
import { formatBytes } from './Composer'

const timeFormatter = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
const statusLabels = { queued: '已排队', pending: '等待接收', sending: '正在发送', receiving: '正在接收', verifying: '校验中', done: '已完成', failed: '未完成' }

function remaining(seconds: number) {
  const rounded = Math.max(1, Math.ceil(seconds))
  if (rounded < 60) return `${rounded} 秒`
  if (rounded < 3600) return `${Math.floor(rounded / 60)} 分 ${rounded % 60} 秒`
  return `${Math.floor(rounded / 3600)} 小时 ${Math.floor(rounded % 3600 / 60)} 分`
}

export function History({ transfer, copy, notify }: { transfer: Transfer; copy: (value: string, success: string) => void; notify: (value: string) => void }) {
  return <section className="panel history-panel" aria-labelledby="history-title">
    <div className="panel-heading"><div className="heading-label"><span className="section-icon"><HistoryIcon size={20} /></span><h2 id="history-title">传输记录</h2></div><span className="history-label">当前会话</span></div>
    {transfer.activity.length === 0 ? <div className="empty-history"><span className="empty-icon"><FileCheck2 size={22} strokeWidth={1.65} /></span><div><strong>暂无传输记录</strong><p>发送和接收的文字、文件会显示在这里</p></div></div> :
      <ul className="history-list">{transfer.activity.map(item => <Record key={`${item.direction}:${item.id}`} item={item} transfer={transfer} copy={copy} notify={notify} />)}</ul>}
  </section>
}

function Record({ item, transfer, copy, notify }: { item: Activity; transfer: Transfer; copy: (value: string, success: string) => void; notify: (value: string) => void }) {
  const received = item.direction === 'received'
  const text = 'text' in item
  const waiting = !text && received && item.status === 'pending'
  const moving = !text && ['sending', 'receiving', 'verifying'].includes(item.status)

  return <li className="history-row">
    <span className={`record-icon ${received ? 'inbound' : ''}`}>{text ? <MessageSquareText size={19} /> : <FileText size={19} />}</span>
    <div className="record-main">
      {text ? <p className="message-text">{item.text}</p> : <strong className="filename" title={item.name}>{item.name}</strong>}
      <div className="record-meta">{received ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}{received ? '收到' : '发送'}<span>·</span>{timeFormatter.format(item.time)}{!text && <><span>·</span>{formatBytes(item.size)}<span>·</span>{statusLabels[item.status]}</>}</div>
      {moving && <div className="transfer-meter">
        <progress max={item.size || 1} value={item.size ? item.bytes : 1} aria-label={received ? '接收进度' : '发送进度'} />
        <span>{item.size ? Math.floor(item.bytes / item.size * 100) : 100}% · {formatBytes(item.bytes)} / {formatBytes(item.size)}{item.speed > 0 && item.bytes < item.size ? ` · ${formatBytes(item.speed)}/s · 剩余 ${remaining((item.size - item.bytes) / item.speed)}` : ''}</span>
      </div>}
      {!text && item.error && <p className="record-error">{item.error}</p>}
    </div>
    <div className="record-actions">
      {text && <button className="button secondary small" onClick={() => copy(item.text, '文字已复制')}><Copy size={15} />复制</button>}
      {waiting && <>
        <button className="text-button" onClick={() => transfer.declineFile(item.id)}>拒绝</button>
        <button className="button secondary small" onClick={() => { void transfer.acceptFile(item.id, false) }}>接收</button>
        {canSaveToDisk && <button className="button primary small" onClick={() => { void transfer.acceptFile(item.id, true) }}>选择保存位置</button>}
      </>}
      {!text && item.saved && (item.saved.disk ? <span className="saved"><CheckCircle2 size={16} />已保存</span> :
        <button className="button secondary small" onClick={() => { if (item.saved && !item.saved.disk) void item.saved.download().catch(() => notify('文件暂存已不可用，请让对方重新发送。')) }}><Download size={16} />保存文件</button>)}
    </div>
  </li>
}
