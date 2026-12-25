import type { HwpDocument } from '@rhwp/core'
import { blocksToText, countBlocks } from '@/lib/convert/blocks'
import { parseHwpx } from '@/lib/convert/hwpx'
import { isInstalled, loadUserFonts } from '@/lib/fonts/user-fonts'
import { openHwp } from '@/lib/hwp/engine'
import { preserveHwpx } from '@/lib/hwp/preserve'
import { tr } from '@/lib/i18n'

export type CellPath = { controlIndex: number; cellIndex: number; cellParaIndex: number }[]
type Hit = { sectionIndex: number; paragraphIndex: number; charOffset: number; parentParaIndex?: number; cellPath?: CellPath; cursorRect?: { x: number; y: number } }
export type Target = { section: number; paragraph: number; path: CellPath | null; text: string; page: number; x: number; y: number }
export type TableAction = 'row-add' | 'row-delete' | 'column-add' | 'column-delete'
export type Field = { fieldId: number; name: string; guide: string; value: string }
export type CheckMark = { index: number; length: number; checked: boolean; label: string }
export type FontUse = { name: string; installed: boolean; measured: boolean }
export type Picture = { bytes: Uint8Array; extension: 'png' | 'jpg'; width: number; height: number; name: string }
export type SaveReport = { bytes: Uint8Array; pageCount: number; method: 'preserved' | 'engine'; changedParagraphs?: number; notes: string[] }

const ok = (json: string) => (JSON.parse(json) as { ok?: boolean }).ok !== false
const HU_PER_PX = 75
const HU_PER_MM = 7200 / 25.4

export const ON = ['☑', '■', '√', '●'] as const
export type OnMark = (typeof ON)[number]
const BOX = /\[\s*[√✓vV○●■]?\s*\]|\(\s*[√✓vV○●■]?\s*\)|[□☐■☑☒○◯●]/g

