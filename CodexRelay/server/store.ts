import { DatabaseSync } from 'node:sqlite'
import type { DebateConfig, Message, Run, Snapshot } from '../shared/protocol.js'

export interface AgentCheckpoint {
  id: string
  cursor: number
}

export class Store {
  private readonly db: DatabaseSync

  constructor(path: string) {
    this.db = new DatabaseSync(path)
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS runs (
        id TEXT PRIMARY KEY, updated INTEGER NOT NULL, payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS messages (
        seq INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE,
        run_id TEXT NOT NULL REFERENCES runs(id), payload TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS messages_by_run ON messages(run_id, seq);
      CREATE TABLE IF NOT EXISTS sessions (
        run_id TEXT NOT NULL REFERENCES runs(id), agent_id TEXT NOT NULL,
        thread_id TEXT NOT NULL, cursor INTEGER NOT NULL,
        PRIMARY KEY(run_id, agent_id)
      );
      CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL
      );
    `)
    this.recover()
  }

  list(): Run[] {
    return this.db.prepare('SELECT payload FROM runs ORDER BY updated DESC').all()
      .map(row => JSON.parse(String(row.payload)) as Run)
  }

  settings(): DebateConfig | undefined {
    const saved = this.db.prepare('SELECT payload FROM settings WHERE id = 1').get()
    if (saved) return JSON.parse(String(saved.payload)) as DebateConfig
    const latest = this.db.prepare(`
      SELECT payload FROM runs ORDER BY json_extract(payload, '$.createdAt') DESC, updated DESC LIMIT 1
    `).get()
    return latest ? (JSON.parse(String(latest.payload)) as Run).config : undefined
  }

  saveSettings(config: DebateConfig) {
    this.db.prepare(`
      INSERT INTO settings VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload
    `).run(JSON.stringify(config))
  }

  snapshot(id: string): Snapshot | undefined {
    const row = this.db.prepare('SELECT payload FROM runs WHERE id = ?').get(id)
    if (!row) return undefined
    return {
      run: JSON.parse(String(row.payload)),
      messages: this.db.prepare('SELECT payload FROM messages WHERE run_id = ? ORDER BY seq')
        .all(id).map(message => JSON.parse(String(message.payload)) as Message),
    }
  }

  saveRun(run: Run) {
    this.db.prepare(`
      INSERT INTO runs VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET updated=excluded.updated, payload=excluded.payload
    `).run(run.id, run.updatedAt, JSON.stringify(run))
  }

  saveMessage(runId: string, message: Message) {
    this.db.prepare(`
      INSERT INTO messages (id, run_id, payload) VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET payload=excluded.payload
    `).run(message.id, runId, JSON.stringify(message))
  }

  checkpoint(runId: string, agentId: string): AgentCheckpoint | undefined {
    const row = this.db.prepare('SELECT thread_id, cursor FROM sessions WHERE run_id = ? AND agent_id = ?')
      .get(runId, agentId)
    return row ? { id: String(row.thread_id), cursor: Number(row.cursor) } : undefined
  }

  saveCheckpoint(runId: string, agentId: string, state: AgentCheckpoint) {
    this.db.prepare(`
      INSERT INTO sessions VALUES (?, ?, ?, ?)
      ON CONFLICT(run_id, agent_id) DO UPDATE SET thread_id=excluded.thread_id, cursor=excluded.cursor
    `).run(runId, agentId, state.id, state.cursor)
  }

  transaction(change: () => void) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      change()
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  close() { this.db.close() }

  private recover() {
    for (const run of this.list()) {
      if (!['running', 'pausing', 'interrupting', 'ending'].includes(run.status)) continue
      this.transaction(() => {
        for (const message of this.snapshot(run.id)?.messages ?? []) {
          if (message.status === 'streaming') {
            this.saveMessage(run.id, { ...message, status: 'interrupted' })
          }
        }
        this.saveRun({
          ...run, status: 'failed', activeAgent: undefined, updatedAt: Date.now(),
          notice: '服务在运行中退出，已保留最近保存的输出。',
        })
      })
    }
  }
}
