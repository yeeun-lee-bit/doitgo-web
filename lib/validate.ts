import {
  ESSAY_FIELDS,
  REQUIRED_APPLICATION_FIELDS,
  type ApplicationData,
} from '@/lib/apply'
import { baseName, fileExtension, formatBytes } from '@/lib/format'
import { getLocale, tr } from '@/lib/i18n'
import { getPaper, PAPER } from '@/lib/paper'

/**
 * Ported from the original ApplyForm AI `lib/submission-check.ts`.
 * Returns issues that a human must resolve before a submission can be reviewed.
 */
export type SubmissionCheckInput = {
  requiredFields: string[]
  fields: Record<string, string>
  requiredAttachments: string[]
  attachments: string[]
  signatureRequired: boolean
  signatureConfirmed: boolean
  consentRequired: boolean
  consentConfirmed: boolean
}

export function checkSubmission(submission: SubmissionCheckInput): {
  readyForManualReview: boolean
  issues: string[]
} {
  const issues: string[] = []
  for (const key of submission.requiredFields) {
    if (!submission.fields[key]?.trim()) issues.push(tr("필수 항목 누락: {0}", [key]))
  }
  for (const key of submission.requiredAttachments) {
    if (!submission.attachments.includes(key)) issues.push(tr("첨부 누락: {0}", [key]))
  }
  if (submission.signatureRequired && !submission.signatureConfirmed) {
    issues.push(tr("사용자 서명 확인 필요"))
  }
  if (submission.consentRequired && !submission.consentConfirmed) {
    issues.push(tr("사용자 동의 확인 필요"))
  }
  return { readyForManualReview: issues.length === 0, issues }
}

export type ValidationStatus = 'pass' | 'warn' | 'fail'

export type ValidationItem = {
  id: string
  label: string
  status: ValidationStatus
  detail: string
}

export type ValidationCounts = { pass: number; warn: number; fail: number }

export type ValidationResult = {
  items: ValidationItem[]
  counts: ValidationCounts
  verdict: 'fail' | 'manual' | 'ready'
}

export const MANUAL_CHECKS: { id: string; label: string }[] = [
  { id: 'eligibility', label: tr("공고의 지원 자격을 확인했습니다.") },
  { id: 'attachments', label: tr("필수 제출서류를 모두 첨부했습니다.") },
  { id: 'source', label: tr("원본 양식과 페이지 구성을 확인했습니다.") },
  { id: 'consent', label: tr("개인정보 수집·이용 동의 내용을 확인했습니다.") },
  { id: 'signature-date', label: tr("서명과 날짜를 확인했습니다.") },
  { id: 'open-check', label: tr("최종 파일을 직접 열어 확인했습니다.") },
]

function countItems(items: ValidationItem[]): ValidationCounts {
  return {
    pass: items.filter((item) => item.status === 'pass').length,
    warn: items.filter((item) => item.status === 'warn').length,
    fail: items.filter((item) => item.status === 'fail').length,
  }
}

export function finalizeValidation(
  items: ValidationItem[],
  manualCheckedCount: number,
  manualTotal = MANUAL_CHECKS.length,
): ValidationResult {
  const counts = countItems(items)
  const verdict =
    counts.fail > 0 ? 'fail' : manualCheckedCount < manualTotal ? 'manual' : 'ready'
  return { items, counts, verdict }
}

export type PdfTextAnalysisInput = {
  fileName: string
  size: number
  pageCount: number
  pageSizes: { width: number; height: number }[]
  text: string
}

const A4_TOLERANCE = 4
const SIZE_WARNING_BYTES = 10 * 1024 * 1024

