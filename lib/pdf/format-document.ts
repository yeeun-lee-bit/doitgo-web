import { generatePdf, type PdfBlock } from './generate'
import { tr } from '@/lib/i18n'

export type FormatTemplate = 'plain' | 'public' | 'report'

export type FormatOptions = {
  template: FormatTemplate
  bodySize: number
  lineHeight: number
  margin: 'narrow' | 'normal' | 'wide'
}

export const FORMAT_TEMPLATE_LABEL: Record<FormatTemplate, string> = {
  plain: tr("일반 문서"),
  public: tr("공문서"),
  report: tr("보고서"),
}

export const FORMAT_MARGINS: Record<FormatOptions['margin'], number> = {
  narrow: 42,
  normal: 58,
  wide: 78,
}

export const FORMAT_MARGIN_LABEL: Record<FormatOptions['margin'], string> = {
  narrow: tr("좁게"),
  normal: tr("보통"),
  wide: tr("넓게"),
}

export const DEFAULT_FORMAT_OPTIONS: FormatOptions = {
  template: 'public',
  bodySize: 11,
  lineHeight: 1.65,
  margin: 'normal',
}

export const FORMAT_SAMPLE = tr("# 2026년 하반기 문서 작업 환경 개선 계획\n\n## 추진 배경\n문서 작업의 상당 부분이 형식 맞추기와 파일 변환에 쓰이고 있습니다. 반복적인 정리 작업을 줄이고, 내용에 집중할 수 있는 환경을 만들고자 합니다.\n\n## 추진 내용\n- 공문서·보고서 서식을 규칙 기반으로 자동 적용합니다.\n- PDF 병합, 분할, 서명을 하나의 흐름으로 연결합니다.\n- 제출 전 누락 항목과 개인정보 노출을 자동으로 점검합니다.\n\n## 기대 효과\n작성 시간을 줄이고 제출 오류를 낮출 수 있습니다. 특히 여러 기관에 같은 서류를 제출하는 지원자의 반복 작업이 크게 줄어듭니다.\n\n> 이 문서는 DOITGO 문서 서식 편집기에서 작성된 예시 원고입니다.\n\n## 일정\n- 8월 1주: 서식 템플릿 확정\n- 8월 3주: 부서 적용 및 의견 수렴\n- 9월 1주: 전사 확대")

const KOREAN_ORDINALS = '가나다라마바사아자차카타파하'.split('')

function roman(numeral: number): string {
  const table: [number, string][] = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ]
  let remaining = numeral
  let result = ''
  for (const [value, symbol] of table) {
    while (remaining >= value) {
      result += symbol
      remaining -= value
    }
  }
  return result
}

type Token =
  | { type: 'h1'; text: string }
  | { type: 'h2'; text: string }
  | { type: 'bullet'; text: string }
  | { type: 'quote'; text: string }
  | { type: 'paragraph'; text: string }

export function parseFormatSource(source: string): Token[] {
  const tokens: Token[] = []
  let paragraphLines: string[] = []

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      tokens.push({ type: 'paragraph', text: paragraphLines.join(' ') })
      paragraphLines = []
    }
  }

  for (const rawLine of source.replace(/\r\n/g, '\n').split('\n')) {
    const line = rawLine.trim()
    if (!line) {
      flushParagraph()
      continue
    }
    if (line.startsWith('## ')) {
      flushParagraph()
      tokens.push({ type: 'h2', text: line.slice(3).trim() })
    } else if (line.startsWith('# ')) {
      flushParagraph()
      tokens.push({ type: 'h1', text: line.slice(2).trim() })
    } else if (line.startsWith('- ')) {
      flushParagraph()
      tokens.push({ type: 'bullet', text: line.slice(2).trim() })
    } else if (line.startsWith('> ')) {
      flushParagraph()
      tokens.push({ type: 'quote', text: line.slice(2).trim() })
    } else {
      paragraphLines.push(line)
    }
  }
  flushParagraph()
  return tokens
}

/** 번호를 자동으로 붙이는 서식에서 '1. 개요'처럼 직접 적은 번호가 겹치지 않게 뗍니다. */
function stripManualNumber(text: string): string {
  return text.replace(/^(?:\d{1,2}[.)]|[가-하][.)]|[IVX]{1,4}\.)\s+(?=\S)/, '')
}

export function buildFormattedBlocks(source: string, options: FormatOptions): PdfBlock[] {
  const tokens = parseFormatSource(source)
  if (tokens.length === 0) {
    return [{ type: 'paragraph', text: tr("원고가 비어 있습니다. 왼쪽 입력란에 내용을 입력하세요."), muted: true }]
  }

  const blocks: PdfBlock[] = []
  let titleUsed = false
  let chapter = 0
  let sub = 0
  let bulletBuffer: string[] = []

  const flushBullets = () => {
    if (bulletBuffer.length > 0) {
      blocks.push({ type: 'bullets', items: bulletBuffer })
      bulletBuffer = []
    }
  }

  for (const token of tokens) {
    if (token.type === 'bullet') {
      bulletBuffer.push(token.text)
      continue
    }
    flushBullets()
    const headingText = options.template === 'plain' ? token.text : stripManualNumber(token.text)

    if (token.type === 'h1') {
      if (!titleUsed) {
        blocks.push({ type: 'title', text: token.text, size: 20 })
        titleUsed = true
        chapter = 0
        sub = 0
        continue
      }
      chapter += 1
      sub = 0
      let prefix = ''
      if (options.template === 'public') prefix = `${chapter}. `
      if (options.template === 'report') prefix = `${roman(chapter)}. `
      blocks.push({ type: 'heading', text: `${prefix}${headingText}` })
      continue
    }

    if (token.type === 'h2') {
      sub += 1
      let prefix = ''
      if (options.template === 'public') {
        prefix = sub <= KOREAN_ORDINALS.length ? `${KOREAN_ORDINALS[sub - 1]}. ` : `${sub}) `
      } else if (options.template === 'report') {
        prefix = `${sub}. `
      }
      blocks.push({ type: 'subheading', text: `${prefix}${headingText}` })
      continue
    }

    if (token.type === 'quote') {
      blocks.push({ type: 'note', text: token.text, label: tr("참고") })
      continue
    }

    blocks.push({ type: 'paragraph', text: token.text, size: options.bodySize })
  }
  flushBullets()

  return blocks
}

export async function buildFormattedDocumentPdf(
  source: string,
  options: FormatOptions,
): Promise<Uint8Array> {
  const blocks = buildFormattedBlocks(source, options)
  const margin = FORMAT_MARGINS[options.margin]
  const tokens = parseFormatSource(source)
  const titleToken = tokens.find((token) => token.type === 'h1' && token.text)
  const documentTitle = titleToken && 'text' in titleToken ? titleToken.text : tr("DOITGO 문서")
  return generatePdf(blocks, {
    title: documentTitle,
    footerLeft: `DOITGO · ${FORMAT_TEMPLATE_LABEL[options.template]}`,
    margins: { top: Math.max(margin, 50), bottom: 58, left: margin, right: margin },
    baseSize: options.bodySize,
    lineHeight: options.lineHeight,
  })
}
