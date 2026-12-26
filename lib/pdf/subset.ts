/** HarfBuzz(MIT) 서브셋 엔진. 문서에 쓴 글자만 남겨 파일 크기를 줄입니다. */
type HarfBuzz = {
  memory: WebAssembly.Memory
  _initialize(): void
  malloc(size: number): number
  free(pointer: number): void
  hb_blob_create(data: number, length: number, mode: number, user: number, destroy: number): number
  hb_blob_destroy(blob: number): void
  hb_blob_get_data(blob: number, length: number): number
  hb_blob_get_length(blob: number): number
  hb_face_create(blob: number, index: number): number
  hb_face_destroy(face: number): void
  hb_face_reference_blob(face: number): number
  hb_set_add(set: number, value: number): void
  hb_set_clear(set: number): void
  hb_subset_input_create_or_fail(): number
  hb_subset_input_destroy(input: number): void
  hb_subset_input_glyph_set(input: number): number
  hb_subset_input_set(input: number, kind: number): number
  hb_subset_input_set_flags(input: number, flags: number): void
  hb_subset_or_fail(face: number, input: number): number
}

const RETAIN_GIDS = 0x2
const NO_HINTING = 0x1
const NOTDEF_OUTLINE = 0x40
const LAYOUT_FEATURES = 6

let engine: Promise<HarfBuzz> | null = null

function loadEngine(): Promise<HarfBuzz> {
  engine ??= fetch('/engines/harfbuzz-subset.wasm')
    .then(async (response) => {
      if (!response.ok) throw new Error('subset engine unavailable')
      const { instance } = await WebAssembly.instantiate(await response.arrayBuffer())
      const exports = instance.exports as unknown as HarfBuzz
      exports._initialize()
      return exports
    })
    .catch((error) => {
      engine = null
      throw error
    })
  return engine
}

/** 실패하면 원본 글꼴 전체를 돌려줍니다. 파일은 커지지만 글자는 깨지지 않습니다. */
export async function subsetKeepingGlyphIds(source: Uint8Array, glyphIds: number[]): Promise<Uint8Array> {
  let hb: HarfBuzz
  try {
    hb = await loadEngine()
  } catch {
    return source
  }
  const pointer = hb.malloc(source.byteLength)
  new Uint8Array(hb.memory.buffer).set(source, pointer)
  const blob = hb.hb_blob_create(pointer, source.byteLength, 2, 0, 0)
  const face = hb.hb_face_create(blob, 0)
  hb.hb_blob_destroy(blob)
  const input = hb.hb_subset_input_create_or_fail()
  let subset = 0
  try {
    if (!input) return source
    hb.hb_set_clear(hb.hb_subset_input_set(input, LAYOUT_FEATURES))
    hb.hb_subset_input_set_flags(input, RETAIN_GIDS | NO_HINTING | NOTDEF_OUTLINE)
    const glyphs = hb.hb_subset_input_glyph_set(input)
    for (const id of [0, ...glyphIds]) hb.hb_set_add(glyphs, id)
    subset = hb.hb_subset_or_fail(face, input)
    if (!subset) return source
    const result = hb.hb_face_reference_blob(subset)
    const offset = hb.hb_blob_get_data(result, 0)
    const length = hb.hb_blob_get_length(result)
    const bytes = new Uint8Array(hb.memory.buffer).slice(offset, offset + length)
    hb.hb_blob_destroy(result)
    return length > 0 ? bytes : source
  } finally {
    if (subset) hb.hb_face_destroy(subset)
    if (input) hb.hb_subset_input_destroy(input)
    hb.hb_face_destroy(face)
    hb.free(pointer)
  }
}
