/**
 * Wraps text to a pixel/point width with a measure callback.
 * Latin words are kept together when possible; long tokens (Korean without spaces) break by character.
 */
export function wrapText(
  text: string,
  maxWidth: number,
  measure: (value: string) => number,
): string[] {
  const lines: string[] = []
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n')

  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) {
      lines.push('')
      continue
    }
    const words = paragraph.split(/\s+/).filter(Boolean)
    let current = ''

    const flush = () => {
      if (current) {
        lines.push(current.replace(/\s+$/, ''))
        current = ''
      }
    }

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word
      if (measure(candidate) <= maxWidth) {
        current = candidate
        continue
      }
      flush()
      if (measure(word) <= maxWidth) {
        current = word
        continue
      }
      let chunk = ''
      for (const char of Array.from(word)) {
        const next = chunk + char
        if (chunk && measure(next) > maxWidth) {
          lines.push(chunk)
          chunk = char
        } else {
          chunk = next
        }
      }
      current = chunk
    }
    flush()
  }

  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()
  return lines
}
