/**
 * 글자 너비를 재서 줄을 나눕니다. 편집기 화면과 PDF 저장이 모두 이 함수를 씁니다.
 * 띄어쓰기에서 먼저 나누고, 한 줄보다 긴 단어만 글자 단위로 나눕니다. 연속된 공백은 유지합니다.
 */
export function wrapText(
  text: string,
  maxWidth: number,
  measure: (value: string) => number,
): string[] {
  const lines: string[] = []

  for (const paragraph of text.split(/\r\n?|\n/)) {
    if (!paragraph.trim()) {
      lines.push('')
      continue
    }
    let current = ''
    let width = 0
    let gap = ''
    let gapWidth = 0

    for (const token of paragraph.match(/\s+|\S+/g) ?? []) {
      const tokenWidth = measure(token)
      if (!token.trim()) {
        gap = token
        gapWidth = tokenWidth
        continue
      }
      if (width + gapWidth + tokenWidth <= maxWidth) {
        current += gap + token
        width += gapWidth + tokenWidth
      } else {
        if (current) lines.push(current)
        current = ''
        width = 0
        for (const char of token) {
          const charWidth = measure(char)
          if (current && width + charWidth > maxWidth) {
            lines.push(current)
            current = ''
            width = 0
          }
          current += char
          width += charWidth
        }
      }
      gap = ''
      gapWidth = 0
    }
    if (current) lines.push(current)
  }

  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()
  return lines
}
