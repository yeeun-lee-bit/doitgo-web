import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  type PDFObject,
  type PDFPage,
} from 'pdf-lib'

export type Bytes = ArrayBuffer | Uint8Array

export const copyBytes = (bytes: Bytes): Uint8Array =>
  bytes instanceof Uint8Array ? new Uint8Array(bytes) : new Uint8Array(bytes.slice(0))

const name = (value: string) => PDFName.of(value)

/** 원본의 제목·작성자·작성일을 바꾸지 않고 불러옵니다. */
export function loadForEdit(bytes: Bytes): Promise<PDFDocument> {
  return PDFDocument.load(copyBytes(bytes), { updateMetadata: false })
}

/** 원본 정보는 그대로 두고 수정 프로그램과 수정 시각만 남깁니다. */
export function stampEdited(doc: PDFDocument): void {
  doc.setProducer('DOITGO')
  doc.setModificationDate(new Date())
}

// ---------- 페이지 좌표 ----------

export type PageBox = {
  x: number
  y: number
  width: number
  height: number
  /** 표시 회전(시계 방향, 0·90·180·270) */
  rotation: number
  /** 1 단위가 몇 포인트인지. 큰 도면에서 1보다 클 수 있습니다. */
  unit: number
}

function readBox(page: PDFPage, key: 'MediaBox' | 'CropBox') {
  const value = page.node.getInheritableAttribute(name(key))
  const array = value ? page.node.context.lookup(value) : undefined
  if (!(array instanceof PDFArray) || array.size() < 4) return null
  const numbers = [0, 1, 2, 3].map((index) => {
    const item = array.lookup(index)
    return item instanceof PDFNumber ? item.asNumber() : Number.NaN
  })
  if (numbers.some((item) => !Number.isFinite(item))) return null
  const [x0, y0, x1, y1] = numbers
  const box = { left: Math.min(x0, x1), bottom: Math.min(y0, y1), right: Math.max(x0, x1), top: Math.max(y0, y1) }
  return box.right > box.left && box.top > box.bottom ? box : null
}

/**
 * 화면(PDF.js)이 보여 주는 영역과 같은 영역을 계산합니다.
 * 자르기 영역이 용지를 벗어나거나 모서리 순서가 뒤바뀐 파일에서도 위치가 맞습니다.
 */
export function getPageBox(page: PDFPage, extraRotation = 0): PageBox {
  const media = readBox(page, 'MediaBox') ?? { left: 0, bottom: 0, right: 612, top: 792 }
  const crop = readBox(page, 'CropBox') ?? media
  let view = {
    left: Math.max(media.left, crop.left),
    bottom: Math.max(media.bottom, crop.bottom),
    right: Math.min(media.right, crop.right),
    top: Math.min(media.top, crop.top),
  }
  if (view.right <= view.left || view.top <= view.bottom) view = media
  const rotateValue = page.node.getInheritableAttribute(name('Rotate'))
  const rotateObject = rotateValue ? page.node.context.lookup(rotateValue) : undefined
  const own = rotateObject instanceof PDFNumber ? rotateObject.asNumber() : 0
  const base = own % 90 === 0 ? own : 0
  const unitObject = page.node.lookup(name('UserUnit'))
  const unit = unitObject instanceof PDFNumber && unitObject.asNumber() > 0 ? unitObject.asNumber() : 1
  return {
    x: view.left,
    y: view.bottom,
    width: view.right - view.left,
    height: view.top - view.bottom,
    rotation: (((base + extraRotation) % 360) + 360) % 360,
    unit,
  }
}

export function displaySize(box: PageBox): { width: number; height: number } {
  const width = box.width * box.unit
  const height = box.height * box.unit
  return box.rotation % 180 === 0 ? { width, height } : { width: height, height: width }
}

/** 화면 좌표(왼쪽 아래 원점, 포인트)를 PDF 좌표로 바꾸는 행렬 [a b c d e f] */
export function displayMatrix(box: PageBox): [number, number, number, number, number, number] {
  const k = 1 / box.unit
  switch (box.rotation) {
    case 90:
      return [0, k, -k, 0, box.x + box.width, box.y]
    case 180:
      return [-k, 0, 0, -k, box.x + box.width, box.y + box.height]
    case 270:
      return [0, -k, k, 0, box.x, box.y + box.height]
    default:
      return [k, 0, 0, k, box.x, box.y]
  }
}

