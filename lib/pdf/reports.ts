import { formatDateTime } from '@/lib/format'
import type { InspectionResult, InspectionStatus } from '@/lib/inspect'
import type { ValidationItem, ValidationResult } from '@/lib/validate'
import { generatePdf, type PdfBlock } from './generate'
import { tr } from '@/lib/i18n'

const STATUS_LABEL: Record<InspectionStatus, string> = {
  pass: tr("통과"),
  warn: tr("확인 필요"),
  fail: tr("수정 필요"),
  info: tr("안내"),
  unsupported: tr("미지원"),
}

const VERDICT_LABEL: Record<ValidationResult['verdict'], string> = {
  fail: tr("수정 필요"),
  manual: tr("직접 확인 필요"),
  ready: tr("제출 준비 완료"),
}

function inspectionVerdictLabel(verdict: InspectionStatus): string {
  if (verdict === 'pass') return tr("검사 통과")
  if (verdict === 'warn') return tr("확인 필요")
  if (verdict === 'fail') return tr("수정 필요")
  if (verdict === 'unsupported') return tr("지원 범위 밖")
  return STATUS_LABEL[verdict]
}

export async function buildInspectionReportPdf(result: InspectionResult): Promise<Uint8Array> {
  const blocks: PdfBlock[] = [
    { type: 'title', text: tr("호환성 검사 리포트"), size: 22 },
    {
      type: 'subtitle',
      text: `${result.fileName} · ${formatDateTime(Date.now())}`,
    },
    { type: 'heading', text: tr("요약") },
    {
      type: 'table',
      columns: [tr("항목"), tr("내용")],
      widths: [1, 3],
      showHeader: false,
      firstColumnBold: true,
      rows: [
        [tr("판정"), inspectionVerdictLabel(result.verdict)],
        [tr("감지 형식"), result.detectedLabel],
        ...result.meta.map((entry) => [entry.label, entry.value] as [string, string]),
      ],
    },
    { type: 'heading', text: tr("검사 항목") },
    {
      type: 'table',
      columns: [tr("항목"), tr("판정"), tr("상세")],
      widths: [1.25, 0.75, 3.5],
      rows: result.checks.map((check) => [
        check.label,
        STATUS_LABEL[check.status],
        check.detail,
      ]),
    },
  ]

  if (result.previewText) {
    blocks.push({ type: 'heading', text: result.previewLabel ?? tr("미리보기") })
    blocks.push({
      type: 'paragraph',
      text: result.previewText.slice(0, 1200),
      size: 10,
    })
  }

  blocks.push({
    type: 'note',
    label: tr("안내"),
    text: tr("이 리포트는 파일 구조를 검사한 결과입니다. 문서 내용의 정확성, 서식 보존, 바이러스 여부는 검증하지 않습니다."),
  })

  return generatePdf(blocks, {
    title: tr("호환성 검사 리포트 · {0}", [result.fileName]),
    footerLeft: tr("PAPERLY · 호환성 검사 리포트"),
    footerRight: result.fileName,
  })
}

export type ValidationReportInput = {
  fileName: string
  items: ValidationItem[]
  manualChecks: { id: string; label: string; checked: boolean }[]
  result: ValidationResult
}

export async function buildValidationReportPdf(input: ValidationReportInput): Promise<Uint8Array> {
  const blocks: PdfBlock[] = [
    { type: 'title', text: tr("제출 전 검증 리포트"), size: 22 },
    { type: 'subtitle', text: `${input.fileName} · ${formatDateTime(Date.now())}` },
    { type: 'heading', text: tr("요약") },
    {
      type: 'table',
      columns: [tr("항목"), tr("내용")],
      widths: [1, 3],
      showHeader: false,
      firstColumnBold: true,
      rows: [
        [tr("판정"), VERDICT_LABEL[input.result.verdict]],
        [tr("자동 검사"), tr("통과 {0} · 확인 필요 {1} · 수정 필요 {2}", [input.result.counts.pass, input.result.counts.warn, input.result.counts.fail])],
        [
          tr("직접 확인"),
          tr("{0} / {1} 완료", [input.manualChecks.filter((check) => check.checked).length, input.manualChecks.length]),
        ],
      ],
    },
    { type: 'heading', text: tr("자동 검사 항목") },
    {
      type: 'table',
      columns: [tr("항목"), tr("판정"), tr("상세")],
      widths: [1.2, 0.75, 3.55],
      rows: input.items.map((item) => [
        item.label,
        item.status === 'pass' ? tr("통과") : item.status === 'warn' ? tr("확인 필요") : tr("수정 필요"),
        item.detail,
      ]),
    },
    { type: 'heading', text: tr("직접 확인 항목") },
    {
      type: 'table',
      columns: [tr("확인"), tr("항목")],
      widths: [0.7, 4],
      rows: input.manualChecks.map((check) => [
        check.checked ? tr("확인됨") : tr("미확인"),
        check.label,
      ]),
    },
    {
      type: 'note',
      label: tr("안내"),
      text: tr("자동 검사는 PDF에서 추출한 텍스트와 입력 데이터를 바탕으로 합니다. 스캔 이미지 PDF, 서명의 실제 진위, 제출처의 고유 양식 요구사항은 자동으로 판단하지 않습니다."),
    },
  ]

  return generatePdf(blocks, {
    title: tr("제출 전 검증 리포트 · {0}", [input.fileName]),
    footerLeft: tr("PAPERLY · 제출 전 검증 리포트"),
    footerRight: input.fileName,
  })
}
