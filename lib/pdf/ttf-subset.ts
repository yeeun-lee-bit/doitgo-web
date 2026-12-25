/**
 * TrueType(glyf) 글꼴에서 필요한 글자만 남기는 서브세터입니다.
 *
 * pdf-lib 기본 서브세터는 한글 글자를 빠뜨리고, 서브셋 없이 넣으면 글꼴 전체(약 2.4MB)가 PDF에 들어갑니다.
 * 여기서는 쓰인 글자의 외곽선만 새 글꼴로 옮깁니다. 외곽선 데이터는 바꾸지 않습니다.
 */

export type ParsedTtf = {
  bytes: Uint8Array
  view: DataView
  tables: Map<string, { offset: number; length: number }>
  unitsPerEm: number
  ascent: number
  descent: number
  glyphCount: number
  longLoca: boolean
  metricCount: number
  cmap: Map<number, number>
}

// 합성 글리프 플래그
const ARGS_ARE_WORDS = 0x0001
const HAS_SCALE = 0x0008
const MORE_COMPONENTS = 0x0020
const HAS_XY_SCALE = 0x0040
const HAS_2X2 = 0x0080

function readCmap(view: DataView, base: number): Map<number, number> {
  const map = new Map<number, number>()
  const count = view.getUint16(base + 2)
  let format4 = -1
  let format12 = -1
  for (let index = 0; index < count; index += 1) {
    const offset = base + view.getUint32(base + 4 + index * 8 + 4)
    const format = view.getUint16(offset)
    if (format === 12) format12 = offset
    if (format === 4) format4 = offset
  }
  if (format12 >= 0) {
    const groups = view.getUint32(format12 + 12)
    for (let index = 0; index < groups; index += 1) {
      const group = format12 + 16 + index * 12
      const start = view.getUint32(group)
      const end = view.getUint32(group + 4)
      const glyph = view.getUint32(group + 8)
      for (let code = start; code <= end; code += 1) map.set(code, glyph + code - start)
    }
    return map
  }
  if (format4 < 0) throw new Error('Unsupported font cmap')
  const segments = view.getUint16(format4 + 6) / 2
  const ends = format4 + 14
  const starts = ends + segments * 2 + 2
  const deltas = starts + segments * 2
  const ranges = deltas + segments * 2
  for (let index = 0; index < segments; index += 1) {
    const end = view.getUint16(ends + index * 2)
    const start = view.getUint16(starts + index * 2)
    const delta = view.getUint16(deltas + index * 2)
    const range = view.getUint16(ranges + index * 2)
    for (let code = start; code <= end && code !== 0xffff; code += 1) {
      let glyph = code
      if (range !== 0) {
        glyph = view.getUint16(ranges + index * 2 + range + (code - start) * 2)
        if (glyph === 0) continue
      }
      const id = (glyph + delta) & 0xffff
      if (id !== 0) map.set(code, id)
    }
  }
  return map
}

export function parseTtf(bytes: Uint8Array): ParsedTtf {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const tables = new Map<string, { offset: number; length: number }>()
  const count = view.getUint16(4)
  for (let index = 0; index < count; index += 1) {
    const record = 12 + index * 16
    const tag = String.fromCharCode(...bytes.subarray(record, record + 4))
    tables.set(tag, { offset: view.getUint32(record + 8), length: view.getUint32(record + 12) })
  }
  const at = (tag: string) => {
    const table = tables.get(tag)
    if (!table) throw new Error(`Font table missing: ${tag}`)
    return table.offset
  }
  at('glyf')
  at('loca')
  at('hmtx')
  return {
    bytes,
    view,
    tables,
    unitsPerEm: view.getUint16(at('head') + 18),
    longLoca: view.getInt16(at('head') + 50) === 1,
    ascent: view.getInt16(at('hhea') + 4),
    descent: view.getInt16(at('hhea') + 6),
    metricCount: view.getUint16(at('hhea') + 34),
    glyphCount: view.getUint16(at('maxp') + 4),
    cmap: readCmap(view, at('cmap')),
  }
}

