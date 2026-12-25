import type { PDFDocument, PDFFont } from 'pdf-lib'
import * as fontkitNamespace from '@pdf-lib/fontkit'
import { tr } from '@/lib/i18n'

type Fontkit = Parameters<PDFDocument['registerFontkit']>[0]

const fontkit = ((fontkitNamespace as unknown as { default?: Fontkit }).default ??
  (fontkitNamespace as unknown as Fontkit)) as Fontkit

export type FontWeight = 'regular' | 'bold'

const FONT_SOURCES: Record<FontWeight, string> = {
  regular: '/fonts/Pretendard-Regular.ttf',
  bold: '/fonts/Pretendard-Bold.ttf',
}

const fontCache = new Map<FontWeight, Promise<ArrayBuffer>>()

function loadFontBytes(weight: FontWeight): Promise<ArrayBuffer> {
  const cached = fontCache.get(weight)
  if (cached) return cached
  const loading = fetch(FONT_SOURCES[weight])
    .then((response) => {
      if (!response.ok) throw new Error(tr("한글 글꼴을 불러오지 못했습니다."))
      return response.arrayBuffer()
    })
    .catch((error) => {
      fontCache.delete(weight)
      throw error
    })
  fontCache.set(weight, loading)
  return loading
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

export async function embedKoreanFont(
  doc: PDFDocument,
  weight: FontWeight = 'regular',
): Promise<PDFFont> {
  doc.registerFontkit(fontkit)
  const bytes = await loadFontBytes(weight)
  // pdf-lib's fontkit subsetter drops Korean glyphs, so the full font is embedded instead.
  // The fonts are compressed in the PDF and keep every character intact.
  return doc.embedFont(withoutSubstitutions(bytes), { subset: false })
}

export async function preloadKoreanFonts(): Promise<void> {
  await Promise.all([loadFontBytes('regular'), loadFontBytes('bold')])
}