// ---------- 문서 구조 ----------

export type PdfTraits = {
  hasForm: boolean
  hasXfa: boolean
  /** 서명이 채워진 전자서명 칸 수 */
  signatures: number
  hasLayers: boolean
  isTagged: boolean
}

export function readTraits(doc: PDFDocument): PdfTraits {
  const form = doc.catalog.lookup(name('AcroForm'))
  let signatures = 0
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    if (object instanceof PDFDict && object.has(name('ByteRange')) && object.has(name('Contents'))) signatures += 1
  }
  const fields = form instanceof PDFDict ? form.lookup(name('Fields')) : undefined
  return {
    hasForm: fields instanceof PDFArray && fields.size() > 0,
    hasXfa: form instanceof PDFDict && form.has(name('XFA')),
    signatures,
    hasLayers: doc.catalog.has(name('OCProperties')),
    isTagged: doc.catalog.has(name('StructTreeRoot')),
  }
}

/** 어디에서도 쓰지 않는 객체를 지웁니다. 삭제한 페이지의 내용이 파일에 남지 않게 합니다. */
export function removeUnusedObjects(doc: PDFDocument): number {
  const { context } = doc
  const seen = new Set<PDFRef>()
  const stack: (PDFObject | undefined)[] = [
    context.trailerInfo.Root,
    context.trailerInfo.Info,
    context.trailerInfo.ID,
    context.trailerInfo.Encrypt,
  ]
  // 저장할 때 채워질 글꼴·이미지 자리는 아직 참조만 있으므로 페이지 쪽에서 발견됩니다.
  while (stack.length > 0) {
    const object = stack.pop()
    if (!object) continue
    if (object instanceof PDFRef) {
      if (seen.has(object)) continue
      seen.add(object)
      stack.push(context.lookup(object))
    } else if (object instanceof PDFDict) {
      for (const [, value] of object.entries()) stack.push(value)
    } else if (object instanceof PDFArray) {
      for (let index = 0; index < object.size(); index += 1) stack.push(object.get(index))
    } else if (object instanceof PDFStream) {
      stack.push(object.dict)
    }
  }
  let removed = 0
  for (const [ref] of context.enumerateIndirectObjects()) {
    if (!seen.has(ref)) {
      context.delete(ref)
      removed += 1
    }
  }
  return removed
}

export function widgetRefs(page: PDFPage): PDFRef[] {
  const annots = page.node.lookup(name('Annots'))
  if (!(annots instanceof PDFArray)) return []
  const refs: PDFRef[] = []
  for (let index = 0; index < annots.size(); index += 1) {
    const ref = annots.get(index)
    const annot = annots.lookup(index)
    if (ref instanceof PDFRef && annot instanceof PDFDict && annot.lookup(name('Subtype')) === name('Widget')) refs.push(ref)
  }
  return refs
}

export function pruneFields(doc: PDFDocument, removedWidgets: Set<PDFRef>): void {
  const form = doc.catalog.lookup(name('AcroForm'))
  if (!(form instanceof PDFDict) || removedWidgets.size === 0) return
  const keep = (ref: PDFObject): boolean => {
    if (ref instanceof PDFRef && removedWidgets.has(ref)) return false
    const node = doc.context.lookup(ref)
    if (!(node instanceof PDFDict)) return true
    const kids = node.lookup(name('Kids'))
    if (!(kids instanceof PDFArray)) return true
    const remaining: PDFObject[] = []
    for (let index = 0; index < kids.size(); index += 1) if (keep(kids.get(index))) remaining.push(kids.get(index))
    if (remaining.length === kids.size()) return true
    node.set(name('Kids'), doc.context.obj(remaining))
    return remaining.length > 0
  }
  const fields = form.lookup(name('Fields'))
  if (!(fields instanceof PDFArray)) return
  const remaining: PDFObject[] = []
  for (let index = 0; index < fields.size(); index += 1) if (keep(fields.get(index))) remaining.push(fields.get(index))
  form.set(name('Fields'), doc.context.obj(remaining))
}

export type PagePlan = { sourceIndex: number } | { blank: { width: number; height: number } }

