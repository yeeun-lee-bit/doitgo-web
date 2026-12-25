import { loadForEdit, readTraits, salvagePdf, type PdfTraits } from './document'
import { destroyPdfDocument, isPasswordError, loadPdfDocument } from './pdfjs'
import { checkPassword, decryptPdf, rebuildPdf } from './qpdf'
import { tr } from '@/lib/i18n'

export class PasswordNeeded extends Error {
  constructor(
    /** open: 여는 데 필요, permission: 편집 제한 해제에 필요 */
    readonly reason: 'open' | 'permission',
    readonly wrong = false,
  ) {
    super(
      wrong
        ? tr("비밀번호가 맞지 않습니다. 다시 입력해 주세요.")
        : reason === 'open'
          ? tr("암호로 보호된 PDF입니다. 비밀번호를 입력해 주세요.")
          : tr("편집이 제한된 PDF입니다. 문서 작성자가 정한 권한 비밀번호가 필요합니다."),
    )
    this.name = 'PasswordNeeded'
  }
}

export type PdfIntake = {
  bytes: Uint8Array
  pageCount: number
  traits: PdfTraits
  /** 글자가 거의 없고 이미지로 된 페이지 수(앞 20쪽 기준) */
  scannedPages: number
  checkedPages: number
  repaired: boolean
  decrypted: boolean
  notices: string[]
}

const isPdf = (bytes: Uint8Array) => {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024))
  return head.includes('%PDF-')
}

/** 편집에 쓸 수 있는지 끝까지 확인한 뒤 돌려줍니다. 복구·해제한 내용은 새 사본에만 적용합니다. */
export async function openPdf(input: Uint8Array, password?: string): Promise<PdfIntake> {
  if (input.byteLength === 0) throw new Error(tr("빈 파일입니다."))
  if (!isPdf(input)) throw new Error(tr("PDF 파일이 아닙니다. 확장자만 .pdf인 파일일 수 있습니다."))
  let bytes = input
  const notices: string[] = []
  let decrypted = false
  let repaired = false

  if (password !== undefined) {
    const { role } = await checkPassword(bytes, password)
    if (role === 'none') throw new PasswordNeeded('open', true)
    if (role === 'user') throw new PasswordNeeded('permission')
    const { output } = await decryptPdf(bytes, password)
    if (!output) throw new Error(tr("암호를 해제하지 못했습니다."))
    bytes = output
    decrypted = true
    notices.push(tr("입력한 비밀번호로 암호를 푼 사본을 만들었습니다. 저장한 편집본에는 비밀번호가 걸려 있지 않습니다."))
  }

  let pageCount = 0
  let scannedPages = 0
  let checkedPages = 0
  const inspect = async () => {
    const doc = await loadPdfDocument(bytes)
    try {
      pageCount = doc.numPages
      checkedPages = Math.min(20, pageCount)
      scannedPages = 0
      for (let number = 1; number <= checkedPages; number += 1) {
        const page = await doc.getPage(number)
        const content = await page.getTextContent()
        const characters = content.items.reduce((sum, item) => sum + ('str' in item ? item.str.trim().length : 0), 0)
        if (characters < 8) {
          const operators = await page.getOperatorList()
          const { OPS } = await import('pdfjs-dist/legacy/build/pdf.mjs')
          const imageOps = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject])
          if (operators.fnArray.some((op) => imageOps.has(op))) scannedPages += 1
        }
        page.cleanup()
      }
    } finally {
      await destroyPdfDocument(doc)
    }
  }

  const repair = async () => {
    const output = (await rebuildPdf(bytes)).output ?? (await salvagePdf(bytes))
    if (!output) throw new Error(tr("파일이 손상되어 복구하지 못했습니다. 원본을 다시 받아 주세요."))
    bytes = output
    repaired = true
  }

  try {
    await inspect()
  } catch (error) {
    if (isPasswordError(error)) throw new PasswordNeeded('open')
    await repair()
    try {
      await inspect()
    } catch {
      throw new Error(tr("파일이 손상되어 복구하지 못했습니다. 원본을 다시 받아 주세요."))
    }
  }
  if (pageCount === 0) throw new Error(tr("페이지가 없는 PDF입니다."))

  let traits: PdfTraits
  const examine = async () => {
    const doc = await loadForEdit(bytes)
    if (doc.getPageCount() !== pageCount) throw new Error('page count mismatch')
    traits = readTraits(doc)
  }
  try {
    await examine()
  } catch (error) {
    if (error instanceof Error && /encrypted/i.test(error.message)) throw new PasswordNeeded('permission')
    const before = pageCount
    await repair()
    await inspect()
    if (pageCount !== before) throw new Error(tr("복구한 파일의 페이지 수가 원본과 달라 열지 않았습니다."))
    try {
      await examine()
    } catch {
      throw new Error(tr("화면에는 표시되지만 안전하게 편집할 수 없는 구조의 PDF입니다."))
    }
  }

  if (repaired) notices.push(tr("손상된 부분을 복구한 사본으로 열었습니다. 빠진 내용이 없는지 원본과 비교해 주세요."))
  if (traits!.signatures > 0) {
    notices.push(tr("전자서명이 들어 있는 문서입니다. 편집해서 저장하면 기존 전자서명은 무효가 됩니다."))
  }
  if (traits!.hasXfa) {
    notices.push(tr("Adobe 전용 양식(XFA)이 들어 있습니다. 양식 칸을 채우면 XFA 정보는 제거되고 일반 양식으로 저장됩니다."))
  }
  if (scannedPages > 0) {
    notices.push(tr("앞 {0}쪽 중 {1}쪽은 스캔 이미지입니다. 글자를 찾거나 복사하려면 문자 인식(OCR)을 실행하세요.", [checkedPages, scannedPages]))
  }
  return { bytes, pageCount, traits: traits!, scannedPages, checkedPages, repaired, decrypted, notices }
}
