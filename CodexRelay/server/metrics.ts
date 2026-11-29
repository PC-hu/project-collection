import { speedHistoryLimit } from '../shared/protocol.js'
import type { Message, SpeedPoint } from '../shared/protocol.js'

function countText(text: string) {
  const chars = Array.from(text).length
  const cjk = text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu)?.length ?? 0
  return { chars, tokens: cjk + (chars - cjk) / 4 }
}

export class SpeedSampler {
  private time = performance.now()
  private readonly start = this.time
  private chars = 0
  private tokens = 0

  sample(message: Message, force = false): SpeedPoint | undefined {
    if (!message.metrics) return
    const now = performance.now()
    const elapsed = now - this.time
    if (elapsed < (force && !message.metrics.speed.length ? 1 : force ? 150 : 950)) return
    const { chars, tokens } = countText(message.text)
    const point = {
      elapsedMs: Math.round(now - this.start),
      charsPerSecond: Math.max(0, (chars - this.chars) * 1000 / elapsed),
      estimatedTokensPerSecond: Math.max(0, (tokens - this.tokens) * 1000 / elapsed),
    }
    this.time = now
    this.chars = chars
    this.tokens = tokens
    message.metrics.speed.push(point)
    if (message.metrics.speed.length > speedHistoryLimit) message.metrics.speed.shift()
    return point
  }
}