/**
 * 원본 문서를 그대로 둔 채 페이지 목록만 다시 짭니다.
 * 새 문서로 복사하지 않으므로 양식 칸, 책갈피, 첨부 파일, 문서 정보가 유지됩니다.
 */
export function arrangePages(doc: PDFDocument, plan: PagePlan[]): PDFPage[] {
  const originals = doc.getPages()
  const unchanged =
    plan.length === originals.length && plan.every((item, index) => 'sourceIndex' in item && item.sourceIndex === index)
  if (unchanged) return originals

  // 상위 노드에서 물려받던 값을 페이지에 직접 적어 둡니다.
  for (const page of originals) {
    for (const key of ['Resources', 'MediaBox', 'CropBox', 'Rotate']) {
      if (!page.node.has(name(key))) {
        const inherited = page.node.getInheritableAttribute(name(key))
        if (inherited) page.node.set(name(key), inherited)
      }
    }
  }

  const used = new Set<number>()
  const nodes = plan.map((item) => {
    if ('blank' in item) return { blank: item.blank }
    const original = originals[item.sourceIndex]
    if (!original) throw new Error(`page ${item.sourceIndex} is missing`)
    if (!used.has(item.sourceIndex)) {
      used.add(item.sourceIndex)
      return { page: original }
    }
    return { copyOf: original }
  })

  const removedWidgets = new Set<PDFRef>()
  originals.forEach((page, index) => {
    if (used.has(index)) return
    widgetRefs(page).forEach((ref) => removedWidgets.add(ref))
  })

  for (let index = originals.length - 1; index >= 0; index -= 1) doc.removePage(index)

  const result = nodes.map((node) => {
    if ('blank' in node && node.blank) return doc.addPage([node.blank.width, node.blank.height])
    if ('page' in node && node.page) return doc.addPage(node.page)
    const original = (node as { copyOf: PDFPage }).copyOf
    const page = doc.addPage()
    for (const key of page.node.keys()) if (key !== name('Parent') && key !== name('Type')) page.node.delete(key)
    for (const [key, value] of original.node.entries()) {
      if (['Parent', 'Type', 'StructParents', 'Annots', 'B'].some((item) => key === name(item))) continue
      page.node.set(key, value)
    }
    // 같은 양식 칸이 두 페이지에 걸리지 않도록 링크 같은 일반 주석만 복사합니다.
    const annots = original.node.lookup(name('Annots'))
    if (annots instanceof PDFArray) {
      const copies: PDFRef[] = []
      for (let index = 0; index < annots.size(); index += 1) {
        const annot = annots.lookup(index)
        if (!(annot instanceof PDFDict) || annot.lookup(name('Subtype')) === name('Widget')) continue
        const copy = annot.clone(doc.context)
        copy.delete(name('Popup'))
        copy.set(name('P'), page.ref)
        copies.push(doc.context.register(copy))
      }
      if (copies.length > 0) page.node.set(name('Annots'), doc.context.obj(copies))
    }
    return page
  })

  // 책갈피가 가리키더라도 삭제한 페이지의 내용은 남기지 않습니다.
  originals.forEach((page, index) => {
    if (used.has(index)) return
    for (const key of ['Contents', 'Resources', 'Annots', 'Thumb', 'Metadata', 'PieceInfo', 'AA', 'B']) page.node.delete(name(key))
  })
  pruneFields(doc, removedWidgets)
  return result
}

