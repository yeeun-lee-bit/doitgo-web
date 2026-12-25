import { safeUnzip } from './zip'
import { tr } from '@/lib/i18n'

export type HwpxSection = {
  name: string
  paragraphs: string[]
  tableCount: number
}

export type HwpxParseResult = {
  entryCount: number
  entryNames: string[]
  sections: HwpxSection[]
  paragraphs: string[]
  paragraphCount: number
  charCount: number
  tableCount: number
  imageCount: number
  binaryCount: number
  version?: string
  fonts: string[]
  mimetype?: string
  requiredEntries: { name: string; present: boolean; required: boolean }[]
  /** 암호가 걸린 HWPX는 본문이 암호화되어 있어 읽지 않습니다. */
  encrypted: boolean
  error?: string
}

const decoder = new TextDecoder('utf-8')

const REQUIRED_ENTRIES: { pattern: RegExp; label: string; required: boolean }[] = [
  { pattern: /^mimetype$/, label: 'mimetype', required: true },
  { pattern: /^Contents\/content\.hpf$/, label: 'Contents/content.hpf', required: true },
  { pattern: /^Contents\/section\d+\.xml$/, label: 'Contents/section*.xml', required: true },
  { pattern: /^META-INF\/container\.xml$/, label: 'META-INF/container.xml', required: false },
  { pattern: /^META-INF\/manifest\.xml$/, label: 'META-INF/manifest.xml', required: false },
]

export function listZipEntries(bytes: Uint8Array): string[] {
  const names: string[] = []
  try {
    safeUnzip(bytes, (file) => {
      names.push(file.name)
      return false
    })
  } catch {
    // The archive could not be listed; callers treat the empty result as unreadable.
  }
  return names
}

function paragraphText(paragraph: Element): string {
  let text = ''
  const walk = (element: Element) => {
    for (const child of Array.from(element.children)) {
      const local = child.localName
      if (local === 'tbl') continue
      if (local === 't') text += child.textContent ?? ''
      else walk(child)
    }
  }
  walk(paragraph)
  if (!text && paragraph.children.length === 0) return paragraph.textContent ?? ''
  return text
}

function parseSectionXml(xml: string): { paragraphs: string[]; tableCount: number } {
  const documentNode = new DOMParser().parseFromString(xml, 'application/xml')
  if (documentNode.getElementsByTagName('parsererror').length > 0) {
    throw new Error(tr("섹션 XML을 해석할 수 없습니다."))
  }
  const paragraphs: string[] = []
  let tableCount = 0
  const elements = Array.from(documentNode.getElementsByTagName('*'))
  for (const element of elements) {
    if (element.localName === 'tbl') tableCount += 1
  }
  for (const element of elements) {
    if (element.localName !== 'p') continue
    const text = paragraphText(element).trim()
    if (text) paragraphs.push(text)
  }
  return { paragraphs, tableCount }
}

function readVersion(xml: string): string | undefined {
  try {
    const documentNode = new DOMParser().parseFromString(xml, 'application/xml')
    const elements = Array.from(documentNode.getElementsByTagName('*'))
    for (const element of elements) {
      if (element.hasAttribute('major')) {
        const major = element.getAttribute('major') ?? '0'
        const minor = element.getAttribute('minor') ?? '0'
        const patch = element.getAttribute('patch')
        const build = element.getAttribute('build')
        return [major, minor, patch ?? (build ? `0.${build}` : '0')].join('.')
      }
    }
    const text = (documentNode.documentElement?.textContent ?? '').trim()
    if (text && text.length <= 32) return text
  } catch {
    return undefined
  }
  return undefined
}

function readFonts(xml: string): string[] {
  const fonts = new Set<string>()
  try {
    const documentNode = new DOMParser().parseFromString(xml, 'application/xml')
    for (const element of Array.from(documentNode.getElementsByTagName('*'))) {
      const local = element.localName
      if (local !== 'font' && local !== 'faceName' && local !== 'fontface') continue
      const candidate = element.getAttribute('face') ?? element.getAttribute('name')
      if (candidate && candidate.trim()) fonts.add(candidate.trim())
      if (fonts.size >= 12) break
    }
  } catch {
    return []
  }
  return Array.from(fonts)
}

