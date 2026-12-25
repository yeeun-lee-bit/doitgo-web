import { CustomFontEmbedder, PDFFont, degrees, rgb, type PDFDocument, type PDFPage, type RGB } from 'pdf-lib'
import * as fontkitNamespace from '@pdf-lib/fontkit'
import { findUserFont } from '@/lib/fonts/user-fonts'
import { subsetKeepingGlyphIds } from './subset'
import { tr } from '@/lib/i18n'

type FontkitGlyph = { id: number; advanceWidth: number; codePoints: number[] }
type FontkitFont = {
  unitsPerEm: number
  hasGlyphForCodePoint(codePoint: number): boolean
  glyphForCodePoint(codePoint: number): FontkitGlyph
}
type Fontkit = { create(data: Uint8Array): FontkitFont }

const fontkit = ((fontkitNamespace as unknown as { default?: Fontkit }).default ??
  (fontkitNamespace as unknown as Fontkit)) as Fontkit

export type FontWeight = 'regular' | 'bold'
/** user:이름 은 이용자가 불러온 글꼴 */
export type FontFamily = 'sans' | 'serif' | `user:${string}`
type FaceKey = `${'sans' | 'serif'}-${FontWeight}` | 'symbols' | 'math' | 'cjk'

const FACES: Record<FaceKey, string> = {
  'sans-regular': '/fonts/Pretendard-Regular.ttf',
  'sans-bold': '/fonts/Pretendard-Bold.ttf',
  'serif-regular': '/fonts/NanumMyeongjo-Regular.ttf',
  'serif-bold': '/fonts/NanumMyeongjo-Bold.ttf',
  // 위 글꼴에 없는 한자·일본어·기호용. 필요한 문서에서만 내려받습니다(약 10MB).
  cjk: '/fonts/NotoSansSC-Fallback.ttf',
  symbols: '/fonts/NotoSansSymbols2-Subset.ttf',
  math: '/fonts/NotoSansMath-Subset.ttf',
}

/** 화면 미리보기가 내보낸 PDF와 같은 글꼴을 쓰도록 @font-face에 등록한 이름 */
export const CSS_FONT: Record<'sans' | 'serif', string> = {
  sans: '"DoitgoSans", "DoitgoSymbols", "DoitgoMath", "DoitgoCJK", sans-serif',
  serif: '"DoitgoSerif", "DoitgoSans", "DoitgoSymbols", "DoitgoMath", "DoitgoCJK", serif',
}

class Face {
  private widths = new Map<number, number>()
  constructor(
    readonly bytes: Uint8Array,
    readonly font: FontkitFont,
    readonly source?: Uint8Array,
  ) {}
  has(codePoint: number): boolean {
    return this.font.hasGlyphForCodePoint(codePoint)
  }
  /** 글자 크기 1 기준 폭 */
  width(codePoint: number): number {
    let width = this.widths.get(codePoint)
    if (width === undefined) {
      width = this.font.glyphForCodePoint(codePoint).advanceWidth / this.font.unitsPerEm
      this.widths.set(codePoint, width)
    }
    return width
  }
}

/**
 * pdf-lib는 글자 대체(GSUB)로 생긴 모양의 너비를 PDF에 기록하지 않아 숫자 사이 '-' 뒤가 벌어집니다.
 * 복사본의 표 이름만 바꿔 대체를 끕니다. 글꼴 파일은 수정하지 않습니다.
 */
function withoutSubstitutions(source: ArrayBuffer): Uint8Array {
  const bytes = new Uint8Array(source.slice(0))
  const view = new DataView(bytes.buffer)
  const tableCount = view.getUint16(4)
  for (let index = 0; index < tableCount; index += 1) {
    const record = 12 + index * 16
    if (view.getUint32(record) === 0x47535542) view.setUint32(record, 0x67737562) // GSUB → gsub
  }
  return bytes
}

const faces = new Map<FaceKey, Promise<Face>>()