export function glyphAdvance(font: ParsedTtf, glyph: number): number {
  const index = Math.min(glyph, font.metricCount - 1)
  return font.view.getUint16(font.tables.get('hmtx')!.offset + index * 4)
}

function glyphBearing(font: ParsedTtf, glyph: number): number {
  const base = font.tables.get('hmtx')!.offset
  return glyph < font.metricCount
    ? font.view.getInt16(base + glyph * 4 + 2)
    : font.view.getInt16(base + font.metricCount * 4 + (glyph - font.metricCount) * 2)
}

function glyphData(font: ParsedTtf, glyph: number): Uint8Array {
  const loca = font.tables.get('loca')!.offset
  const glyf = font.tables.get('glyf')!.offset
  const start = font.longLoca ? font.view.getUint32(loca + glyph * 4) : font.view.getUint16(loca + glyph * 2) * 2
  const end = font.longLoca
    ? font.view.getUint32(loca + glyph * 4 + 4)
    : font.view.getUint16(loca + glyph * 2 + 2) * 2
  return font.bytes.subarray(glyf + start, glyf + end)
}

/** 합성 글리프가 참조하는 글리프 번호의 위치를 순서대로 알려 줍니다. */
function eachComponent(data: Uint8Array, visit: (view: DataView, offset: number) => void): void {
  if (data.length < 10) return
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  if (view.getInt16(0) >= 0) return
  let offset = 10
  let flags = MORE_COMPONENTS
  while (flags & MORE_COMPONENTS) {
    flags = view.getUint16(offset)
    visit(view, offset + 2)
    offset += 4 + (flags & ARGS_ARE_WORDS ? 4 : 2)
    if (flags & HAS_SCALE) offset += 2
    else if (flags & HAS_XY_SCALE) offset += 4
    else if (flags & HAS_2X2) offset += 8
  }
}

function buildCmap(codes: number[], firstGlyph: number): Uint8Array {
  const groups: [number, number, number][] = []
  codes.forEach((code, index) => {
    const glyph = firstGlyph + index
    const last = groups[groups.length - 1]
    if (last && code === last[1] + 1) last[1] = code
    else groups.push([code, code, glyph])
  })
  const length = 16 + groups.length * 12
  const out = new Uint8Array(12 + length)
  const view = new DataView(out.buffer)
  view.setUint16(2, 1)
  view.setUint16(4, 3)
  view.setUint16(6, 10)
  view.setUint32(8, 12)
  view.setUint16(12, 12)
  view.setUint32(16, length)
  view.setUint32(24, groups.length)
  groups.forEach(([start, end, glyph], index) => {
    view.setUint32(28 + index * 12, start)
    view.setUint32(32 + index * 12, end)
    view.setUint32(36 + index * 12, glyph)
  })
  return out
}

function checksum(bytes: Uint8Array): number {
  let sum = 0
  for (let index = 0; index < bytes.length; index += 4) {
    sum =
      (sum +
        (((bytes[index] ?? 0) << 24) |
          ((bytes[index + 1] ?? 0) << 16) |
          ((bytes[index + 2] ?? 0) << 8) |
          (bytes[index + 3] ?? 0))) >>>
      0
  }
  return sum
}

/**
 * 주어진 글자만 담은 글꼴을 만듭니다. 글자마다 고유한 글리프 번호를 주기 때문에
 * (예: 하이픈과 줄임 하이픈) PDF에서 복사·검색할 때 원래 글자가 그대로 나옵니다.
 */
