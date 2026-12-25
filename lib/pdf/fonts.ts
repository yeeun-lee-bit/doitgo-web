import type { PDFDocument, PDFFont } from 'pdf-lib'
import * as fontkitNamespace from '@pdf-lib/fontkit'
import { gunzipSync } from 'fflate'
import { tr } from '@/lib/i18n'
import { glyphAdvance, parseTtf, subsetTtf, type ParsedTtf } from './ttf-subset'

type Fontkit = Parameters<PDFDocument['registerFontkit']>[0]

const fontkit = ((fontkitNamespace as unknown as { default?: Fontkit }).default ??
  (fontkitNamespace as unknown as Fontkit)) as Fontkit

export type FontWeight = 'regular' | 'bold'
/** core: 라틴 문자와 자주 쓰는 한글 2,350자. full: 전체 글자. scripts/build-fonts.mjs로 만듭니다. */
type FontPart = 'core' | 'full'

const fontCache = new Map<string, Promise<ParsedTtf>>()

function loadFont(weight: FontWeight, part: FontPart): Promise<ParsedTtf> {
  const key = `${weight}.${part}`
  const cached = fontCache.get(key)
  if (cached) return cached
  const loading = fetch(`/fonts/pdf-v1/pretendard-${key}.ttf.gz`)
    .then(async (response) => {
      if (!response.ok) throw new Error()
      const bytes = new Uint8Array(await response.arrayBuffer())
      // 서버가 Content-Encoding으로 이미 풀어서 준 경우도 처리합니다.
      return parseTtf(bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes)
    })
    .catch(() => {
      fontCache.delete(key)
      throw new Error(tr("한글 글꼴을 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요."))
    })
  fontCache.set(key, loading)
  return loading
}

/** 화면 표시와 PDF가 같은 글자를 쓰도록 정리합니다(자모 분리 합치기, 보이지 않는 제어 문자 제거). */
export function normalizePdfText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '    ')
    .replace(/[\u2028\u2029]/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufe00-\ufe0f\ufeff]/g, '')
    .replace(/[\u2000-\u200a\u202f\u205f]/g, ' ')
}

function codePointsOf(text: string): Set<number> {
  const codes = new Set<number>()
  for (const char of text) {
    if (char !== '\n') codes.add(char.codePointAt(0)!)
  }
  return codes
}

async function fontFor(weight: FontWeight, codes: Set<number>): Promise<ParsedTtf> {
  const core = await loadFont(weight, 'core')
  for (const code of codes) if (!core.cmap.has(code)) return loadFont(weight, 'full')
  return core
}

export type TextMetrics = {
  /** 자간 보정 없이 글자 너비를 더한 값입니다. PDF에 그려지는 너비와 같습니다. */
  width: (text: string, size: number) => number
  /** 줄 상자 위쪽에서 글자 기준선까지의 거리입니다(CSS line-height와 같은 계산). */
  baseline: (size: number, lineHeight: number) => number
}

function metricsOf(font: ParsedTtf): TextMetrics {
  const scale = 1 / font.unitsPerEm
  return {
    width: (text, size) => {
      let total = 0
      for (const char of text) total += glyphAdvance(font, font.cmap.get(char.codePointAt(0)!) ?? 0)
      return total * scale * size
    },
    baseline: (size, lineHeight) =>
      (lineHeight - (font.ascent - font.descent) * scale * size) / 2 + font.ascent * scale * size,
  }
}

export async function loadTextMetrics(weight: FontWeight, text: string): Promise<TextMetrics> {
  return metricsOf(await fontFor(weight, codePointsOf(normalizePdfText(text))))
}

export type EmbeddedFont = TextMetrics & { font: PDFFont }

/** 쓰는 글자만 담은 글꼴을 PDF에 넣습니다. 글꼴에 없는 글자가 있으면 빈칸으로 두지 않고 알립니다. */
export async function embedKoreanFont(
  doc: PDFDocument,
  weight: FontWeight,
  text: string,
): Promise<EmbeddedFont> {
  const codes = codePointsOf(text)
  codes.add(0x20)
  const source = await fontFor(weight, codes)
  const missing = [...codes].filter((code) => !source.cmap.has(code))
  if (missing.length > 0) {
    throw new Error(
      tr("글꼴에서 지원하지 않는 글자가 있습니다: {0}", [
        missing.slice(0, 10).map((code) => String.fromCodePoint(code)).join(' '),
      ]),
    )
  }
  doc.registerFontkit(fontkit)
  let hash = weight === 'bold' ? 7 : 3
  for (const code of codes) hash = (hash * 31 + code) >>> 0
  let tag = ''
  for (let index = 0; index < 6; index += 1) {
    tag += String.fromCharCode(65 + (hash % 26))
    hash = Math.floor(hash / 26) + index
  }
  const font = await doc.embedFont(subsetTtf(source, codes), {
    subset: false,
    customName: `${tag}+Pretendard-${weight === 'bold' ? 'Bold' : 'Regular'}`,
  })
  return { font, ...metricsOf(source) }
}

/** 화면을 열자마자 글꼴을 받기 시작해 첫 미리보기를 앞당깁니다. */
export function preloadKoreanFonts(weights: FontWeight[] = ['regular', 'bold']): void {
  for (const weight of weights) loadFont(weight, 'core').catch(() => {})
}