/** 다른 문서의 페이지를 뒤에 붙입니다. 양식 칸은 이름이 겹치면 번호를 붙여 함께 옮깁니다. */
export async function appendPages(target: PDFDocument, source: PDFDocument): Promise<void> {
  const copied = await target.copyPages(source, source.getPageIndices())
  copied.forEach((page) => target.addPage(page))

  const sourceForm = source.catalog.lookup(name('AcroForm'))
  if (!(sourceForm instanceof PDFDict)) return
  const { context } = target
  let form = target.catalog.lookup(name('AcroForm'))
  if (!(form instanceof PDFDict)) {
    form = context.obj({ Fields: [] })
    target.catalog.set(name('AcroForm'), context.register(form))
  }
  const formDict = form as PDFDict
  let fields = formDict.lookup(name('Fields'))
  if (!(fields instanceof PDFArray)) {
    fields = context.obj([])
    formDict.set(name('Fields'), fields)
  }
  const fieldList = fields as PDFArray

  const titleOf = (dict: PDFDict) => {
    const title = dict.lookup(name('T'))
    return title instanceof PDFString || title instanceof PDFHexString ? title.decodeText() : ''
  }
  const names = new Set<string>()
  for (let index = 0; index < fieldList.size(); index += 1) {
    const field = fieldList.lookup(index)
    if (field instanceof PDFDict) names.add(titleOf(field))
  }

  const roots = new Set<PDFRef>()
  for (const page of copied) {
    for (const widget of widgetRefs(page)) {
      let ref = widget
      for (let depth = 0; depth < 32; depth += 1) {
        const parent = (context.lookup(ref) as PDFDict).get(name('Parent'))
        if (!(parent instanceof PDFRef)) break
        ref = parent
      }
      roots.add(ref)
    }
  }
  for (const ref of roots) {
    const dict = context.lookup(ref) as PDFDict
    const base = titleOf(dict) || 'field'
    let title = base
    for (let count = 2; names.has(title); count += 1) title = `${base}_${count}`
    names.add(title)
    if (title !== titleOf(dict)) dict.set(name('T'), PDFHexString.fromText(title))
    fieldList.push(ref)
  }

  // 칸의 글꼴 이름을 찾을 수 있도록 기본 자원을 합칩니다.
  const { PDFObjectCopier } = await import('pdf-lib')
  const copier = PDFObjectCopier.for(source.context, context)
  const sourceResources = sourceForm.lookup(name('DR'))
  if (sourceResources instanceof PDFDict) {
    let resources = formDict.lookup(name('DR'))
    if (!(resources instanceof PDFDict)) {
      resources = context.obj({})
      formDict.set(name('DR'), resources)
    }
    const sourceFonts = sourceResources.lookup(name('Font'))
    if (sourceFonts instanceof PDFDict) {
      let fonts = (resources as PDFDict).lookup(name('Font'))
      if (!(fonts instanceof PDFDict)) {
        fonts = context.obj({})
        ;(resources as PDFDict).set(name('Font'), fonts)
      }
      for (const [key, value] of sourceFonts.entries()) {
        if (!(fonts as PDFDict).has(key)) (fonts as PDFDict).set(key, copier.copy(value))
      }
    }
  }
  if (!formDict.has(name('DA')) && sourceForm.has(name('DA'))) {
    formDict.set(name('DA'), copier.copy(sourceForm.lookup(name('DA'))!))
  }
  const needs = sourceForm.lookup(name('NeedAppearances'))
  if (needs === PDFBool.True) formDict.set(name('NeedAppearances'), PDFBool.True)
}

/** 페이지 하나의 모든 콘텐츠 스트림(압축 해제 전) */
export function contentStreams(page: PDFPage): PDFStream[] {
  const contents = page.node.lookup(name('Contents'))
  if (contents instanceof PDFStream) return [contents]
  if (!(contents instanceof PDFArray)) return []
  const streams: PDFStream[] = []
  for (let index = 0; index < contents.size(); index += 1) {
    const stream = contents.lookup(index)
    if (stream instanceof PDFStream) streams.push(stream)
  }
  return streams
}

export { PDFRawStream }

/** 문서의 시작점(트레일러)이 없어진 파일에서 객체를 훑어 목차를 다시 만듭니다. */
export async function salvagePdf(bytes: Uint8Array): Promise<Uint8Array | null> {
  const { PDFParser, PDFWriter, ParseSpeeds } = await import('pdf-lib')
  try {
    const context = await PDFParser.forBytesWithOptions(copyBytes(bytes), ParseSpeeds.Fastest, false).parseDocument()
    if (context.trailerInfo.Encrypt) return null
    const catalog = context.enumerateIndirectObjects().reverse().find(([, item]) => item instanceof PDFDict && item.get(name('Type')) === name('Catalog') && item.has(name('Pages')))
    if (!catalog) return null
    context.trailerInfo.Root = catalog[0]
    return await PDFWriter.forContext(context, 50).serializeToBuffer()
  } catch {
    return null
  }
}