function loadFace(key: FaceKey): Promise<Face> {
  const cached = faces.get(key)
  if (cached) return cached
  const loading = fetch(FACES[key])
    .then(async (response) => {
      if (!response.ok) throw new Error(tr("글꼴을 불러오지 못했습니다."))
      const bytes = withoutSubstitutions(await response.arrayBuffer())
      return new Face(bytes, fontkit.create(bytes))
    })
    .catch((error) => {
      faces.delete(key)
      throw error
    })
  faces.set(key, loading)
  return loading
}

const userFaces = new Map<string, Face>()
async function loadUserFace(name: string): Promise<Face | null> {
  const font = findUserFont(name)
  if (!font?.embeddable) return null
  let face = userFaces.get(font.id)
  if (!face || face.source !== font.bytes) {
    const bytes = withoutSubstitutions(font.bytes.slice().buffer as ArrayBuffer)
    face = new Face(bytes, fontkit.create(bytes), font.bytes)
    userFaces.set(font.id, face)
  }
  return face
}

/** macOS 파일명처럼 자모가 분리된 한글(NFD)을 합치고, 그릴 수 없는 제어 문자를 없앱니다. */
export function normalizeText(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.normalize('NFC').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060\ufe00-\ufe0f\ufeff]/g, '')
}

const isSpace = (char: string) => /\s/.test(char)

type Run = { face: number; text: string }

/** 앞 글꼴부터 차례로 그 글자를 가진 글꼴을 고릅니다. */
function splitRuns(text: string, chain: Face[]): Run[] {
  const runs: Run[] = []
  for (const char of normalizeText(text).replace(/[\t\u00a0]/g, ' ')) {
    const codePoint = char.codePointAt(0)!
    const face = Math.max(0, chain.findIndex((item) => item.has(codePoint)))
    const last = runs[runs.length - 1]
    if (last && last.face === face) last.text += char
    else runs.push({ face, text: char })
  }
  return runs
}

/** 글자 폭을 재는 도구. 편집 화면의 줄바꿈과 PDF의 줄바꿈이 같은 계산을 쓰게 합니다. */
export class TextMeasurer {
  constructor(protected chain: Face[]) {}
  widthOfTextAtSize(text: string, size: number): number {
    let width = 0
    for (const run of splitRuns(text, this.chain)) {
      for (const char of run.text) width += this.chain[run.face].width(char.codePointAt(0)!)
    }
    return width * size
  }
}

/** 필요한 글꼴만 순서대로 내려받습니다. 한자·일본어 글꼴은 커서 마지막에 확인합니다. */
async function facesFor(text: string, family: FontFamily, weight: FontWeight): Promise<Face[]> {
  const user = family.startsWith('user:') ? await loadUserFace(family.slice(5)) : null
  const base = family.startsWith('user:') ? 'serif' : (family as 'sans' | 'serif')
  const chain = [user ?? (await loadFace(`${base}-${weight}`))]
  const lacking = () => [...normalizeText(text)].some((char) => !isSpace(char) && !chain.some((face) => face.has(char.codePointAt(0)!)))
  const others: FaceKey[] = [...(user ? [`serif-${weight}` as const] : []), ...(base === 'serif' ? [`sans-${weight}` as const] : []), 'symbols', 'math', 'cjk']
  for (const key of others) {
    if (!lacking()) break
    const face = await loadFace(key)
    if ([...normalizeText(text)].some((char) => !isSpace(char) && face.has(char.codePointAt(0)!) && !chain.some((item) => item.has(char.codePointAt(0)!)))) chain.push(face)
  }
  return chain
}

export async function loadMeasurer(
  text: string,
  family: FontFamily = 'sans',
  weight: FontWeight = 'regular',
): Promise<TextMeasurer> {
  return new TextMeasurer(await facesFor(text, family, weight))
}

/** 어떤 글꼴로도 그릴 수 없는 글자를 돌려줍니다. */
export async function findMissingCharacters(
  text: string,
  family: FontFamily = 'sans',
  weight: FontWeight = 'regular',
): Promise<string[]> {
  const chain = await facesFor(text, family, weight)
  const missing = new Set<string>()
  for (const char of normalizeText(text)) {
    const codePoint = char.codePointAt(0)!
    if (!isSpace(char) && !chain.some((face) => face.has(codePoint))) missing.add(char)
  }
  return [...missing]
}

