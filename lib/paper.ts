export type PaperSize = 'a4' | 'letter' | 'legal'
export const PAPER_KEY = 'paperly.paper'

/** PDF 포인트 단위(1/72인치), 세로 방향 */
export const PAPER: Record<PaperSize, { name: string; width: number; height: number }> = {
  a4: { name: 'A4', width: 595.28, height: 841.89 },
  letter: { name: 'US Letter', width: 612, height: 792 },
  legal: { name: 'US Legal', width: 612, height: 1008 },
}

const LETTER_LOCALES = ['en-us', 'en-ca', 'fr-ca', 'es-us', 'es-mx', 'en-ph']

export function getPaper(): PaperSize {
  if (typeof window === 'undefined') return 'a4'
  try {
    const saved = localStorage.getItem(PAPER_KEY)
    if (saved === 'a4' || saved === 'letter' || saved === 'legal') return saved
  } catch {
    // 저장소를 쓸 수 없으면 기기 지역을 따릅니다.
  }
  return LETTER_LOCALES.includes((navigator.language ?? '').toLowerCase()) ? 'letter' : 'a4'
}

export function setPaper(paper: PaperSize): void {
  try {
    localStorage.setItem(PAPER_KEY, paper)
  } catch {
    // 저장 실패 시 이번 화면에서만 유지됩니다.
  }
}
