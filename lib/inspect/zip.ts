import { unzipSync, type UnzipFileInfo, type Unzipped } from 'fflate'
import { tr } from '@/lib/i18n'

const MAX_ENTRIES = 5000
const MAX_ENTRY = 50 * 1024 * 1024
const MAX_TOTAL = 200 * 1024 * 1024

/** unzipSync with limits, so a small crafted archive cannot exhaust browser memory. */
export function safeUnzip(bytes: Uint8Array, filter: (file: UnzipFileInfo) => boolean): Unzipped {
  let count = 0
  let total = 0
  return unzipSync(bytes, {
    filter: (file) => {
      count += 1
      if (count > MAX_ENTRIES) throw new Error(tr("압축 파일의 항목이 너무 많습니다."))
      if (!filter(file)) return false
      total += file.originalSize
      if (file.originalSize > MAX_ENTRY || total > MAX_TOTAL) {
        throw new Error(tr("압축을 풀었을 때의 크기가 너무 큽니다."))
      }
      return true
    },
  })
}
