import {
  PDFArray,
  PDFContentStream,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFStream,
  StandardFonts,
  decodePDFRawStream,
  type PDFDocument,
  type PDFPage,
} from 'pdf-lib'
import { Encodings, Font } from '@pdf-lib/standard-fonts'
import { contentStreams } from './document'

/**
 * PDF 콘텐츠 스트림 해석기.
 * 글자를 그리는 명령에서 글자별 위치를 계산해, 고른 글자만 명령에서 실제로 지웁니다.
 */

type Matrix = [number, number, number, number, number, number]
const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[1] * n[2],
  m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2],
  m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4],
  m[4] * n[1] + m[5] * n[3] + n[5],
]
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]
const name = (value: string) => PDFName.of(value)

type Token =
  | { kind: 'number'; value: number }
  | { kind: 'string'; value: Uint8Array }
  | { kind: 'name'; value: string }
  | { kind: 'array'; value: Token[] }
  | { kind: 'other' }

type Operation = { op: string; args: Token[]; start: number; end: number }

const WHITE = new Set([0, 9, 10, 12, 13, 32])
const DELIMITER = new Set([40, 41, 60, 62, 91, 93, 123, 125, 47, 37])

function decodeStream(stream: PDFStream): Uint8Array | null {
  if (stream instanceof PDFContentStream) return stream.getUnencodedContents()
  if (!(stream instanceof PDFRawStream)) return null
  const parms = stream.dict.lookup(name('DecodeParms'))
  const list = parms instanceof PDFArray ? parms.asArray().map((item) => stream.dict.context.lookup(item)) : [parms]
  for (const item of list) {
    const predictor = item instanceof PDFDict ? item.lookup(name('Predictor')) : undefined
    if (predictor instanceof PDFNumber && predictor.asNumber() > 1) return null
  }
  try {
    return decodePDFRawStream(stream).decode()
  } catch {
    return null
  }
}

export function readPageContent(page: PDFPage): Uint8Array | null {
  const parts: Uint8Array[] = []
  for (const stream of contentStreams(page)) {
    const decoded = decodeStream(stream)
    if (!decoded) return null
    parts.push(decoded)
  }
  const total = parts.reduce((sum, part) => sum + part.length + 1, 0)
  const output = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    output.set(part, offset)
    offset += part.length
    output[offset] = 10
    offset += 1
  }
  return output
}

