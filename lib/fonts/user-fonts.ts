import { deleteFont, listFonts, putFont, type UserFont } from '@/lib/db'
import { tr } from '@/lib/i18n'

/**
 * 이용자가 가진 글꼴을 이 기기에서만 씁니다.
 * 글꼴 파일은 서버로 보내지 않고, 백업 파일에도 넣지 않습니다(다른 기기로 복제되지 않도록).
 */
const registry = new Map<string, UserFont>()
const faces = new Map<string, FontFace[]>()
export const fontKey = (name: string) => name.normalize('NFC').replace(/^['"]|['"]$/g, '').replace(/[\s_-]+/g, '').toLowerCase()

const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
const tagAt = (bytes: Uint8Array, at: number) => String.fromCharCode(...bytes.subarray(at, at + 4))

function tables(bytes: Uint8Array, at = 0): Map<string, { offset: number; length: number; checksum: number }> {
  const data = view(bytes)
  const result = new Map<string, { offset: number; length: number; checksum: number }>()
  const count = data.getUint16(at + 4)
  for (let index = 0; index < count; index += 1) {
    const record = at + 12 + index * 16
    result.set(tagAt(bytes, record), { checksum: data.getUint32(record + 4), offset: data.getUint32(record + 8), length: data.getUint32(record + 12) })
  }
  return result
}

/** 글꼴 모음(TTC)에서 글꼴 하나를 떼어 냅니다. 바탕·굴림처럼 여러 글꼴이 한 파일에 든 경우입니다. */
function extract(bytes: Uint8Array, at: number): Uint8Array {
  const list = [...tables(bytes, at)].sort(([a], [b]) => (a < b ? -1 : 1))
  const head = 12 + list.length * 16
  const total = list.reduce((sum, [, table]) => sum + ((table.length + 3) & ~3), head)
  const out = new Uint8Array(total)
  const data = view(out)
  out.set(bytes.subarray(at, at + 12))
  let cursor = head
  list.forEach(([tag, table], index) => {
    const record = 12 + index * 16
    for (let i = 0; i < 4; i += 1) out[record + i] = tag.charCodeAt(i)
    data.setUint32(record + 4, table.checksum)
    data.setUint32(record + 8, cursor)
    data.setUint32(record + 12, table.length)
    out.set(bytes.subarray(table.offset, table.offset + table.length), cursor)
    cursor += (table.length + 3) & ~3
  })
  return out
}

export function inspectFont(bytes: Uint8Array): { family: string; aliases: string[]; embeddable: boolean } {
  const list = tables(bytes)
  const name = list.get('name')
  if (!name || !list.has('cmap') || !(list.has('glyf') || list.has('CFF ') || list.has('CFF2'))) throw new Error(tr("쓸 수 있는 글꼴 파일(TTF, OTF, TTC)이 아닙니다."))
  const data = view(bytes)
  const count = data.getUint16(name.offset + 2)
  const storage = name.offset + data.getUint16(name.offset + 4)
  const found: { id: number; korean: boolean; text: string }[] = []
  for (let index = 0; index < count; index += 1) {
    const record = name.offset + 6 + index * 12
    const [platform, encoding, language, id, length, offset] = [0, 2, 4, 6, 8, 10].map((step) => data.getUint16(record + step))
    if (![1, 4, 16].includes(id)) continue
    const raw = bytes.subarray(storage + offset, storage + offset + length)
    const label = platform === 3 && encoding === 3 ? 'euc-kr' : platform === 1 && language !== 0 ? 'euc-kr' : platform === 1 ? 'macintosh' : 'utf-16be'
    const text = new TextDecoder(label).decode(raw).replace(/\0/g, '').trim()
    if (text) found.push({ id, korean: language === 0x412, text })
  }
  const family = (found.find((item) => item.korean && item.id !== 4) ?? found.find((item) => item.id === 16) ?? found.find((item) => item.id === 1) ?? found[0])?.text
  if (!family) throw new Error(tr("글꼴 이름을 읽지 못했습니다."))
  // OS/2 fsType: 2는 문서에 넣는 것을 금지한 글꼴입니다. 0x200은 비트맵만 허용이라 역시 넣지 않습니다.
  const os2 = list.get('OS/2')
  const type = os2 ? data.getUint16(os2.offset + 8) : 0
  const embeddable = (type & 0x000f) !== 2 && (type & 0x200) === 0
  return { family, aliases: [...new Set(found.map((item) => item.text))], embeddable }
}

/** 파일 하나에서 글꼴을 읽습니다. 모음 파일이면 여러 개가 나옵니다. */
export function readFontFile(bytes: Uint8Array): UserFont[] {
  const tag = bytes.byteLength > 12 ? tagAt(bytes, 0) : ''
  const parts: Uint8Array[] = []
  if (tag === 'ttcf') {
    const data = view(bytes)
    for (let index = 0; index < data.getUint32(8); index += 1) parts.push(extract(bytes, data.getUint32(12 + index * 4)))
  } else if (tag === 'OTTO' || tag === 'true' || (bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0)) parts.push(bytes)
  else throw new Error(tr("쓸 수 있는 글꼴 파일(TTF, OTF, TTC)이 아닙니다."))
  return parts.map((part) => {
    const info = inspectFont(part)
    return { id: fontKey(info.family), ...info, bytes: part, createdAt: Date.now() }
  })
}

async function activate(font: UserFont): Promise<void> {
  const previous = faces.get(font.id)
  previous?.forEach((face) => document.fonts.delete(face))
  const names = [...new Set([font.family, ...font.aliases])]
  const loaded = await Promise.all(names.map((name) => new FontFace(`"${name.replace(/["\\]/g, '')}"`, font.bytes.slice().buffer as ArrayBuffer).load()))
  loaded.forEach((face) => document.fonts.add(face))
  faces.set(font.id, loaded)
  for (const name of names) registry.set(fontKey(name), font)
}

let loading: Promise<void> | null = null
/** 저장해 둔 내 글꼴을 켭니다. 하나가 실패해도 나머지는 켭니다. */
export function loadUserFonts(): Promise<void> {
  loading ??= (async () => {
    for (const font of await listFonts().catch(() => [])) await activate(font).catch(() => console.warn('[DOITGO] font skipped', font.family))
  })()
  return loading
}

export async function addUserFonts(files: { bytes: Uint8Array }[]): Promise<UserFont[]> {
  const added: UserFont[] = []
  for (const file of files) {
    for (const font of readFontFile(file.bytes)) {
      await activate(font)
      await putFont(font)
      added.push(font)
    }
  }
  return added
}

export async function removeUserFont(font: UserFont): Promise<void> {
  faces.get(font.id)?.forEach((face) => document.fonts.delete(face))
  faces.delete(font.id)
  for (const [key, value] of registry) if (value.id === font.id) registry.delete(key)
  await deleteFont(font.id)
}

export const findUserFont = (name: string): UserFont | undefined => registry.get(fontKey(name))
export const activeUserFonts = (): UserFont[] => [...new Set(registry.values())]

let probe: CanvasRenderingContext2D | null = null
/** 기기에 설치된 글꼴인지 폭으로 추정합니다. 브라우저가 설치 글꼴을 숨기면(iPhone 등) 없는 것으로 나옵니다. */
export function isInstalled(name: string): boolean {
  if (registry.has(fontKey(name))) return true
  probe ??= document.createElement('canvas').getContext('2d')
  if (!probe) return false
  const sample = 'abcWMil0189 가나다뷁'
  return ['monospace', 'serif'].some((fallback) => {
    probe!.font = `72px ${fallback}`
    const plain = probe!.measureText(sample).width
    probe!.font = `72px "${name.replace(/["\\]/g, '')}", ${fallback}`
    return Math.abs(probe!.measureText(sample).width - plain) > 0.5
  })
}

type LocalFont = { family: string; fullName: string; blob(): Promise<Blob> }
type LocalFontWindow = Window & { queryLocalFonts?: () => Promise<LocalFont[]> }
/** 설치된 글꼴을 허락받아 읽는 기능은 현재 데스크톱 Chrome·Edge에만 있습니다. */
export const canReadInstalledFonts = () => typeof window !== 'undefined' && 'queryLocalFonts' in window

/** 문서에 필요한 글꼴만 골라 읽습니다. 허락 창은 브라우저가 띄웁니다. */
export async function importInstalledFonts(names: string[]): Promise<UserFont[]> {
  const wanted = new Set(names.map(fontKey))
  const local = await (window as LocalFontWindow).queryLocalFonts!()
  const picked = new Map<string, LocalFont>()
  for (const font of local) if (wanted.has(fontKey(font.family)) || wanted.has(fontKey(font.fullName))) picked.set(fontKey(font.family), picked.get(fontKey(font.family)) ?? font)
  const files = await Promise.all([...picked.values()].map(async (font) => ({ bytes: new Uint8Array(await (await font.blob()).arrayBuffer()) })))
  return addUserFonts(files)
}
