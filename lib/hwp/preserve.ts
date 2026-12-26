import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate'

/**
 * HWPX 원본 보존 저장.
 *
 * 엔진이 문서를 통째로 다시 쓰면 글자 스타일 이름, 책갈피, 음영색 표기처럼 화면에 안 보이는 값이 달라집니다.
 * 그래서 엔진 결과는 "무엇이 바뀌었는지" 찾는 데만 쓰고, 실제 저장은 원본 파일에서 바뀐 문단만 고칩니다.
 * 바뀌지 않은 파일은 바이트까지 그대로 둡니다.
 */
export type PreserveResult = { bytes: Uint8Array; changedParagraphs: number; addedPictures: number }

export class CannotPreserve extends Error {
  constructor(readonly reason: string) {
    super(reason)
    this.name = 'CannotPreserve'
  }
}

type Files = Record<string, Uint8Array>
const HP = 'http://www.hancom.co.kr/hwpml/2011/paragraph'
const FORMS = ['checkBtn', 'radioBtn', 'btn', 'edit', 'comboBox', 'listBox', 'scrollBar']

function parse(bytes: Uint8Array, name: string): Document {
  const doc = new DOMParser().parseFromString(strFromU8(bytes), 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) throw new CannotPreserve(`xml ${name}`)
  return doc
}
const sections = (files: Files) =>
  Object.keys(files).filter((name) => /^Contents\/section\d+\.xml$/.test(name)).sort((a, b) => parseInt(a.replace(/\D/g, ''), 10) - parseInt(b.replace(/\D/g, ''), 10))
const paragraphs = (doc: Document) => Array.from(doc.getElementsByTagNameNS('*', 'p')).filter((node) => /\/paragraph$/.test(node.namespaceURI ?? ''))

/** 문단 바로 아래의 글자와 개체. 표 안의 문단은 따로 셉니다. */
type Token = { key: string; run: Element; text?: Text; offset?: number; node: Node }

function tokens(paragraph: Element): Token[] {
  const list: Token[] = []
  for (const run of Array.from(paragraph.children)) {
    if (run.localName !== 'run') continue
    for (const item of Array.from(run.children)) {
      if (item.localName !== 't') {
        const inner = item.localName === 'ctrl' ? (item.firstElementChild?.localName ?? 'ctrl') : item.localName
        list.push({ key: `<${inner}>`, run, node: item })
        continue
      }
      for (const child of Array.from(item.childNodes)) {
        if (child.nodeType === 3 || child.nodeType === 4) {
          const text = child as Text
          // 짝을 이루는 문자는 하나로 다룹니다.
          let offset = 0
          for (const char of text.data) {
            list.push({ key: char, run, text, offset, node: text })
            offset += char.length
          }
        } else if (child.nodeType === 1) {
          const name = (child as Element).localName
          // 형광펜 표시처럼 자리를 차지하지 않는 부호는 비교에서 뺍니다.
          if (!/^(markpen|titleMark|insert|delete)/.test(name)) list.push({ key: name === 'nbSpace' ? '\u00a0' : name === 'tab' ? '\t' : name === 'lineBreak' ? '\n' : `<${name}>`, run, node: child })
        }
      }
    }
  }
  return list
}
const signature = (list: Token[]) => list.map((token) => token.key).join('\u0001')

/** 두 문단에서 달라진 가운데 부분 */
function difference(before: Token[], after: Token[]): { head: number; removed: number; inserted: Token[] } {
  let head = 0
  while (head < before.length && head < after.length && before[head].key === after[head].key) head += 1
  let tail = 0
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail].key === after[after.length - 1 - tail].key) tail += 1
  return { head, removed: before.length - head - tail, inserted: after.slice(head, after.length - tail) }
}