export function parseHwpx(bytes: Uint8Array): HwpxParseResult {
  const entryNames: string[] = []
  const empty: HwpxParseResult = {
    entryCount: 0,
    entryNames: [],
    sections: [],
    paragraphs: [],
    paragraphCount: 0,
    charCount: 0,
    tableCount: 0,
    imageCount: 0,
    binaryCount: 0,
    fonts: [],
    encrypted: false,
    requiredEntries: REQUIRED_ENTRIES.map((entry) => ({
      name: entry.label,
      present: false,
      required: entry.required,
    })),
  }

  let files: Record<string, Uint8Array>
  try {
    files = safeUnzip(bytes, (file) => {
      entryNames.push(file.name)
      const name = file.name
      if (name === 'mimetype' || name === 'version.xml' || name === 'META-INF/manifest.xml') return true
      if (name === 'Contents/content.hpf' || name === 'Contents/header.xml') return true
      return /^Contents\/section\d+\.xml$/.test(name)
    })
  } catch (error) {
    console.error('[DOITGO] hwpx unzip failed', error)
    return {
      ...empty,
      error: tr("압축 구조를 읽을 수 없습니다. 암호가 걸려 있거나 손상된 HWPX 파일일 수 있습니다."),
    }
  }

  const encrypted = /<(?:\w+:)?encryption-data[\s>]/.test(
    files['META-INF/manifest.xml'] ? decoder.decode(files['META-INF/manifest.xml']) : '',
  )
  const sections: HwpxSection[] = []
  const sectionNames = entryNames
    .filter((name) => /^Contents\/section\d+\.xml$/.test(name))
    .sort((a, b) => {
      const numberA = Number(a.match(/(\d+)\.xml$/)?.[1] ?? 0)
      const numberB = Number(b.match(/(\d+)\.xml$/)?.[1] ?? 0)
      return numberA - numberB
    })

  let parseError: string | undefined = encrypted
    ? tr("암호가 걸린 HWPX 문서입니다. 비밀번호를 우회하지 않으며, 본문 검사와 텍스트 추출을 지원하지 않습니다.")
    : undefined
  for (const name of encrypted ? [] : sectionNames) {
    const data = files[name]
    if (!data) continue
    try {
      const { paragraphs, tableCount } = parseSectionXml(decoder.decode(data))
      sections.push({ name, paragraphs, tableCount })
    } catch (error) {
      parseError = error instanceof Error ? error.message : tr("섹션을 해석할 수 없습니다.")
    }
  }

  const paragraphs = sections.flatMap((section) => section.paragraphs)
  const binaryEntries = entryNames.filter((name) => /^BinData\//.test(name))
  const imageEntries = entryNames.filter((name) =>
    /\.(png|jpe?g|gif|bmp|svg|tiff?)$/i.test(name) && /^BinData\//.test(name),
  )

  const mimetype = files.mimetype ? decoder.decode(files.mimetype).trim() : undefined
  const version = files['version.xml'] ? readVersion(decoder.decode(files['version.xml'])) : undefined
  const fonts = files['Contents/header.xml'] && !encrypted ? readFonts(decoder.decode(files['Contents/header.xml'])) : []

  return {
    entryCount: entryNames.length,
    entryNames,
    sections,
    paragraphs,
    paragraphCount: paragraphs.length,
    charCount: paragraphs.reduce((sum, paragraph) => sum + paragraph.length, 0),
    tableCount: sections.reduce((sum, section) => sum + section.tableCount, 0),
    imageCount: imageEntries.length,
    binaryCount: binaryEntries.length,
    version,
    fonts,
    encrypted,
    mimetype,
    requiredEntries: REQUIRED_ENTRIES.map((entry) => ({
      name: entry.label,
      present: entryNames.some((name) => entry.pattern.test(name)),
      required: entry.required,
    })),
    error: parseError,
  }
}

export function extractHwpxText(bytes: Uint8Array): { text: string; paragraphCount: number } {
  const parsed = parseHwpx(bytes)
  if (parsed.error && parsed.paragraphCount === 0) throw new Error(parsed.error)
  return { text: parsed.paragraphs.join('\n'), paragraphCount: parsed.paragraphCount }
}
