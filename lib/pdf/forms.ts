import {
  PDFArray, PDFCheckBox, PDFDict, PDFDropdown, PDFName, PDFOptionList, PDFRadioGroup, PDFTextField,
  type PDFDocument, type PDFFont,
} from 'pdf-lib'
import { embedTextFont, missingCharactersError, normalizeText, primaryLacks } from './fonts'
import type { FormValue } from '../editor/types'
import { tr } from '@/lib/i18n'

/** 값을 바꾼 칸만 다시 그립니다. 나머지 칸의 모양은 원본 그대로 둡니다. */
export async function fillForm(doc: PDFDocument, values: Record<string, FormValue>): Promise<void> {
  const entries = Object.entries(values)
  if (entries.length === 0) return
  const form = doc.getForm()
  const text = await embedTextFont(doc, '')
  let font: PDFFont | null = null
  const useFont = () => {
    if (!font) {
      font = text.font
      registerFormFont(doc, font)
    }
    return font
  }

  for (const [fieldName, value] of entries) {
    const field = form.getFieldMaybe(fieldName)
    if (!field) throw new Error(tr("양식 칸을 찾지 못했습니다: {0}", [fieldName]))
    if (field instanceof PDFTextField) {
      const next = normalizeText(String(value ?? ''))
      // 양식 칸은 글꼴을 하나만 쓸 수 있어 기본 글꼴에 없는 글자는 넣을 수 없습니다.
      const unsupported = await primaryLacks(next)
      if (unsupported.length > 0) throw missingCharactersError(unsupported)
      const limit = field.getMaxLength()
      if (limit !== undefined && next.length > limit) {
        throw new Error(tr("{0} 칸에는 {1}자까지 입력할 수 있습니다.", [fieldName, limit]))
      }
      field.setText(next || undefined)
      field.updateAppearances(useFont())
    } else if (field instanceof PDFCheckBox) {
      if (value) field.check()
      else field.uncheck()
      if (field.needsAppearancesUpdate()) field.updateAppearances()
    } else if (field instanceof PDFRadioGroup) {
      field.acroField.setValue(PDFName.of(value ? String(value) : 'Off'))
    } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
      const next = Array.isArray(value) ? value : value ? [String(value)] : []
      if (next.length > 0) field.select(next as string[])
      else field.clear()
      field.updateAppearances(useFont())
    }
  }
}

function registerFormFont(doc: PDFDocument, font: PDFFont): void {
  const form = doc.catalog.lookup(PDFName.of('AcroForm'))
  if (!(form instanceof PDFDict)) return
  let resources = form.lookup(PDFName.of('DR'))
  if (!(resources instanceof PDFDict)) {
    resources = doc.context.obj({})
    form.set(PDFName.of('DR'), resources)
  }
  let fonts = (resources as PDFDict).lookup(PDFName.of('Font'))
  if (!(fonts instanceof PDFDict)) {
    fonts = doc.context.obj({})
    ;(resources as PDFDict).set(PDFName.of('Font'), fonts)
  }
  ;(fonts as PDFDict).set(PDFName.of(font.name), font.ref)
}

export function countFields(doc: PDFDocument): number {
  const form = doc.catalog.lookup(PDFName.of('AcroForm'))
  const fields = form instanceof PDFDict ? form.lookup(PDFName.of('Fields')) : undefined
  return fields instanceof PDFArray ? fields.size() : 0
}