export function preserveHwpx(input: { original: Uint8Array; baseline: Uint8Array; edited: Uint8Array }): PreserveResult {
  const original = unzipSync(input.original)
  const baseline = unzipSync(input.baseline)
  const edited = unzipSync(input.edited)
  const names = sections(original)
  if (names.join() !== sections(baseline).join() || names.join() !== sections(edited).join()) throw new CannotPreserve('sections')

  const output: Files = { ...original }
  const pictures: { from: string; id: string; name: string; type: string }[] = []
  let changedParagraphs = 0
  let addedPictures = 0
  const packageDoc = parse(original['Contents/content.hpf'] ?? new Uint8Array(), 'content.hpf')
  const editedPackage = parse(edited['Contents/content.hpf'] ?? new Uint8Array(), 'content.hpf')
  const itemsOf = (doc: Document) => Array.from(doc.getElementsByTagNameNS('*', 'item'))
  const usedIds = new Set(itemsOf(packageDoc).map((item) => item.getAttribute('id') ?? ''))

  /** 엔진이 새로 넣은 그림을 원본 묶음에 등록하고 새 번호를 돌려줍니다. */
  const adoptPicture = (reference: string): string => {
    const known = pictures.find((item) => item.from === reference)
    if (known) return known.id
    const source = itemsOf(editedPackage).find((item) => item.getAttribute('id') === reference)
    const href = source?.getAttribute('href') ?? ''
    const data = edited[href] ?? edited[`Contents/${href}`]
    if (!source || !data) throw new CannotPreserve('picture data')
    let number = 1
    const extension = href.split('.').pop() ?? 'png'
    while (usedIds.has(`image${number}`) || Object.keys(output).some((name) => name.toLowerCase().startsWith(`bindata/image${number}.`))) number += 1
    const picture = { from: reference, id: `image${number}`, name: `BinData/image${number}.${extension}`, type: source.getAttribute('media-type') ?? 'image/png' }
    usedIds.add(picture.id)
    output[picture.name] = data
    pictures.push(picture)
    return picture.id
  }

  for (const name of names) {
    const [source, base, next] = [original, baseline, edited].map((files) => parse(files[name], name))
    const [sourceList, baseList, nextList] = [source, base, next].map(paragraphs)
    if (sourceList.length !== baseList.length || baseList.length !== nextList.length) throw new CannotPreserve('paragraph count')
    const maxId = { value: Math.max(0, ...Array.from(source.getElementsByTagName('*')).map((node) => Number(node.getAttribute('zOrder')) || 0)) }
    let touched = false

    for (let index = 0; index < baseList.length; index += 1) {
      const baseTokens = tokens(baseList[index])
      const nextTokens = tokens(nextList[index])
      if (signature(baseTokens) !== signature(nextTokens)) {
        const sourceTokens = tokens(sourceList[index])
        // 원본을 엔진과 같은 뜻으로 읽었는지 먼저 확인합니다.
        if (signature(sourceTokens) !== signature(baseTokens)) throw new CannotPreserve(`paragraph ${index}`)
        patch(source, sourceList[index], sourceTokens, difference(baseTokens, nextTokens))
        touched = true
        changedParagraphs += 1
      }
      if (copyFormValues(sourceList[index], baseList[index], nextList[index])) touched = true
    }
    if (touched) output[name] = strToU8(serialize(source, original[name]))

    function patch(doc: Document, paragraph: Element, list: Token[], change: ReturnType<typeof difference>) {
      const doomed = list.slice(change.head, change.head + change.removed)
      if (doomed.some((token) => token.key.length > 2 && token.key.startsWith('<') && !token.text)) throw new CannotPreserve('object removed')
      const before = list[change.head - 1]
      const after = list[change.head + change.removed]
      // 지울 글자의 모양을 잇는 것이 자연스러우므로 지우는 첫 글자 자리에 넣습니다.
      const anchor = doomed.find((token) => token.text) ?? null
      insert()
      remove()
      // 줄 나눔 기록은 글자가 바뀌면 틀린 값이 되므로 지웁니다. 한글이 열 때 다시 계산합니다.
      if (doomed.length > 0 || change.inserted.some((token) => token.text)) for (const child of Array.from(paragraph.children)) if (child.localName === 'linesegarray') child.remove()

      function insert() {
        // 넣을 내용을 글자 묶음과 개체로 나눕니다.
        const parts: (string | Element)[] = []
        for (const token of change.inserted) {
          if (token.text) {
            const last = parts[parts.length - 1]
            if (typeof last === 'string' && last !== '\n') parts[parts.length - 1] = last + token.key
            else parts.push(token.key)
          } else if (token.key === '\n') parts.push('\n')
          else if (token.key === '<pic>') parts.push(clonePicture(token.node as Element))
          else throw new CannotPreserve(`insert ${token.key}`)
        }
        if (parts.length === 0) return
        if (parts.length === 1 && typeof parts[0] === 'string') {
          const target = anchor ?? (before?.text ? before : after?.text ? after : null)
          if (target?.text) {
            const at = target === before ? target.offset! + target.key.length : target.offset!
            target.text.insertData(at, parts[0])
            const shift = parts[0].length
            for (const token of list) if (token.text === target.text && token.offset! >= at) token.offset! += shift
            return
          }
        }
        if (parts.every((part) => typeof part === 'string')) {
          // 줄바꿈이 섞인 글자는 글자 묶음 안에서 정확한 자리에 끼웁니다.
          const inText = (token: Token | undefined) => (token && !token.text && (token.node.parentNode as Element | null)?.localName === 't' ? token.node : null)
          const target = anchor ?? (before?.text ? before : after?.text ? after : null)
          let place: { parent: Node; next: Node | null } | null = null
          if (target?.text) {
            const whole = target.text
            const at = target === before ? target.offset! + target.key.length : target.offset!
            const rest = whole.splitText(at)
            for (const token of list) {
              if (token.text !== whole || token.offset! < at) continue
              token.text = rest
              token.node = rest
              token.offset! -= at
            }
            place = { parent: rest.parentNode!, next: rest }
          } else if (inText(before)) place = { parent: before.node.parentNode!, next: before.node.nextSibling }
          else if (inText(after)) place = { parent: after!.node.parentNode!, next: after!.node }
          if (place) {
            for (const node of inline(parts as string[], place.parent as Element)) place.parent.insertBefore(node, place.next)
            return
          }
        }
        const run = before?.run ?? after?.run ?? Array.from(paragraph.children).find((child) => child.localName === 'run')
        if (!run) throw new CannotPreserve('no run')
        // 글자 한가운데에 그림을 넣는 경우는 없도록, 개체는 이어진 글자 앞이나 뒤에 놓습니다.
        const hold = (token: Token | undefined) => (token?.text ? (token.text.parentNode as Element) : (token?.node as Element | undefined))
        const outer = (node: Element | undefined) => (node && node.parentNode !== run && node.parentNode?.parentNode === run ? (node.parentNode as Element) : node)
        const previous = before && before.run === run ? outer(hold(before)) : undefined
        const following = !previous && after && after.run === run ? outer(hold(after)) : undefined
        let point: Node | null = previous ? previous.nextSibling : (following ?? null)
        if (previous && before?.text && after?.text === before.text) point = previous
        const prefixName = run.prefix ? `${run.prefix}:t` : 't'
        let open: Element | null = null
        for (const part of parts) {
          if (typeof part !== 'string') {
            run.insertBefore(part, point)
            open = null
            continue
          }
          if (!open) run.insertBefore((open = doc.createElementNS(run.namespaceURI ?? HP, prefixName)), point)
          for (const node of inline([part], open)) open.appendChild(node)
        }
      }
      function inline(items: string[], parent: Element): Node[] {
        return items.map((item) => (item === '\n' ? doc.createElementNS(parent.namespaceURI ?? HP, parent.prefix ? `${parent.prefix}:lineBreak` : 'lineBreak') : doc.createTextNode(item)))
      }
      function remove() {
        for (const token of [...doomed].reverse()) {
          if (token.text) token.text.deleteData(token.offset!, token.key.length)
          else token.node.parentNode?.removeChild(token.node)
        }
      }
      function clonePicture(node: Element): Element {
        const copy = doc.importNode(node, true)
        for (const image of Array.from(copy.getElementsByTagNameNS('*', 'img'))) image.setAttribute('binaryItemIDRef', adoptPicture(image.getAttribute('binaryItemIDRef') ?? ''))
        maxId.value += 1
        copy.setAttribute('zOrder', String(maxId.value))
        const id = String(1_000_000_000 + Math.floor(Math.random() * 900_000_000))
        copy.setAttribute('id', id)
        copy.setAttribute('instid', id)
        addedPictures += 1
        return copy
      }
    }
  }

  if (pictures.length > 0) {
    const manifest = packageDoc.getElementsByTagNameNS('*', 'manifest')[0]
    if (!manifest) throw new CannotPreserve('manifest')
    for (const picture of pictures) {
      const item = packageDoc.createElementNS(manifest.namespaceURI, manifest.prefix ? `${manifest.prefix}:item` : 'item')
      item.setAttribute('id', picture.id)
      item.setAttribute('href', picture.name)
      item.setAttribute('media-type', picture.type)
      item.setAttribute('isEmbeded', '1')
      manifest.appendChild(item)
    }
    output['Contents/content.hpf'] = strToU8(serialize(packageDoc, original['Contents/content.hpf']))
  }
  // 미리보기에는 고치기 전 글자가 남아 있으므로 글자는 새 내용으로 바꾸고, 그림은 가리키는 곳이 없을 때 뺍니다.
  if (changedParagraphs > 0) {
    if (output['Preview/PrvText.txt']) output['Preview/PrvText.txt'] = edited['Preview/PrvText.txt'] ?? new Uint8Array()
    const listed = ['META-INF/container.xml', 'META-INF/manifest.xml', 'Contents/content.hpf'].some((file) => original[file] && strFromU8(original[file]).includes('PrvImage'))
    if (output['Preview/PrvImage.png'] && !listed) delete output['Preview/PrvImage.png']
  }

  const packed: Zippable = {}
  // mimetype은 압축하지 않고 맨 앞에 두어야 합니다.
  if (output.mimetype) packed.mimetype = [output.mimetype, { level: 0 }]
  for (const [name, data] of Object.entries(output)) if (name !== 'mimetype') packed[name] = [data, { level: /\.(png|jpe?g|gif)$/i.test(name) ? 0 : 6 }]
  return { bytes: zipSync(packed), changedParagraphs, addedPictures }
}