export function missingCharactersError(missing: string[]): Error {
  return new Error(tr("글꼴에서 지원하지 않는 글자가 있습니다: {0}", [missing.slice(0, 10).join(' ')]))
}

/**
 * 실제로 쓴 글자만 담아 PDF에 넣습니다. 글자 번호를 그대로 유지하는 서브셋이라
 * 본문을 먼저 그린 뒤 저장할 때 글꼴을 줄여도 글자가 바뀌지 않습니다.
 */
class SubsetEmbedder extends CustomFontEmbedder {
  private used = new Map<number, FontkitGlyph>()
  private source: Uint8Array

  constructor(face: Face) {
    super(face.font as never, face.bytes, undefined, undefined)
    this.source = face.bytes
    const cache = (this as unknown as { glyphCache: { access(): FontkitGlyph[] } }).glyphCache
    cache.access = () => [...this.used.values()].sort((a, b) => a.id - b.id)
  }

  override encodeText(text: string) {
    for (const char of text) {
      const glyph = (this.font as unknown as FontkitFont).glyphForCodePoint(char.codePointAt(0)!)
      if (!this.used.has(glyph.id)) this.used.set(glyph.id, glyph)
    }
    return super.encodeText(text)
  }

  protected override async serializeFont(): Promise<Uint8Array> {
    return subsetKeepingGlyphIds(this.source, [...this.used.keys()])
  }
}

function embedFace(doc: PDFDocument, face: Face): PDFFont {
  const ref = doc.context.nextRef()
  const font = PDFFont.of(ref, doc, new SubsetEmbedder(face))
  ;(doc as unknown as { fonts: PDFFont[] }).fonts.push(font)
  return font
}

export type DrawOptions = { x: number; y: number; size: number; color?: RGB; opacity?: number; rotate?: number }

/** 기본 글꼴에 없는 글자는 대체 글꼴로 이어 그리는 PDF 글꼴 */
export class TextFont extends TextMeasurer {
  private fonts: (PDFFont | undefined)[]

  constructor(
    private doc: PDFDocument,
    chain: Face[],
  ) {
    super(chain)
    this.fonts = [embedFace(doc, chain[0])]
  }

  /** 기본 글꼴 */
  get font(): PDFFont {
    return this.fonts[0]!
  }

  runs(text: string): { font: PDFFont; text: string; width: number }[] {
    return splitRuns(text, this.chain).map((run) => {
      const font = (this.fonts[run.face] ??= embedFace(this.doc, this.chain[run.face]))
      let width = 0
      for (const char of run.text) width += this.chain[run.face].width(char.codePointAt(0)!)
      return { font, text: run.text, width }
    })
  }

  draw(page: PDFPage, text: string, options: DrawOptions): void {
    const angle = ((options.rotate ?? 0) * Math.PI) / 180
    let offset = 0
    for (const run of this.runs(text)) {
      if (run.text) {
        page.drawText(run.text, {
          x: options.x + Math.cos(angle) * offset,
          y: options.y + Math.sin(angle) * offset,
          size: options.size,
          font: run.font,
          color: options.color ?? rgb(0, 0, 0),
          opacity: options.opacity,
          rotate: options.rotate ? degrees(options.rotate) : undefined,
        })
      }
      offset += run.width * options.size
    }
  }
}

/** text에 들어 있는 글자를 보고 필요한 글꼴만 준비합니다. */
export async function embedTextFont(
  doc: PDFDocument,
  text: string,
  family: FontFamily = 'sans',
  weight: FontWeight = 'regular',
): Promise<TextFont> {
  return new TextFont(doc, await facesFor(text, family, weight))
}

/** 기본 글꼴만으로 그릴 수 없는 글자 */
export async function primaryLacks(text: string): Promise<string[]> {
  const face = await loadFace('sans-regular')
  return [...new Set([...normalizeText(text)].filter((char) => !isSpace(char) && !face.has(char.codePointAt(0)!)))]
}