const PLACEHOLDER_PATTERNS: { regex: RegExp; label: string }[] = [
  { regex: /○{2,}/g, label: tr("○ 자리표시자") },
  { regex: /□{2,}/g, label: tr("□ 자리표시자") },
  { regex: /(?:^|[^A-Za-z])X{3,}(?:[^A-Za-z]|$)/g, label: tr("XXX 자리표시자") },
  { regex: /\bTODO\b/gi, label: 'TODO' },
  { regex: /\bTBD\b/gi, label: 'TBD' },
  { regex: /작성\s*필요/g, label: tr("작성 필요") },
  { regex: /내용\s*입력/g, label: tr("내용 입력") },
  { regex: /입력하세요/g, label: tr("입력하세요") },
  { regex: /\[[^\]]{0,20}입력[^\]]{0,20}\]/g, label: tr("[입력] 항목") },
]

function collectMatches(text: string, regex: RegExp, limit = 3): string[] {
  const matches: string[] = []
  let match: RegExpExecArray | null
  regex.lastIndex = 0
  while ((match = regex.exec(text)) !== null) {
    const start = Math.max(0, match.index - 14)
    const end = Math.min(text.length, match.index + match[0].length + 14)
    matches.push(text.slice(start, end).replace(/\s+/g, ' ').trim())
    if (matches.length >= limit) break
    if (match[0].length === 0) regex.lastIndex += 1
  }
  regex.lastIndex = 0
  return matches
}

function matchesPaper(page: { width: number; height: number }): boolean {
  const { width, height } = PAPER[getPaper()]
  const portrait =
    Math.abs(page.width - width) <= A4_TOLERANCE &&
    Math.abs(page.height - height) <= A4_TOLERANCE
  const landscape =
    Math.abs(page.width - height) <= A4_TOLERANCE &&
    Math.abs(page.height - width) <= A4_TOLERANCE
  return portrait || landscape
}