/** 문단 안의 확인란과 뒤따르는 말. "( )"처럼 빈 괄호도 확인란으로 봅니다. */
export function findChecks(text: string): CheckMark[] {
  const found = [...text.matchAll(BOX)].map((match) => ({ index: match.index, length: match[0].length, raw: match[0] }))
  const boxed = found.some((item) => /[□☐☑☒]/.test(item.raw))
  return found.flatMap((item, order) => {
    // 글머리표로 쓰인 ■ ○ ●는 확인란이 아닙니다. 같은 문단에 빈 네모가 있을 때만 확인란으로 셉니다.
    if (/^[■●○◯]$/.test(item.raw) && !boxed && found.length < 2) return []
    const start = item.index + item.length
    const label = text.slice(start, found[order + 1]?.index ?? text.length).replace(/[\s:·,]+/g, ' ').trim().slice(0, 16)
    return [{ index: item.index, length: item.length, checked: /[■☑☒●√✓vV]/.test(item.raw) || (/^[[(]/.test(item.raw) && /○/.test(item.raw)), label }]
  })
}

/** 확인란 하나를 켜거나 끕니다. 괄호 안 빈칸 수는 그대로 두어 줄이 밀리지 않게 합니다. */
export function toggleCheck(text: string, check: CheckMark, mark: OnMark): string {
  const raw = text.slice(check.index, check.index + check.length)
  let next: string
  if (/^[[(]/.test(raw)) {
    const inner = raw.slice(1, -1)
    next = check.checked ? inner.replace(/[√✓vV○●■]/, ' ') : inner.length === 0 ? '√' : inner.replace(/^(\s*?)\s(\s*)$/, (_, a: string, b: string) => `${a}√${b}`)
    if (!check.checked && inner.length > 1) {
      const middle = Math.floor(inner.length / 2)
      next = `${inner.slice(0, middle)}√${inner.slice(middle + 1)}`
    }
    next = `${raw[0]}${next}${raw[raw.length - 1]}`
  } else next = check.checked ? (raw === '●' ? '○' : '□') : mark
  return text.slice(0, check.index) + next + text.slice(check.index + check.length)
}

export type Shape = { text: string; counts: ReturnType<typeof countBlocks> }
export function shapeOf(doc: HwpDocument): Shape {
  const parsed = parseHwpx(doc.exportHwpx())
  return { counts: countBlocks(parsed.blocks), text: blocksToText(parsed.blocks) }
}

/** 열려 있는 한글 문서 하나. 화면과 시험이 같은 코드를 씁니다. */
export class HwpSession {
  private undoList: number[] = []
  private redoList: number[] = []

  private constructor(
    readonly name: string,
    readonly doc: HwpDocument,
    readonly format: 'hwp' | 'hwpx',
    private original: Uint8Array,
    private baseline: Uint8Array | null,
    private password: boolean,
  ) {}

  /** source: 초안을 이어서 열 때, 처음 열었던 원본 파일 */
  static async open(name: string, bytes: Uint8Array, password?: string, source?: Uint8Array): Promise<HwpSession> {
    await loadUserFonts()
    const doc = await openHwp(bytes, password)
    const format = doc.getSourceFormat().toLowerCase().includes('hwpx') ? 'hwpx' : 'hwp'
    let baseline: Uint8Array | null = null
    if (format === 'hwpx' && password === undefined) {
      if (source) {
        const first = await openHwp(source)
        baseline = first.exportHwpx()
        first.free()
      } else baseline = doc.exportHwpx()
    }
    return new HwpSession(name, doc, format, source ?? bytes, baseline, password !== undefined)
  }

  get pageCount() {
    return this.doc.pageCount()
  }
  get canUndo() {
    return this.undoList.length > 0
  }
  get canRedo() {
    return this.redoList.length > 0
  }
  get source() {
    return this.original
  }

  pageSize(index: number): { width: number; height: number } {
    return JSON.parse(this.doc.getPageInfo(index)) as { width: number; height: number }
  }

  private read(section: number, paragraph: number, path: CellPath | null): string {
    if (!path) return this.doc.getTextRange(section, paragraph, 0, this.doc.getParagraphLength(section, paragraph))
    const json = JSON.stringify(path)
    return this.doc.getTextInCellByPath(section, paragraph, json, 0, this.doc.getCellParagraphLengthByPath(section, paragraph, json))
  }

  /** 누른 자리의 문단이나 표 칸 */
  pick(page: number, x: number, y: number): Target {
    const hit = JSON.parse(this.doc.hitTest(page, x, y)) as Hit
    const path = hit.cellPath?.length ? hit.cellPath : null
    const [section, paragraph] = [hit.sectionIndex, path ? hit.parentParaIndex! : hit.paragraphIndex]
    return { section, paragraph, path, text: this.read(section, paragraph, path), page, x: hit.cursorRect?.x ?? x, y: hit.cursorRect?.y ?? y }
  }

  /** 편집을 적용하고, 예상과 다르게 표나 그림이 바뀌었으면 즉시 되돌립니다. */
  private apply(action: () => void, pictures = 0, tables: number | null = null): void {
    const snapshot = this.doc.saveSnapshot()
    try {
      const before = shapeOf(this.doc).counts
      action()
      const after = shapeOf(this.doc).counts
      // 표 자체를 고치는 편집은 표 개수만 예상과 맞는지 봅니다. 병합 칸 수는 줄을 더하거나 빼면 달라질 수 있습니다.
      if (after.tables !== before.tables + (tables ?? 0) || (tables === null && after.merged !== before.merged) || after.images !== before.images + pictures) throw new Error(tr("표나 그림이 함께 바뀌는 편집이라 되돌렸습니다."))
    } catch (error) {
      this.doc.restoreSnapshot(snapshot)
      this.doc.discardSnapshot(snapshot)
      // 엔진은 문자열로 오류를 던지기도 합니다.
      throw error instanceof Error && error.message ? error : new Error(tr("이 자리에서는 이 편집을 할 수 없습니다."))
    }
    this.undoList.push(snapshot)
    for (const id of this.undoList.splice(0, Math.max(0, this.undoList.length - 30))) this.doc.discardSnapshot(id)
    this.redoList.splice(0).forEach((id) => this.doc.discardSnapshot(id))
  }

  private step(from: number[], to: number[]): boolean {
    const id = from.pop()
    if (id === undefined) return false
    to.push(this.doc.saveSnapshot())
    this.doc.restoreSnapshot(id)
    this.doc.discardSnapshot(id)
    return true
  }
  undo() {
    return this.step(this.undoList, this.redoList)
  }
  redo() {
    return this.step(this.redoList, this.undoList)
  }

  /** 달라진 글자만 바꿔 나머지 글자의 모양을 유지합니다. */
  write(target: Target, next: string): void {
    const value = next.replace(/\r\n?/g, '\n')
    if (value === target.text) return
    const [before, after] = [[...target.text], [...value]]
    let head = 0
    while (head < before.length && head < after.length && before[head] === after[head]) head += 1
    let tail = 0
    while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail += 1
    const removed = before.length - head - tail
    const inserted = after.slice(head, after.length - tail).join('')
    const { doc } = this
    const path = target.path ? JSON.stringify(target.path) : null
    this.apply(() => {
      const results: string[] = []
      if (removed > 0) results.push(path ? doc.deleteTextInCellByPath(target.section, target.paragraph, path, head, removed) : doc.deleteText(target.section, target.paragraph, head, removed))
      if (inserted) results.push(path ? doc.insertTextInCellByPath(target.section, target.paragraph, path, head, inserted) : doc.insertText(target.section, target.paragraph, head, inserted))
      if (!results.every(ok) || this.read(target.section, target.paragraph, target.path) !== value) throw new Error(tr("이 위치의 글자는 바꿀 수 없습니다."))
    })
  }

  fields(): Field[] {
    try {
      const list = JSON.parse(this.doc.getFieldList()) as (Partial<Field> & { fieldType?: string })[]
      return list.filter((item) => typeof item.fieldId === 'number' && (!item.fieldType || /click/i.test(item.fieldType))).map((item) => ({ fieldId: item.fieldId!, name: item.name ?? '', guide: item.guide ?? '', value: item.value ?? '' }))
    } catch {
      return []
    }
  }
  setField(id: number, value: string): void {
    this.apply(() => {
      if (!ok(this.doc.setFieldValue(id, value))) throw new Error(tr("이 위치의 글자는 바꿀 수 없습니다."))
    })
  }

  replaceAll(query: string, replacement: string): number {
    let count = 0
    this.apply(() => {
      count = (JSON.parse(this.doc.replaceAll(query, replacement, true)) as { count?: number }).count ?? 0
      if (count === 0) throw new Error(tr("찾는 글자가 없습니다."))
    })
    return count
  }

  private tableSize(target: Target): { rowCount: number; colCount: number } {
    return JSON.parse(this.doc.getTableDimensionsByPath(target.section, target.paragraph, JSON.stringify(target.path))) as { rowCount: number; colCount: number }
  }

  /** 고른 칸을 기준으로 줄이나 칸을 더하거나 뺍니다. */
  changeTable(target: Target, action: TableAction): void {
    if (!target.path) throw new Error(tr("표 안의 칸을 먼저 눌러 주세요."))
    const path = JSON.stringify(target.path)
    const { doc } = this
    const cell = JSON.parse(doc.getCellInfoByPath(target.section, target.paragraph, path)) as { row: number; col: number; rowSpan?: number; colSpan?: number }
    const before = this.tableSize(target)
    if ((action === 'row-delete' && before.rowCount < 2) || (action === 'column-delete' && before.colCount < 2)) throw new Error(tr("마지막 한 줄은 지울 수 없습니다."))
    const [lastRow, lastColumn] = [cell.row + (cell.rowSpan ?? 1) - 1, cell.col + (cell.colSpan ?? 1) - 1]
    this.apply(() => {
      const result =
        action === 'row-add' ? doc.insertTableRowByPath(target.section, target.paragraph, path, lastRow, true)
        : action === 'row-delete' ? doc.deleteTableRowByPath(target.section, target.paragraph, path, cell.row)
        : action === 'column-add' ? doc.insertTableColumnByPath(target.section, target.paragraph, path, lastColumn, true)
        : doc.deleteTableColumnByPath(target.section, target.paragraph, path, cell.col)
      if (!ok(result)) throw new Error(tr("이 표는 여기서 바꿀 수 없습니다."))
      // 첫 칸은 어떤 편집 뒤에도 남으므로 그 칸으로 크기를 다시 셉니다.
      const first = { ...target, path: [...target.path!.slice(0, -1), { ...target.path![target.path!.length - 1], cellIndex: 0, cellParaIndex: 0 }] }
      const after = this.tableSize(first)
      const step = action.endsWith('add') ? 1 : -1
      if (after.rowCount - before.rowCount !== (action.startsWith('row') ? step : 0) || after.colCount - before.colCount !== (action.startsWith('column') ? step : 0)) throw new Error(tr("이 표는 여기서 바꿀 수 없습니다."))
    }, 0, 0)
  }

  /** 고른 문단 뒤에 빈 표를 넣습니다. */
  insertTable(target: Target, rows: number, columns: number): void {
    if (target.path) throw new Error(tr("표 밖의 문단을 눌러 주세요."))
    this.apply(() => {
      const made = this.doc.createTableEx(JSON.stringify({ sectionIdx: target.section, paraIdx: target.paragraph, charOffset: this.doc.getParagraphLength(target.section, target.paragraph), rowCount: Math.max(1, Math.min(50, rows)), colCount: Math.max(1, Math.min(20, columns)) }))
      if (!ok(made)) throw new Error(tr("이 자리에는 표를 넣을 수 없습니다."))
    }, 0, 1)
  }

  /** 누른 자리에 양식 확인란이 있으면 켜거나 끕니다. */
  toggleFormAt(page: number, x: number, y: number): boolean {
    const form = JSON.parse(this.doc.getFormObjectAt(page, x, y)) as { found?: boolean; sec: number; para: number; ci: number; formType?: string; value?: number; cell?: { tablePara: number; tableCi: number; cellIdx: number; cellPara: number } }
    if (!form.found || !/check|radio/i.test(form.formType ?? '')) return false
    const value = { value: form.value ? 0 : 1 }
    this.apply(() => {
      const result = form.cell
        ? this.doc.setFormValueInCellEx(JSON.stringify({ sec: form.sec, ...form.cell, formCi: form.ci, value }))
        : this.doc.setFormValue(form.sec, form.para, form.ci, JSON.stringify(value))
      if (!ok(result)) throw new Error(tr("이 확인란은 바꿀 수 없습니다."))
    })
    return true
  }

  /** 서명이나 도장을 누른 자리 가운데에, 글자 앞에 띄워 놓습니다. 글은 밀리지 않습니다. */
  stamp(page: number, x: number, y: number, picture: Picture, widthMm: number): void {
    const width = Math.round(widthMm * HU_PER_MM)
    const height = Math.round((width * picture.height) / picture.width)
    const hit = JSON.parse(this.doc.hitTest(page, x, y)) as Hit
    const path = hit.cellPath?.length ? JSON.stringify(hit.cellPath) : ''
    const size = this.pageSize(page)
    const place = (value: number, length: number, room: number) => Math.round(Math.max(0, Math.min(value * HU_PER_PX - length / 2, room * HU_PER_PX - length)))
    const pages = this.pageCount
    this.apply(() => {
      const made = JSON.parse(this.doc.insertPictureEx(JSON.stringify({
        sectionIdx: hit.sectionIndex, paraIdx: path ? hit.parentParaIndex : hit.paragraphIndex, charOffset: 0, cellPath: path, width, height,
        naturalWidthPx: picture.width, naturalHeightPx: picture.height, extension: picture.extension, description: picture.name,
        paperOffsetXHu: place(x, width, size.width), paperOffsetYHu: place(y, height, size.height),
      }), picture.bytes)) as { ok?: boolean; paraIdx: number; controlIdx: number }
      if (!made.ok) throw new Error(tr("이 자리에는 그림을 넣을 수 없습니다."))
      this.doc.setPictureProperties(hit.sectionIndex, made.paraIdx, made.controlIdx, JSON.stringify({ textWrap: 'InFrontOfText' }))
      // 여러 쪽에 걸친 표에서는 다른 쪽에 놓일 수 있어, 실제로 그 자리에 있는지 확인합니다.
      const layout = JSON.parse(this.doc.getPageControlLayout(page)) as { controls?: Record<string, number>[] } | Record<string, number>[]
      const list = Array.isArray(layout) ? layout : (layout.controls ?? [])
      const placed = list.find((item) => item.secIdx === hit.sectionIndex && item.paraIdx === made.paraIdx && item.controlIdx === made.controlIdx)
      if (!placed || Math.abs(placed.x + placed.w / 2 - x) > placed.w || Math.abs(placed.y + placed.h / 2 - y) > placed.h) throw new Error(tr("여러 쪽에 걸친 표라 이 자리에 놓을 수 없습니다. 표 밖이나 표가 시작되는 쪽에 놓아 주세요."))
      if (this.pageCount !== pages) throw new Error(tr("그림 때문에 쪽수가 바뀌어 되돌렸습니다."))
    }, 1)
  }

  /** 문서가 실제로 쓰는 글꼴과 이 기기에 있는지 여부 */
  fonts(limit = 12): FontUse[] {
    this.doc.setAnnotateMetricFont(true)
    const found = new Map<string, boolean>()
    try {
      for (let index = 0; index < Math.min(limit, this.pageCount); index += 1) {
        for (const [tag] of this.doc.renderPageSvg(index).matchAll(/<text [^>]*>/g)) {
          const name = tag.match(/font-family="([^"]*)"/)?.[1]?.split(',')[0]?.replace(/&apos;|'|&quot;/g, '').trim()
          if (name && !found.has(name)) found.set(name, /data-metric-font="[^"]+"/.test(tag))
        }
      }
    } finally {
      this.doc.setAnnotateMetricFont(false)
    }
    return [...found].map(([name, measured]) => ({ name, measured, installed: isInstalled(name) }))
  }

  /** 비정상 종료에 대비한 초안. 검사 없이 빠르게 만듭니다. */
  draft(): Uint8Array {
    return this.format === 'hwpx' ? this.doc.exportHwpx() : this.doc.exportHwp()
  }

  /** 저장할 파일을 만들고, 다시 열어 화면의 내용과 같은지 확인한 뒤에만 돌려줍니다. */
  async save(format: 'hwp' | 'hwpx'): Promise<SaveReport> {
    const expected = shapeOf(this.doc)
    const pages = this.pageCount
    const notes: string[] = []
    let bytes: Uint8Array | null = null
    let method: SaveReport['method'] = 'engine'
    let changedParagraphs: number | undefined
    if (format === 'hwpx' && this.format === 'hwpx' && this.baseline) {
      try {
        const kept = preserveHwpx({ original: this.original, baseline: this.baseline, edited: this.doc.exportHwpx() })
        await this.check(kept.bytes, expected)
        bytes = kept.bytes
        method = 'preserved'
        changedParagraphs = kept.changedParagraphs
      } catch (error) {
        console.warn('[DOITGO] preserving save unavailable', error)
        bytes = null
        method = 'engine'
        notes.push(tr("원본에서 고친 곳만 바꾸는 저장을 쓸 수 없어 문서를 새로 썼습니다. 일부 숨은 정보(책갈피, 글자 스타일 이름)가 빠질 수 있습니다."))
      }
    }
    bytes ??= format === 'hwpx' ? this.doc.exportHwpx() : this.doc.exportHwp()
    const reopened = await this.check(bytes, expected)
    if (reopened !== pages) notes.push(tr("다시 열었을 때 쪽수가 {0}쪽에서 {1}쪽으로 달라졌습니다. 배치를 확인해 주세요.", [pages, reopened]))
    if (this.password) notes.push(tr("저장한 파일에는 비밀번호가 걸려 있지 않습니다."))
    if (format !== this.format) notes.push(tr("형식이 바뀌었습니다({0} → {1}). 표와 줄바꿈을 확인해 주세요.", [this.format.toUpperCase(), format.toUpperCase()]))
    return { bytes, pageCount: reopened, method, changedParagraphs, notes }
  }

  private async check(bytes: Uint8Array, expected: Shape): Promise<number> {
    const again = await openHwp(bytes)
    try {
      const actual = shapeOf(again)
      if (actual.text !== expected.text || JSON.stringify(actual.counts) !== JSON.stringify(expected.counts)) throw new Error(tr("저장한 파일을 다시 열어 비교했더니 내용이 달라 저장을 멈췄습니다. 다른 형식으로 저장해 보세요."))
      return again.pageCount()
    } finally {
      again.free()
    }
  }

  close(): void {
    this.doc.free()
  }
}
