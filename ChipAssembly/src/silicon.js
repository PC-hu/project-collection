// 以源漏接触点为定位基准。每个单元包含一对接触堆栈和中央栅极，
// 每个分区含 8 个单元，相邻分区用正交排列区分布线方向。
export function buildSilicon(p) {
  const pitch = 0.35
  const bankSize = pitch * 4
  const rows = [-1.5, -0.5, 0.5, 1.5]
  const signs = [-1, 1]

  for (let iz = 0; iz < 8; iz++) {
    for (let ix = 0; ix < 8; ix++) {
      const cx = (ix - 3.5) * bankSize
      const cz = (iz - 3.5) * bankSize
      const turn = ((ix >> 1) + (iz >> 1)) % 2 === 1
      const phase = (ix + 3 * iz) % 4

      // 下、上表面分别标高，避免各级台阶出现重合面。
      function slab(material, u, v, width, depth, lo, hi, bevel = 0) {
        p.box(material, cx + (turn ? v : u), (hi + lo) / 2, cz + (turn ? u : v),
          turn ? depth : width, hi - lo, turn ? width : depth, bevel)
      }

      slab(phase < 2 ? 'carbon' : 'blue', 0, 0, 1.357, 1.357, 0, .032, .012)
      slab('gun', 0, 0, .104, 1.283, .032, .073)
      slab(phase === 0 ? 'brass' : 'silver', 0, 0, .047, 1.258, .073, .085)

      for (const side of signs) {
        const gate = side * pitch
        const warm = (phase < 2) === (side === 1)
        // 外侧相邻的接触垫两两相连，内侧接入分区中间的纵向母线。
        for (const s of signs) {
          slab('copper', side * .525, s * pitch, .066, .262, .032, .067)
          slab('steel', side * .59, s * pitch, .126, .052, .032, .062)
        }
        slab(phase === 3 ? 'copper' : 'steel', 0, side * .659, 1.21, .017, .032, .046)
        for (const row of rows) {
          const v = row * pitch
          slab(warm ? 'steel' : 'gun', gate, v, .563, .219, .032, .058, .009)
          slab('brass', side * .084, v, .141, .059, .042, .068)

          // 栅极隔离座、栅条和顶部金属压线。
          slab('black', gate, v, .116, .271, .032, .091)
          slab(warm ? 'copper' : 'silver', gate, v, .076, .256, .091, .142, .009)
          slab(warm ? 'brass' : 'steel', gate, v, .027, .201, .142, .151)

          for (const dir of signs) {
            const u = gate + dir * pitch * .5
            const x = cx + (turn ? v : u)
            const z = cz + (turn ? u : v)
            slab(dir === side ? 'copper' : 'steel', u, v, .177, .187, .058, .081, .009)
            p.pin('chrome', x, .089, z, .079, .016, 10)
            p.pin('black', x, .102, z, .065, .010, 10)
            p.pin(warm ? 'gold' : 'copper', x, .1135, z, .054, .013, 10)
          }
        }
      }
    }
  }

  // 外圈分段汇流排。两条高度不同的细轨与阵列内侧之间留出刻蚀槽。
  for (const side of signs) {
    for (const turn of [false, true]) {
      function rail(mat, u, v, width, depth, lo, hi) {
        p.box(mat, turn ? v * side : u, (lo + hi) / 2, turn ? u : v * side,
          turn ? depth : width, hi - lo, turn ? width : depth)
      }
      rail('gun', 0, 5.648, 11.18, .11, 0, .046)
      rail('copper', 0, 5.665, 11.17, .039, .046, .071)
      rail('steel', 0, 5.724, 11.334, .026, 0, .047)
      for (let k = 0; k < 32; k++) {
        const u = (k - 15.5) * pitch
        rail('steel', u, 5.586, .092, .228, .032, .059)
        rail(k % 4 === 0 ? 'gold' : 'copper', u, 5.572, .059, .177, .059, .075)
        rail(k % 4 === 0 ? 'silver' : 'gun', u, 5.659, .137, .088, .059, .091)
      }
    }
  }
}
