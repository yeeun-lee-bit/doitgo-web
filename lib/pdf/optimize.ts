import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  PDFRef,
  type PDFContext,
  type PDFObject,
} from 'pdf-lib'
import { zlibSync } from 'fflate'

function hashBytes(bytes: Uint8Array): number {
  let hash = 0x811c9dc5
  for (let index = 0; index < bytes.length; index += 1) {
    hash = Math.imul(hash ^ bytes[index], 0x01000193)
  }
  return hash >>> 0
}

const sameBytes = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((value, index) => value === b[index])

function replaceRefs(object: PDFObject | undefined, replacements: Map<PDFRef, PDFRef>): void {
  if (object instanceof PDFDict) {
    for (const [key, value] of object.entries()) {
      if (value instanceof PDFRef) {
        const next = replacements.get(value)
        if (next) object.set(key, next)
      } else replaceRefs(value, replacements)
    }
  } else if (object instanceof PDFArray) {
    for (let index = 0; index < object.size(); index += 1) {
      const value = object.get(index)
      if (value instanceof PDFRef) {
        const next = replacements.get(value)
        if (next) object.set(index, next)
      } else replaceRefs(value, replacements)
    }
  } else if (object instanceof PDFRawStream) replaceRefs(object.dict, replacements)
}

/** 내용이 완전히 같은 글꼴·이미지 스트림을 하나로 합칩니다. */
function mergeDuplicateStreams(context: PDFContext): void {
  for (let pass = 0; pass < 2; pass += 1) {
    const seen = new Map<string, { ref: PDFRef; stream: PDFRawStream }[]>()
    const replacements = new Map<PDFRef, PDFRef>()
    for (const [ref, object] of context.enumerateIndirectObjects()) {
      if (!(object instanceof PDFRawStream) || object.contents.length < 256) continue
      const key = `${object.contents.length}:${hashBytes(object.contents)}:${object.dict.toString()}`
      const candidates = seen.get(key) ?? []
      const match = candidates.find((item) => sameBytes(item.stream.contents, object.contents))
      if (match) replacements.set(ref, match.ref)
      else seen.set(key, [...candidates, { ref, stream: object }])
    }
    if (replacements.size === 0) return
    for (const [ref, object] of context.enumerateIndirectObjects()) {
      if (replacements.has(ref)) context.delete(ref)
      else replaceRefs(object, replacements)
    }
  }
}

/** 압축되지 않은 스트림만 무손실로 압축합니다. 이미 압축된 이미지와 글꼴은 다시 압축하지 않습니다. */
function compressRawStreams(context: PDFContext): void {
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream) || object.contents.length < 256) continue
    if (object.dict.has(PDFName.of('Filter')) || object.dict.has(PDFName.of('F'))) continue
    if (object.dict.lookup(PDFName.of('Type')) === PDFName.of('Metadata')) continue
    const packed = zlibSync(object.contents, { level: 6 })
    if (packed.length >= object.contents.length) continue
    object.dict.set(PDFName.of('Filter'), PDFName.of('FlateDecode'))
    object.dict.delete(PDFName.of('DecodeParms'))
    context.assign(ref, PDFRawStream.of(object.dict, packed))
  }
}

/** 결과 PDF를 무손실로 줄여 저장합니다. 최적화에 실패하면 문서를 그대로 저장합니다. */
export async function savePdf(doc: PDFDocument): Promise<Uint8Array> {
  await doc.flush()
  try {
    mergeDuplicateStreams(doc.context)
    compressRawStreams(doc.context)
  } catch (error) {
    console.error('[DOITGO] pdf optimize skipped', error)
  }
  return doc.save({ objectsPerTick: 400 })
}
