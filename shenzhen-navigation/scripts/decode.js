// Uncompressed SZN1 is little-endian. Views share the single worker buffer.
export function decode(buffer) {
  const [magic, nodes, edges, points, bytes] = new Uint32Array(buffer, 0, 5)
  const end = 20 + 8 * nodes + 20 * edges + 4 + 8 * points
  if (magic !== 0x314e5a53 || end + bytes !== buffer.byteLength) {
    throw new Error('深圳路网数据版本不匹配或文件损坏')
  }
  let offset = 20
  function read(Type, size) {
    const view = new Type(buffer, offset, size)
    offset += view.byteLength
    return view
  }
  const xy = read(Int32Array, 2 * nodes)
  const from = read(Uint32Array, edges)
  const to = read(Uint32Array, edges)
  const name = read(Uint32Array, edges)
  const offsets = read(Uint32Array, edges + 1)
  const shape = read(Int32Array, 2 * points)
  const kind = read(Uint8Array, edges)
  const speed = read(Uint8Array, edges)
  const forward = read(Uint8Array, edges)
  const backward = read(Uint8Array, edges)
  const metadata = JSON.parse(new TextDecoder().decode(read(Uint8Array, bytes)))
  return { xy, from, to, name, offsets, shape, kind, speed, forward, backward, ...metadata }
}
