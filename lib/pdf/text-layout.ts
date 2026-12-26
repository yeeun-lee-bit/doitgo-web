/**
 * 편집 요소의 줄바꿈. 화면과 PDF가 이 함수의 결과를 그대로 그리므로 위치가 어긋나지 않습니다.
 * 사용자가 넣은 연속 공백, 앞 공백, 빈 줄을 유지합니다.
 */
export function layoutText(text: string, maxWidth: number, measure: (value: string) => number): string[] {
  const lines: string[] = []
  for (const paragraph of text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n')) {
    let line = ''
    // 단어와 그 뒤 공백을 한 덩어리로 다룹니다. 줄 끝 공백은 폭 계산에서 뺍니다.
    for (const token of paragraph.match(/\s+|\S+/g) ?? []) {
      if (/^\s/.test(token)) {
        line += token
        continue
      }
      if (measure(line + token) <= maxWidth) {
        line += token
        continue
      }
      if (line.trim()) {
        lines.push(line.replace(/\s+$/, ''))
        line = ''
      }
      for (const char of token) {
        if (line && measure(line + char) > maxWidth) {
          lines.push(line)
          line = ''
        }
        line += char
      }
    }
    lines.push(line.replace(/\s+$/, ''))
  }
  return lines
}