/** 양식 개체(확인란 등)의 값만 옮깁니다. */
function copyFormValues(source: Element, base: Element, next: Element): boolean {
  let changed = false
  const own = (paragraph: Element) =>
    Array.from(paragraph.children).filter((run) => run.localName === 'run').flatMap((run) => Array.from(run.children).filter((item) => FORMS.includes(item.localName)))
  const [from, before, after] = [own(source), own(base), own(next)]
  if (before.length !== after.length || from.length !== before.length) return false
  before.forEach((item, index) => {
    for (const { name, value } of Array.from(after[index].attributes)) {
      if (item.getAttribute(name) !== value && /value|selected|checked/i.test(name)) {
        from[index].setAttribute(name, value)
        changed = true
      }
    }
    const [oldText, newText] = [item, after[index]].map((node) => node.getElementsByTagNameNS('*', 'text')[0]?.textContent ?? null)
    if (oldText !== newText && newText !== null) {
      const target = from[index].getElementsByTagNameNS('*', 'text')[0]
      if (target) {
        target.textContent = newText
        changed = true
      }
    }
  })
  return changed
}

/** 원본의 XML 선언을 그대로 씁니다. */
function serialize(doc: Document, source: Uint8Array): string {
  const text = new XMLSerializer().serializeToString(doc)
  const declaration = strFromU8(source.subarray(0, 200)).match(/^\uFEFF?<\?xml[^>]*\?>\s*/)?.[0] ?? ''
  const body = text.replace(/^<\?xml[^>]*\?>\s*/, '')
  // 빈 문단을 <hp:p/>로 줄여 쓰면 건너뛰는 프로그램이 있어, 원본이 그렇게 쓰지 않았다면 풀어서 씁니다.
  const short = /<((?:\w+:)?p)(\s[^<>]*?)?\/>/g
  return declaration + (short.test(strFromU8(source)) ? body : body.replace(short, '<$1$2></$1>'))
}
