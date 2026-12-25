import * as CFB from 'cfb'
import { tr } from '@/lib/i18n'

export type HwpParseResult = {
  isHwp: boolean
  signature?: string
  version?: string
  compressed: boolean
  encrypted: boolean
  distribution: boolean
  drm: boolean
  kogl: boolean
  streams: string[]
  sectionCount: number
  binDataCount: number
  previewText?: string
  hasScripts: boolean
  error?: string
}

export const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]

function isOleHeader(bytes: Uint8Array): boolean {
  return OLE_SIGNATURE.every((value, index) => bytes[index] === value)
}

function includesBytes(haystack: Uint8Array, needle: Uint8Array): boolean {
  outer: for (let index = 0; index <= haystack.length - needle.length; index += 1) {
    for (let offset = 0; offset < needle.length; offset += 1) {
      if (haystack[index + offset] !== needle[offset]) continue outer
    }
    return true
  }
  return false
}

const HWP_SIGNATURE_BYTES = new TextEncoder().encode('HWP Document File')

function readFileHeaderBytes(header: Uint8Array): {
  signature: string
  version?: string
  compressed: boolean
  encrypted: boolean
  distribution: boolean
  drm: boolean
  kogl: boolean
} | null {
  if (header.length < 40) return null
  const signature = new TextDecoder('ascii').decode(header.slice(0, 32)).replace(/\0+$/g, '').trim()
  const view = new DataView(header.buffer, header.byteOffset, header.byteLength)
  const versionValue = view.getUint32(32, true)
  const flags = view.getUint32(36, true)
  const major = (versionValue >>> 24) & 0xff
  const minor = (versionValue >>> 16) & 0xff
  const patch = (versionValue >>> 8) & 0xff
  return {
    signature,
    version: `${major}.${minor}.${patch}`,
    compressed: (flags & 0x01) !== 0,
    encrypted: (flags & 0x02) !== 0,
    distribution: (flags & 0x04) !== 0,
    drm: (flags & 0x10) !== 0,
    kogl: (flags & 0x8000) !== 0,
  }
}

export function isOleContainer(bytes: Uint8Array): boolean {
  return isOleHeader(bytes)
}

export function parseHwp(bytes: Uint8Array): HwpParseResult {
  const base: HwpParseResult = {
    isHwp: false,
    compressed: false,
    encrypted: false,
    distribution: false,
    drm: false,
    kogl: false,
    streams: [],
    sectionCount: 0,
    binDataCount: 0,
    hasScripts: false,
  }

  if (!isOleContainer(bytes)) {
    return { ...base, error: tr("OLE 컨테이너가 아닙니다.") }
  }

  let container: CFB.CFB$Container | null = null
  try {
    container = CFB.read(new Uint8Array(bytes), { type: 'array' })
  } catch (error) {
    console.error('[PAPERLY] HWP OLE read failed', error)
  }

  if (!container) {
    // The container could not be parsed. Read what the raw bytes reveal without bypassing protection.
    const header = readFileHeaderBytes(bytes.slice(0, 256))
    const looksLikeHwp = includesBytes(bytes.slice(0, 512), HWP_SIGNATURE_BYTES)
    return {
      ...base,
      ...(header ?? {}),
      isHwp: looksLikeHwp,
      error: tr("OLE 구조를 해석하지 못했습니다. 암호가 걸린 문서이거나 손상된 파일일 수 있습니다."),
    }
  }

  const fullPaths = (container.FullPaths ?? []).map((path) => path.replace(/^Root Entry\//, ''))
  const streams = fullPaths.filter((path) => path && !path.endsWith('/'))
  const sectionCount = streams.filter((path) => /^BodyText\/Section\d+$/i.test(path)).length
  const binDataCount = streams.filter((path) => /^BinData\//i.test(path)).length
  const hasScripts = streams.some((path) => /^Scripts\//i.test(path))

  let headerBytes: Uint8Array | null = null
  try {
    const entry = CFB.find(container, 'FileHeader')
    if (entry?.content) {
      headerBytes = entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content as ArrayLike<number>)
    }
  } catch {
    headerBytes = null
  }

  const header = headerBytes ? readFileHeaderBytes(headerBytes) : null
  const rawIncludesSignature = includesBytes(bytes.slice(0, 4096), HWP_SIGNATURE_BYTES)
  const isHwp = header ? header.signature.startsWith('HWP Document File') : rawIncludesSignature

  let previewText: string | undefined
  if (isHwp && !header?.encrypted) {
    try {
      const preview = CFB.find(container, 'PrvText')
      if (preview?.content) {
        const raw = preview.content instanceof Uint8Array ? preview.content : new Uint8Array(preview.content as ArrayLike<number>)
        const decoded = new TextDecoder('utf-16le').decode(raw).replace(/^\uFEFF/, '').replace(/\0+$/g, '').trim()
        if (decoded) previewText = decoded.slice(0, 1200)
      }
    } catch {
      previewText = undefined
    }
  }

  // For encrypted or distribution documents the body streams may fail to parse; the flag still tells us.
  return {
    ...base,
    ...(header ?? {}),
    isHwp,
    streams: streams.filter((path) => /^(FileHeader|DocInfo|BodyText\/|BinData\/|PrvText|PrvImage|Scripts\/)/i.test(path)).slice(0, 40),
    sectionCount,
    binDataCount,
    previewText,
    hasScripts,
    error: header ? undefined : isHwp ? tr("FileHeader 스트림을 읽지 못해 일부 정보만 확인했습니다.") : undefined,
  }
}
