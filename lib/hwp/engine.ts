import type { HwpDocument } from '@rhwp/core'
import { tr } from '@/lib/i18n'

/** rhwp(MIT) 엔진. HWP·HWPX를 기기 안에서 읽고 배치하고 저장합니다. 한글과컴퓨터와 관계없는 공개 구현입니다. */
type Module = typeof import('@rhwp/core')
let loading: Promise<Module> | null = null

async function fetchWasm(): Promise<Uint8Array> {
  const response = await fetch('/engines/rhwp.wasm.gz')
  if (!response.ok) throw new Error(tr("한글 문서 엔진을 불러오지 못했습니다. 네트워크 연결을 확인해 주세요."))
  const bytes = new Uint8Array(await response.arrayBuffer())
  // 서버가 이미 압축을 풀어 보낸 경우에는 그대로 씁니다.
  if (bytes[0] === 0x00 && bytes[1] === 0x61) return bytes
  if (typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([bytes.buffer as ArrayBuffer]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  }
  return (await import('fflate')).gunzipSync(bytes)
}

export function loadHwpEngine(): Promise<Module> {
  loading ??= (async () => {
    let context: CanvasRenderingContext2D | null = null
    let lastFont = ''
    ;(globalThis as unknown as { measureTextWidth: (font: string, text: string) => number }).measureTextWidth = (font, text) => {
      context ??= document.createElement('canvas').getContext('2d')!
      if (font !== lastFont) {
        context.font = font
        lastFont = font
      }
      return context.measureText(text).width
    }
    const [module, wasm] = await Promise.all([import('@rhwp/core'), fetchWasm()])
    await module.default({ module_or_path: wasm.buffer as ArrayBuffer })
    return module
  })().catch((error) => {
    loading = null
    throw error
  })
  return loading
}

export class HwpPasswordNeeded extends Error {
  constructor(readonly wrong = false) {
    super(wrong ? tr("비밀번호가 맞지 않습니다. 다시 입력해 주세요.") : tr("암호가 걸린 한글 문서입니다. 비밀번호를 입력해 주세요."))
    this.name = 'HwpPasswordNeeded'
  }
}

export async function openHwp(bytes: Uint8Array, password?: string): Promise<HwpDocument> {
  const { HwpDocument: Doc } = await loadHwpEngine()
  try {
    return password === undefined ? new Doc(bytes) : Doc.openWithPassword(bytes, password)
  } catch (error) {
    const message = String((error as Error)?.message ?? error)
    if (/암호|password|비밀번호/i.test(message)) throw new HwpPasswordNeeded(password !== undefined)
    throw new Error(tr("한글 문서를 열지 못했습니다. 파일이 손상되었거나 배포용으로 잠긴 문서일 수 있습니다."))
  }
}

export async function createHwp(): Promise<HwpDocument> {
  const { HwpDocument: Doc } = await loadHwpEngine()
  const doc = Doc.createEmpty()
  doc.createBlankDocument()
  return doc
}
