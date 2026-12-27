// Prefixes of OSM turn relations form a small automaton. A route normally
// needs only one A* state per node. While following a restricted sequence,
// its state also records the longest relevant suffix of the directions used.
function state() {
  return { next: new Map(), fallback: 0, only: null, denied: null }
}

export class TurnRules {
  constructor(graph, mask) {
    this.states = [state()]
    for (const turn of graph.turns) {
      if (!(turn.mask & mask)) continue
      const incoming = 2 * turn.from + Number(graph.to[turn.from] !== turn.via)
      const outgoing = 2 * turn.to + Number(graph.from[turn.to] !== turn.via)
      this.add([incoming, outgoing], turn.only)
    }
    for (const turn of graph.viaTurns) {
      if (turn.mask & mask) this.add(turn.edges, turn.only)
    }
    this.first = this.states[0].next
    // Breadth first, so all shorter suffix links already exist.
    const queue = [...this.first.values()]
    for (let i = 0; i < queue.length; i++) {
      const current = this.states[queue[i]]
      for (const [direction, child] of current.next) {
        let suffix = this.states[current.fallback]
        while (suffix !== this.states[0] && !suffix.next.has(direction)) {
          suffix = this.states[suffix.fallback]
        }
        this.states[child].fallback = suffix.next.get(direction) ?? 0
        queue.push(child)
      }
    }
  }

  add(sequence, only) {
    let current = this.states[0]
    for (let i = 0; i < sequence.length; i++) {
      const direction = sequence[i]
      if (i > 0 && only) (current.only ??= new Set()).add(direction)
      if (i === sequence.length - 1) {
        if (!only) (current.denied ??= new Set()).add(direction)
        break
      }
      if (!current.next.has(direction)) current.next.set(direction, this.states.push(state()) - 1)
      current = this.states[current.next.get(direction)]
    }
  }

  advance(context, direction) {
    let next
    while (context !== 0) {
      const current = this.states[context]
      if (current.denied?.has(direction) || (current.only && !current.only.has(direction))) return -1
      next ??= current.next.get(direction)
      context = current.fallback
    }
    return next ?? this.first.get(direction) ?? 0
  }
}