export function subsetTtf(
  font: ParsedTtf,
  codePoints: Iterable<number>,
  options: { keepNames?: boolean } = {},
): Uint8Array {
  const codes = [...new Set(codePoints)].filter((code) => font.cmap.has(code)).sort((a, b) => a - b)
  const glyphs = [0, ...codes.map((code) => font.cmap.get(code)!)]
  const componentIds = new Map<number, number>()
  const data: Uint8Array[] = []
  for (let index = 0; index < glyphs.length; index += 1) {
    const source = glyphData(font, glyphs[index]).slice()
    eachComponent(source, (view, offset) => {
      const original = view.getUint16(offset)
      let next = componentIds.get(original)
      if (next === undefined) {
        next = glyphs.length
        componentIds.set(original, next)
        glyphs.push(original)
      }
      view.setUint16(offset, next)
    })
    data.push(source)
  }

  const count = glyphs.length
  const loca = new Uint8Array((count + 1) * 4)
  const locaView = new DataView(loca.buffer)
  const total = data.reduce((sum, item) => sum + ((item.length + 3) & ~3), 0)
  const glyf = new Uint8Array(total)
  let cursor = 0
  data.forEach((item, index) => {
    locaView.setUint32(index * 4, cursor)
    glyf.set(item, cursor)
    cursor += (item.length + 3) & ~3
  })
  locaView.setUint32(count * 4, cursor)

  const hmtx = new Uint8Array(count * 4)
  const hmtxView = new DataView(hmtx.buffer)
  glyphs.forEach((glyph, index) => {
    hmtxView.setUint16(index * 4, glyphAdvance(font, glyph))
    hmtxView.setInt16(index * 4 + 2, glyphBearing(font, glyph))
  })

  const copy = (tag: string) => {
    const table = font.tables.get(tag)
    return table ? font.bytes.slice(table.offset, table.offset + table.length) : null
  }
  const head = copy('head')!
  const headView = new DataView(head.buffer)
  headView.setUint32(8, 0)
  headView.setInt16(50, 1)
  const hhea = copy('hhea')!
  new DataView(hhea.buffer).setUint16(34, count)
  const maxp = copy('maxp')!
  new DataView(maxp.buffer).setUint16(4, count)
  const post = copy('post')!.slice(0, 32)
  new DataView(post.buffer).setUint32(0, 0x00030000)

  const entries = (
    [
      ['OS/2', copy('OS/2')],
      ['cmap', buildCmap(codes, 1)],
      ['cvt ', copy('cvt ')],
      ['fpgm', copy('fpgm')],
      ['glyf', glyf],
      ['head', head],
      ['hhea', hhea],
      ['hmtx', hmtx],
      ['loca', loca],
      ['maxp', maxp],
      // PDF 안에서는 글꼴 이름을 PDF 사전이 관리하므로, 라이선스 전문이 든 이름표(약 10KB)는 비웁니다.
      ['name', options.keepNames ? copy('name') : Uint8Array.of(0, 0, 0, 0, 0, 6)],
      ['post', post],
      ['prep', copy('prep')],
    ] as [string, Uint8Array | null][]
  ).filter((entry): entry is [string, Uint8Array] => entry[1] !== null)

  const headerSize = 12 + entries.length * 16
  const size = entries.reduce((sum, [, table]) => sum + ((table.length + 3) & ~3), headerSize)
  const out = new Uint8Array(size)
  const view = new DataView(out.buffer)
  const power = Math.floor(Math.log2(entries.length))
  view.setUint32(0, 0x00010000)
  view.setUint16(4, entries.length)
  view.setUint16(6, 2 ** power * 16)
  view.setUint16(8, power)
  view.setUint16(10, entries.length * 16 - 2 ** power * 16)
  let offset = headerSize
  let headOffset = 0
  entries.forEach(([tag, table], index) => {
    const record = 12 + index * 16
    for (let letter = 0; letter < 4; letter += 1) out[record + letter] = tag.charCodeAt(letter)
    view.setUint32(record + 4, checksum(table))
    view.setUint32(record + 8, offset)
    view.setUint32(record + 12, table.length)
    out.set(table, offset)
    if (tag === 'head') headOffset = offset
    offset += (table.length + 3) & ~3
  })
  view.setUint32(headOffset + 8, (0xb1b0afba - checksum(out)) >>> 0)
  return out
}
