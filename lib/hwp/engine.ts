import type { HwpDocument } from '@rhwp/core'
import { fetchPacked } from '@/lib/fetch-packed'
import { tr } from '@/lib/i18n'

/** rhwp(MIT) 엔진. HWP·HWPX를 기기 안에서 읽고 배치하고 저장합니다. 한글과컴퓨터와 관계없는 공개 구현입니다. */
type Module = typeof import('@rhwp/core')
let loading: Promise<Module> | null = null

async function fetchWasm(): Promise<Uint8Array> {
  return fetchPacked('/engines/rhwp.wasm.gz').catch(() => {
    throw new Error(tr("한글 문서 엔진을 불러오지 못했습니다. 네트워크 연결을 확인해 주세요."))
  })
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