export function analyzePdfForSubmission(input: PdfTextAnalysisInput): ValidationItem[] {
  const items: ValidationItem[] = []
  const text = input.text ?? ''
  const compactLength = text.replace(/\s+/g, '').length

  if (compactLength >= 20) {
    items.push({
      id: 'text-extract',
      label: tr("본문 텍스트 인식"),
      status: 'pass',
      detail: tr("페이지 {0}장에서 텍스트 {1}자를 읽었습니다.", [input.pageCount, compactLength.toLocaleString('ko-KR')]),
    })
  } else {
    items.push({
      id: 'text-extract',
      label: tr("본문 텍스트 인식"),
      status: 'warn',
      detail:
        tr("텍스트를 거의 읽지 못했습니다. 스캔 이미지로 된 PDF라면 글자 검사가 제한되며, PAPERLY는 OCR을 지원하지 않습니다."),
    })
  }

  const nonA4 = input.pageSizes.filter((page) => !matchesPaper(page)).length
  items.push({
    id: 'page-size',
    label: tr("페이지 규격"),
    status: nonA4 === 0 ? 'pass' : 'warn',
    detail:
      nonA4 === 0
        ? tr('모든 페이지({0}장)가 {1} 규격입니다.', [input.pageCount, PAPER[getPaper()].name])
        : tr('{1} 규격이 아닌 페이지가 {0}장 있습니다. 제출처의 용지 규격을 확인하세요.', [nonA4, PAPER[getPaper()].name]),
  })

  items.push({
    id: 'file-size',
    label: tr("파일 크기"),
    status: input.size > SIZE_WARNING_BYTES ? 'warn' : 'pass',
    detail:
      input.size > SIZE_WARNING_BYTES
        ? tr("파일이 {0}로 10MB를 넘습니다. 많은 지원 시스템이 10MB 이하를 요구합니다.", [formatBytes(input.size)])
        : tr("파일 크기는 {0}로 일반적인 제출 제한(10MB) 이내입니다.", [formatBytes(input.size)]),
  })

  const name = baseName(input.fileName)
  const nameIssues: string[] = []
  if (/(최종|final|copy|복사본|수정본|임시)/i.test(name)) {
    nameIssues.push(tr("최종·복사본·임시 같은 표현이 들어 있습니다"))
  }
  if (/\s{2,}/.test(name)) nameIssues.push(tr("공백이 연속으로 들어 있습니다"))
  if (/[^\w가-힣().\-\s]/u.test(name)) nameIssues.push(tr("특수문자가 들어 있습니다"))
  if (name.length > 80) nameIssues.push(tr("이름이 80자를 넘습니다"))
  if (fileExtension(input.fileName) !== 'pdf') nameIssues.push(tr("확장자가 .pdf가 아닙니다"))
  items.push({
    id: 'file-name',
    label: tr("파일 이름"),
    status: nameIssues.length === 0 ? 'pass' : 'warn',
    detail:
      nameIssues.length === 0
        ? tr("파일 이름이 제출에 적합한 형식입니다.")
        : tr("파일 이름을 확인하세요: {0}.", [nameIssues.join(', ')]),
  })

  const placeholderMatches: string[] = []
  for (const pattern of PLACEHOLDER_PATTERNS) {
    const found = collectMatches(text, pattern.regex)
    found.forEach((snippet) => {
      if (placeholderMatches.length < 6 && !placeholderMatches.includes(snippet)) {
        placeholderMatches.push(snippet)
      }
    })
  }
  if (placeholderMatches.length > 0) {
    items.push({
      id: 'placeholders',
      label: tr("미완성 표시"),
      status: 'fail',
      detail: tr("미완성 표시 {0}건이 남아 있습니다: “{1}”", [placeholderMatches.length, placeholderMatches.join('” / “')]),
    })
  } else {
    items.push({
      id: 'placeholders',
      label: tr("미완성 표시"),
      status: 'pass',
      detail: tr("○·□·TODO·입력하세요 등 미완성 표시를 찾지 못했습니다."),
    })
  }

  // Separators are matched loosely because text extraction can replace punctuation glyphs.
  const rrnMatches = collectMatches(text, /[0-9]{6}[^0-9]{0,2}[0-9]{7}/g)
  items.push({
    id: 'rrn',
    label: tr("주민등록번호 노출"),
    status: rrnMatches.length > 0 ? 'warn' : 'pass',
    detail:
      rrnMatches.length > 0
        ? tr("주민등록번호로 보이는 숫자열이 {0}건 있습니다. 뒷자리를 마스킹하는 것을 권장합니다.", [rrnMatches.length])
        : tr("주민등록번호 전체가 노출된 항목은 찾지 못했습니다."),
  })

  const phoneMatches = collectMatches(text, /01[016789][^0-9]{0,2}[0-9]{3,4}[^0-9]{0,2}[0-9]{4}/g, 5)
  const emailMatches = collectMatches(text, /[\w.+-]+@[\w-]+\.[\w.-]+/g, 5)
  if (phoneMatches.length > 0 || emailMatches.length > 0) {
    items.push({
      id: 'contact-info',
      label: tr("연락처 정보"),
      status: 'warn',
      detail: tr("연락처 {0}건, 이메일 {1}건이 포함되어 있습니다. 제출처와 공개 범위를 확인하세요.", [phoneMatches.length, emailMatches.length]),
    })
  } else {
    items.push({
      id: 'contact-info',
      label: tr("연락처 정보"),
      status: 'pass',
      detail: tr("연락처·이메일 형태로 보이는 값은 찾지 못했습니다."),
    })
  }

  if (/(서명|날인|\(인\))/.test(text)) {
    items.push({
      id: 'signature-keyword',
      label: tr("서명·날인 항목"),
      status: 'warn',
      detail: tr("문서에 서명·날인 관련 내용이 있습니다. 실제로 서명했는지 직접 확인하세요."),
    })
  }

  return items
}