export function parseOperations(data: Uint8Array): Operation[] {
  let position = 0
  const length = data.length

  const skip = () => {
    while (position < length) {
      const byte = data[position]
      if (WHITE.has(byte)) position += 1
      else if (byte === 37) while (position < length && data[position] !== 10 && data[position] !== 13) position += 1
      else break
    }
  }

  const literal = (): Token => {
    const bytes: number[] = []
    let depth = 1
    position += 1
    while (position < length && depth > 0) {
      let byte = data[position]
      position += 1
      if (byte === 92) {
        byte = data[position]
        position += 1
        if (byte === 110) bytes.push(10)
        else if (byte === 114) bytes.push(13)
        else if (byte === 116) bytes.push(9)
        else if (byte === 98) bytes.push(8)
        else if (byte === 102) bytes.push(12)
        else if (byte === 13) {
          if (data[position] === 10) position += 1
        } else if (byte === 10) {
          // 줄 이어 쓰기
        } else if (byte >= 48 && byte <= 55) {
          let value = byte - 48
          for (let count = 0; count < 2 && data[position] >= 48 && data[position] <= 55; count += 1) {
            value = value * 8 + data[position] - 48
            position += 1
          }
          bytes.push(value & 255)
        } else bytes.push(byte)
      } else if (byte === 40) {
        depth += 1
        bytes.push(byte)
      } else if (byte === 41) {
        depth -= 1
        if (depth > 0) bytes.push(byte)
      } else bytes.push(byte)
    }
    return { kind: 'string', value: Uint8Array.from(bytes) }
  }

  const hex = (): Token => {
    let digits = ''
    position += 1
    while (position < length && data[position] !== 62) {
      if (!WHITE.has(data[position])) digits += String.fromCharCode(data[position])
      position += 1
    }
    position += 1
    if (digits.length % 2) digits += '0'
    const bytes = new Uint8Array(digits.length / 2)
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = parseInt(digits.substr(index * 2, 2), 16)
    return { kind: 'string', value: bytes }
  }

  const word = (): string => {
    const start = position
    while (position < length && !WHITE.has(data[position]) && !DELIMITER.has(data[position])) position += 1
    if (position === start) position += 1
    return String.fromCharCode(...data.subarray(start, Math.min(position, start + 256)))
  }

  const operand = (): Token | string | null => {
    skip()
    if (position >= length) return null
    const byte = data[position]
    if (byte === 40) return literal()
    if (byte === 60 && data[position + 1] === 60) {
      position += 2
      for (;;) {
        skip()
        if (position >= length) break
        if (data[position] === 62 && data[position + 1] === 62) {
          position += 2
          break
        }
        operand()
      }
      return { kind: 'other' }
    }
    if (byte === 60) return hex()
    if (byte === 91) {
      position += 1
      const value: Token[] = []
      for (;;) {
        skip()
        if (position >= length) break
        if (data[position] === 93) {
          position += 1
          break
        }
        const item = operand()
        if (item && typeof item !== 'string') value.push(item)
      }
      return { kind: 'array', value }
    }
    if (byte === 47) {
      position += 1
      const start = position
      while (position < length && !WHITE.has(data[position]) && !DELIMITER.has(data[position])) position += 1
      const raw = String.fromCharCode(...data.subarray(start, position))
      return { kind: 'name', value: raw.replace(/#([0-9a-fA-F]{2})/g, (_, code) => String.fromCharCode(parseInt(code, 16))) }
    }
    const text = word()
    if (/^[+-]?(\d+\.?\d*|\.\d+)/.test(text)) return { kind: 'number', value: parseFloat(text) }
    return text
  }

  const operations: Operation[] = []
  let args: Token[] = []
  let start = -1
  while (position < length) {
    skip()
    if (position >= length) break
    const tokenStart = position
    const token = operand()
    if (token === null) break
    if (typeof token !== 'string') {
      if (start < 0) start = tokenStart
      args.push(token)
      continue
    }
    if (token === 'true' || token === 'false' || token === 'null') {
      if (start < 0) start = tokenStart
      args.push({ kind: 'other' })
      continue
    }
    if (token === 'BI') {
      // 본문 안 이미지: 앞뒤가 공백인 EI까지 건너뜁니다.
      while (position < length && !(data[position] === 73 && data[position + 1] === 68 && WHITE.has(data[position + 2]))) position += 1
      position += 3
      while (
        position < length &&
        !(
          WHITE.has(data[position - 1]) &&
          data[position] === 69 &&
          data[position + 1] === 73 &&
          (position + 2 >= length || WHITE.has(data[position + 2]))
        )
      )
        position += 1
      position += 2
    }
    operations.push({ op: token, args, start: start < 0 ? tokenStart : start, end: position })
    args = []
    start = -1
  }
  return operations
}

/** 원본에 q/Q 짝이 맞지 않아도 뒤에 그리는 내용의 좌표가 밀리지 않도록 필요한 개수를 셉니다. */
export function stateBalance(data: Uint8Array): { before: number; after: number; openText: boolean } {
  let depth = 0
  let lowest = 0
  let openText = false
  for (const { op } of parseOperations(data)) {
    if (op === 'q') depth += 1
    else if (op === 'Q') {
      depth -= 1
      lowest = Math.min(lowest, depth)
    } else if (op === 'BT') openText = true
    else if (op === 'ET') openText = false
  }
  return { before: -lowest, after: depth - lowest, openText }
}

// ---------- 글꼴 폭 ----------

type FontInfo = {
  bytesPerCode: 1 | 2
  /** 글자 폭(글자 크기 1 기준) */
  width(code: number): number
  serif: boolean
  bold: boolean
} | null

const numberOf = (value: unknown, fallback = 0) => (value instanceof PDFNumber ? value.asNumber() : fallback)

function readFont(dict: PDFDict): FontInfo {
  const subtype = dict.lookup(name('Subtype'))
  const base = String(dict.lookup(name('BaseFont')) ?? '').replace(/^\/([A-Z]{6}\+)?/, '')
  const bold = /bold|black|heavy|extrab|semib|-b$|,b/i.test(base)
  const serif = /batang|myeong|myung|serif|times|roman|song|ming|mincho|georgia|garamond|바탕|명조/i.test(base) && !/sans/i.test(base)

  if (subtype === name('Type0')) {
    const encoding = dict.lookup(name('Encoding'))
    if (encoding !== name('Identity-H')) return null
    const descendants = dict.lookup(name('DescendantFonts'))
    const cid = descendants instanceof PDFArray ? descendants.lookup(0) : undefined
    if (!(cid instanceof PDFDict)) return null
    const widths = new Map<number, number>()
    const defaultWidth = numberOf(cid.lookup(name('DW')), 1000)
    const list = cid.lookup(name('W'))
    if (list instanceof PDFArray) {
      for (let index = 0; index < list.size(); ) {
        const first = numberOf(list.lookup(index))
        const second = list.lookup(index + 1)
        if (second instanceof PDFArray) {
          for (let item = 0; item < second.size(); item += 1) widths.set(first + item, numberOf(second.lookup(item)))
          index += 2
        } else {
          const last = numberOf(second)
          const value = numberOf(list.lookup(index + 2))
          for (let code = first; code <= last && code - first < 70000; code += 1) widths.set(code, value)
          index += 3
        }
      }
    }
    return { bytesPerCode: 2, width: (code) => (widths.get(code) ?? defaultWidth) / 1000, serif, bold }
  }

  const list = dict.lookup(name('Widths'))
  if (list instanceof PDFArray) {
    const first = numberOf(dict.lookup(name('FirstChar')))
    const descriptor = dict.lookup(name('FontDescriptor'))
    const missing = descriptor instanceof PDFDict ? numberOf(descriptor.lookup(name('MissingWidth'))) : 0
    let scale = 1 / 1000
    if (subtype === name('Type3')) {
      const matrix = dict.lookup(name('FontMatrix'))
      if (matrix instanceof PDFArray) scale = numberOf(matrix.lookup(0), 0.001)
    }
    return {
      bytesPerCode: 1,
      width: (code) => (code >= first && code < first + list.size() ? numberOf(list.lookup(code - first)) : missing) * scale,
      serif,
      bold,
    }
  }

  // 폭 정보가 없는 표준 14종 글꼴
  const standard = Object.values(StandardFonts).find((item) => item === base)
  if (!standard || standard === StandardFonts.Symbol || standard === StandardFonts.ZapfDingbats) return null
  const encoding = dict.lookup(name('Encoding'))
  if (encoding instanceof PDFDict) return null
  const metrics = Font.load(standard as never)
  const table = new Map<number, number>()
  for (const codePoint of Encodings.WinAnsi.supportedCodePoints) {
    const { code, name: glyph } = Encodings.WinAnsi.encodeUnicodeCodePoint(codePoint)
    table.set(code, metrics.getWidthOfGlyph(glyph) ?? 250)
  }
  return { bytesPerCode: 1, width: (code) => (table.get(code) ?? 0) / 1000, serif, bold }
}

// ---------- 글자 위치 ----------

type Glyph = { operation: number; part: number; offset: number; size: number; advance: number; x: number; y: number; endX: number; endY: number }

export type TextStyle = { family: 'sans' | 'serif'; bold: boolean; color: [number, number, number] | null }

type PageText = {
  data: Uint8Array
  operations: Operation[]
  glyphs: Glyph[]
  styles: Map<number, TextStyle>
}

type State = {
  ctm: Matrix
  font: FontInfo | undefined
  size: number
  charSpace: number
  wordSpace: number
  scale: number
  leading: number
  rise: number
  color: [number, number, number] | null
}

function analyzeText(doc: PDFDocument, page: PDFPage): PageText | null {
  const data = readPageContent(page)
  if (!data) return null
  const operations = parseOperations(data)
  const resources = page.node.Resources()
  const fontDict = resources?.lookup(name('Font'))
  const cache = new Map<string, FontInfo>()
  const fontOf = (key: string): FontInfo => {
    if (!cache.has(key)) {
      const dict = fontDict instanceof PDFDict ? fontDict.lookup(name(key)) : undefined
      cache.set(key, dict instanceof PDFDict ? readFont(dict) : null)
    }
    return cache.get(key)!
  }

  let state: State = {
    ctm: IDENTITY, font: undefined, size: 0, charSpace: 0, wordSpace: 0, scale: 1, leading: 0, rise: 0, color: [0, 0, 0],
  }
  const stack: State[] = []
  let tm = IDENTITY
  let line = IDENTITY
  const glyphs: Glyph[] = []
  const styles = new Map<number, TextStyle>()
  const num = (args: Token[], index: number) => {
    const token = args[index]
    return token?.kind === 'number' ? token.value : 0
  }

  const show = (operation: number, parts: Token[]) => {
    const { font } = state
    styles.set(operation, { family: font?.serif ? 'serif' : 'sans', bold: font?.bold ?? false, color: state.color })
    parts.forEach((part, partIndex) => {
      if (part.kind === 'number') {
        tm = multiply([1, 0, 0, 1, (-part.value / 1000) * state.size * state.scale, 0], tm)
        return
      }
      if (part.kind !== 'string' || !font) return
      for (let offset = 0; offset + font.bytesPerCode <= part.value.length; offset += font.bytesPerCode) {
        const code = font.bytesPerCode === 2 ? part.value[offset] * 256 + part.value[offset + 1] : part.value[offset]
        const space = font.bytesPerCode === 1 && code === 32 ? state.wordSpace : 0
        const advance = (font.width(code) * state.size + state.charSpace + space) * state.scale
        const start = multiply([1, 0, 0, 1, 0, state.rise], multiply(tm, state.ctm))
        tm = multiply([1, 0, 0, 1, advance, 0], tm)
        const end = multiply([1, 0, 0, 1, 0, state.rise], multiply(tm, state.ctm))
        glyphs.push({
          operation, part: partIndex, offset, size: font.bytesPerCode,
          // TJ 숫자로 같은 만큼 이동시키기 위한 값
          advance: state.size && state.scale ? (-advance / state.scale / state.size) * 1000 : 0,
          x: start[4], y: start[5], endX: end[4], endY: end[5],
        })
      }
    })
  }

  operations.forEach(({ op, args }, index) => {
    switch (op) {
      case 'q': stack.push({ ...state }); break
      case 'Q': state = stack.pop() ?? state; break
      case 'cm': state = { ...state, ctm: multiply(args.map((_, item) => num(args, item)) as Matrix, state.ctm) }; break
      case 'BT': tm = IDENTITY; line = IDENTITY; break
      case 'Tf': state = { ...state, font: args[0]?.kind === 'name' ? fontOf(args[0].value) : null, size: num(args, 1) }; break
      case 'Tc': state = { ...state, charSpace: num(args, 0) }; break
      case 'Tw': state = { ...state, wordSpace: num(args, 0) }; break
      case 'Tz': state = { ...state, scale: num(args, 0) / 100 }; break
      case 'TL': state = { ...state, leading: num(args, 0) }; break
      case 'Ts': state = { ...state, rise: num(args, 0) }; break
      case 'Tm': tm = args.map((_, item) => num(args, item)) as Matrix; line = tm; break
      case 'TD': state = { ...state, leading: -num(args, 1) } // falls through
      case 'Td': line = multiply([1, 0, 0, 1, num(args, 0), num(args, 1)], line); tm = line; break
      case 'T*': line = multiply([1, 0, 0, 1, 0, -state.leading], line); tm = line; break
      case 'rg': state = { ...state, color: [num(args, 0), num(args, 1), num(args, 2)] }; break
      case 'g': state = { ...state, color: [num(args, 0), num(args, 0), num(args, 0)] }; break
      case 'k': {
        const k = 1 - num(args, 3)
        state = { ...state, color: [(1 - num(args, 0)) * k, (1 - num(args, 1)) * k, (1 - num(args, 2)) * k] }
        break
      }
      case 'sc': case 'scn':
        state = {
          ...state,
          color:
            args.length === 3 && args.every((item) => item.kind === 'number')
              ? [num(args, 0), num(args, 1), num(args, 2)]
              : args.length === 1 && args[0].kind === 'number' ? [num(args, 0), num(args, 0), num(args, 0)] : null,
        }
        break
      case 'Tj': show(index, args); break
      case 'TJ': show(index, args[0]?.kind === 'array' ? args[0].value : []); break
      case "'":
        line = multiply([1, 0, 0, 1, 0, -state.leading], line); tm = line
        show(index, args); break
      case '"':
        state = { ...state, wordSpace: num(args, 0), charSpace: num(args, 1) }
        line = multiply([1, 0, 0, 1, 0, -state.leading], line); tm = line
        show(index, args.slice(2)); break
    }
  })
  return { data, operations, glyphs, styles }
}

/** 지울 글자 구간: PDF 좌표의 기준선 시작점과 끝점 */
export type TextSpan = { x: number; y: number; endX: number; endY: number }

function glyphsInSpan(text: PageText, span: TextSpan): Glyph[] {
  const dx = span.endX - span.x
  const dy = span.endY - span.y
  const length = Math.hypot(dx, dy)
  if (length < 0.01) return []
  const ux = dx / length
  const uy = dy / length
  return text.glyphs.filter((glyph) => {
    const midX = (glyph.x + glyph.endX) / 2 - span.x
    const midY = (glyph.y + glyph.endY) / 2 - span.y
    const along = midX * ux + midY * uy
    const across = Math.abs(midX * uy - midY * ux)
    return along > -0.05 && along < length + 0.05 && across < 0.6
  })
}

const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

export type RemovalResult = { ok: true; styles: TextStyle[] } | { ok: false; failed: number[] }

/**
 * 구간의 글자를 콘텐츠에서 실제로 삭제합니다. 하얀 칸으로 덮는 방식이 아닙니다.
 * 한 구간이라도 글자를 찾지 못하면 아무것도 바꾸지 않습니다.
 */
export function removeTextSpans(doc: PDFDocument, page: PDFPage, spans: TextSpan[]): RemovalResult {
  const text = analyzeText(doc, page)
  if (!text) return { ok: false, failed: spans.map((_, index) => index) }
  const failed: number[] = []
  const styles: TextStyle[] = []
  const removed = new Map<number, Glyph[]>()
  spans.forEach((span, index) => {
    const glyphs = glyphsInSpan(text, span)
    if (glyphs.length === 0) {
      failed.push(index)
      return
    }
    styles[index] = text.styles.get(glyphs[0].operation)!
    for (const glyph of glyphs) removed.set(glyph.operation, [...(removed.get(glyph.operation) ?? []), glyph])
  })
  if (failed.length > 0) return { ok: false, failed }

  const chunks: Uint8Array[] = []
  const encoder = new TextEncoder()
  let cursor = 0
  for (const [index, glyphs] of [...removed.entries()].sort((a, b) => a[0] - b[0])) {
    const { op, args, start, end } = text.operations[index]
    chunks.push(text.data.subarray(cursor, start))
    cursor = end
    const parts = op === 'TJ' ? (args[0] as { value: Token[] }).value : op === '"' ? args.slice(2) : args
    const output: string[] = []
    parts.forEach((part, partIndex) => {
      if (part.kind === 'number') output.push(String(part.value))
      if (part.kind !== 'string') return
      const drop = new Map(glyphs.filter((glyph) => glyph.part === partIndex).map((glyph) => [glyph.offset, glyph]))
      let kept: number[] = []
      const flush = () => {
        if (kept.length > 0) output.push(`<${toHex(Uint8Array.from(kept))}>`)
        kept = []
      }
      for (let offset = 0; offset < part.value.length; ) {
        const glyph = drop.get(offset)
        if (glyph) {
          flush()
          output.push(glyph.advance.toFixed(3))
          offset += glyph.size
        } else {
          kept.push(part.value[offset])
          offset += 1
        }
      }
      flush()
    })
    const prefix =
      op === "'" ? 'T* ' : op === '"' ? `${(args[0] as { value: number }).value} Tw ${(args[1] as { value: number }).value} Tc T* ` : ''
    chunks.push(encoder.encode(` ${prefix}[${output.join(' ')}] TJ `))
  }
  chunks.push(text.data.subarray(cursor))
  const total = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0))
  let offset = 0
  for (const chunk of chunks) {
    total.set(chunk, offset)
    offset += chunk.length
  }
  page.node.set(name('Contents'), doc.context.register(doc.context.flateStream(total)))
  return { ok: true, styles }
}

const inspected = new WeakMap<object, PageText | null>()

/** 지울 수 있는 글자인지 미리 확인합니다. 읽기만 하는 문서에 쓰며 페이지별 해석 결과를 재사용합니다. */
export function inspectTextSpan(doc: PDFDocument, page: PDFPage, span: TextSpan): TextStyle | null {
  if (!inspected.has(page.node)) inspected.set(page.node, analyzeText(doc, page))
  const text = inspected.get(page.node)!
  const glyph = text ? glyphsInSpan(text, span)[0] : undefined
  return glyph ? text!.styles.get(glyph.operation)! : null
}
