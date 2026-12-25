/** 형식 사이를 잇는 공통 문서 모델. 내용·표 구조·기본 글자 모양을 담습니다. */
export type Run = { text: string; bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean; size?: number; color?: string }
export type Align = 'left' | 'center' | 'right' | 'justify'
export type Paragraph = { type: 'p'; runs: Run[]; align?: Align; heading?: number; list?: string }
export type Cell = { blocks: Block[]; colSpan: number; rowSpan: number; fill?: string }
export type Table = { type: 'table'; rows: Cell[][]; widths?: number[] }
export type Picture = { type: 'image'; bytes: Uint8Array; mime: string; width: number; height: number }
export type PageBreak = { type: 'break' }
export type Block = Paragraph | Table | Picture | PageBreak

export type ParsedDocument = { blocks: Block[]; warnings: string[]; page?: { width: number; height: number; margin: number } }

export const paragraph = (text: string, extra: Partial<Paragraph> = {}): Paragraph => ({ type: 'p', runs: text ? [{ text }] : [], ...extra })
export const plain = (item: Paragraph) => item.runs.map((run) => run.text).join('')

export const escapeXml = (text: string) =>
  // eslint-disable-next-line no-control-regex
  text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[<>&"]/g, (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[char]!)

export function blocksToText(blocks: Block[]): string {
  const lines: string[] = []
  for (const block of blocks) {
    if (block.type === 'p') lines.push(`${block.list ? `${block.list} ` : ''}${plain(block)}`)
    else if (block.type === 'table') {
      for (const row of block.rows) lines.push(row.map((cell) => blocksToText(cell.blocks).replace(/\s*\n\s*/g, ' ').trim()).join('\t'))
    } else if (block.type === 'break') lines.push('')
  }
  return lines.join('\n')
}

export function countBlocks(blocks: Block[]): { tables: number; merged: number; images: number; characters: number } {
  const total = { tables: 0, merged: 0, images: 0, characters: 0 }
  for (const block of blocks) {
    if (block.type === 'p') total.characters += plain(block).replace(/\s/g, '').length
    else if (block.type === 'image') total.images += 1
    else if (block.type === 'table') {
      total.tables += 1
      for (const cell of block.rows.flat()) {
        if (cell.colSpan > 1 || cell.rowSpan > 1) total.merged += 1
        const inner = countBlocks(cell.blocks)
        total.tables += inner.tables
        total.merged += inner.merged
        total.images += inner.images
        total.characters += inner.characters
      }
    }
  }
  return total
}

const toBase64 = (bytes: Uint8Array) => {
  let binary = ''
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000))
  return btoa(binary)
}

const HEADING_SIZE = [0, 18, 15, 13, 12, 11, 11]

/** 한글 엔진에 붙여 넣을 HTML */
export function blocksToHtml(blocks: Block[]): string {
  return blocks
    .map((block) => {
      if (block.type === 'break') return ''
      if (block.type === 'image') {
        return `<p><img src="data:${block.mime};base64,${toBase64(block.bytes)}" width="${Math.round(block.width / 0.75)}" height="${Math.round(block.height / 0.75)}"></p>`
      }
      if (block.type === 'table') {
        const total = block.widths?.reduce((sum, width) => sum + width, 0) ?? 0
        const rows = block.rows.map((row) => {
          const cells = row.map((cell) => {
            const inner = blocksToHtml(cell.blocks) || '<p></p>'
            return `<td${cell.colSpan > 1 ? ` colspan="${cell.colSpan}"` : ''}${cell.rowSpan > 1 ? ` rowspan="${cell.rowSpan}"` : ''}>${inner}</td>`
          })
          return `<tr>${cells.join('')}</tr>`
        })
        const columns = total > 0 ? `<colgroup>${block.widths!.map((width) => `<col style="width:${((width / total) * 100).toFixed(2)}%">`).join('')}</colgroup>` : ''
        return `<table border="1" style="width:100%">${columns}${rows.join('')}</table>`
      }
      const size = block.heading ? HEADING_SIZE[Math.min(6, block.heading)] : undefined
      const runs = block.runs.map((run) => {
        const style = [
          `font-size:${run.size ?? size ?? 10}pt`,
          run.color ? `color:${run.color}` : '',
          run.strike ? 'text-decoration:line-through' : run.underline ? 'text-decoration:underline' : '',
        ].filter(Boolean).join(';')
        const text = escapeXml(run.text).replace(/ {2}/g, '&nbsp; ').replace(/\n/g, '<br>')
        let html = `<span style="${style}">${text}</span>`
        if (run.bold || block.heading) html = `<b>${html}</b>`
        if (run.italic) html = `<i>${html}</i>`
        return html
      })
      return `<p style="text-align:${block.align ?? 'left'}">${block.list ? `<span style="font-size:${size ?? 10}pt">${escapeXml(block.list)} </span>` : ''}${runs.join('')}</p>`
    })
    .join('')
}

/** 행 병합을 풀어 각 칸의 실제 열 위치를 구합니다. */
export function gridOf(table: Table): { cell: Cell; row: number; column: number }[] {
  const taken = new Set<string>()
  const result: { cell: Cell; row: number; column: number }[] = []
  table.rows.forEach((row, rowIndex) => {
    let column = 0
    for (const cell of row) {
      while (taken.has(`${rowIndex}:${column}`)) column += 1
      result.push({ cell, row: rowIndex, column })
      for (let r = 0; r < cell.rowSpan; r += 1) for (let c = 0; c < cell.colSpan; c += 1) taken.add(`${rowIndex + r}:${column + c}`)
      column += cell.colSpan
    }
  })
  return result
}