export function validateApplicationData(
  data: ApplicationData,
  hasSignature: boolean,
): ValidationItem[] {
  const items: ValidationItem[] = []

  const fields: Record<string, string> = {}
  for (const field of REQUIRED_APPLICATION_FIELDS) {
    const value = data[field.key]
    fields[field.label] = typeof value === 'string' ? value : ''
  }
  const legacy = checkSubmission({
    requiredFields: REQUIRED_APPLICATION_FIELDS.map((field) => field.label),
    fields,
    requiredAttachments: [],
    attachments: [],
    signatureRequired: false,
    signatureConfirmed: hasSignature,
    consentRequired: true,
    consentConfirmed: data.consent,
  })

  items.push({
    id: 'required-fields',
    label: tr("필수 항목"),
    status: legacy.issues.length === 0 ? 'pass' : 'fail',
    detail:
      legacy.issues.length === 0
        ? tr("지원 정보, 인적사항, 자기소개서 필수 항목이 모두 입력되었습니다.")
        : legacy.issues.join(' / '),
  })

  const digits = data.phone.replace(/\D/g, '')
  const phoneValid =
    /^01[016789][\s.-]?[0-9]{3,4}[\s.-]?[0-9]{4}$/.test(data.phone.trim()) ||
    // 국가 번호(+)가 있거나 영어 화면이면 국제 번호 길이(7~15자리)를 허용합니다.
    ((data.phone.trim().startsWith('+') || getLocale() === 'en') &&
      /^\+?[0-9\s().-]+$/.test(data.phone.trim()) &&
      digits.length >= 7 &&
      digits.length <= 15)
  items.push({
    id: 'phone-format',
    label: tr("연락처 형식"),
    status: !data.phone.trim() ? 'fail' : phoneValid ? 'pass' : 'warn',
    detail: !data.phone.trim()
      ? tr("연락처가 비어 있습니다.")
      : phoneValid
        ? tr('전화번호 형식이 올바릅니다.')
        : tr('전화번호 형식으로 보이지 않습니다. 숫자와 하이픈으로 다시 확인하세요.'),
  })

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email.trim())
  items.push({
    id: 'email-format',
    label: tr("이메일 형식"),
    status: !data.email.trim() ? 'fail' : emailValid ? 'pass' : 'warn',
    detail: !data.email.trim()
      ? tr("이메일이 비어 있습니다.")
      : emailValid
        ? tr("이메일 형식이 올바릅니다.")
        : tr("이메일 형식으로 보이지 않습니다. 주소를 다시 확인하세요."),
  })

  if (data.employmentType === '경력' && data.careers.filter((career) => career.company.trim()).length === 0) {
    items.push({
      id: 'career-info',
      label: tr("경력 정보"),
      status: 'warn',
      detail: tr("경력 지원으로 설정되어 있지만 입력된 경력이 없습니다."),
    })
  }

  if (data.education.filter((entry) => entry.school.trim()).length === 0) {
    items.push({
      id: 'education-info',
      label: tr("학력 정보"),
      status: 'warn',
      detail: tr("입력된 학력 정보가 없습니다."),
    })
  }

  for (const field of ESSAY_FIELDS) {
    const value = (data[field.key] ?? '').trim()
    const length = value.replace(/\s+/g, '').length
    items.push({
      id: `essay-${field.key}`,
      label: tr("자기소개서 · {0}", [field.label]),
      status: !value ? 'fail' : length < 150 ? 'warn' : 'pass',
      detail: !value
        ? tr("{0} 항목이 비어 있습니다.", [field.label])
        : length < 150
          ? tr("{0}자입니다. 200자 이상 작성을 권장합니다.", [length])
          : tr("{0}자로 작성되었습니다.", [length]),
    })
  }

  items.push({
    id: 'signature',
    label: tr("서명"),
    status: hasSignature ? 'pass' : 'warn',
    detail: hasSignature
      ? tr("지원서에 선택한 서명이 포함됩니다.")
      : tr("저장된 서명을 선택하지 않았습니다. 지원서에 서명을 추가하는 것을 권장합니다."),
  })

  items.push({
    id: 'consent',
    label: tr("지원 확인 동의"),
    status: data.consent ? 'pass' : 'fail',
    detail: data.consent
      ? tr("기재 내용이 사실과 다름없다는 확인에 동의했습니다.")
      : tr("지원서 작성 확인에 동의하지 않았습니다."),
  })

  return items
}

export function combineValidationItems(
  applicationItems: ValidationItem[],
  pdfItems: ValidationItem[],
): ValidationItem[] {
  return [...applicationItems, ...pdfItems]
}
