import { ESSAY_FIELDS, type ApplicationData } from '@/lib/apply'
import { generatePdf, type PdfBlock } from './generate'
import { tr } from '@/lib/i18n'

export function buildApplicationBlocks(
  data: ApplicationData,
  signaturePng?: Uint8Array | null,
): PdfBlock[] {
  const blocks: PdfBlock[] = [
    { type: 'title', text: tr("입사지원서"), size: 24 },
    {
      type: 'subtitle',
      text: `${data.company || tr("지원 회사 미입력")} · ${data.role || tr("지원 직무 미입력")} · ${data.employmentType}`,
    },
    { type: 'heading', text: tr("인적사항") },
    {
      type: 'table',
      columns: [tr("항목"), tr("내용")],
      widths: [1, 3],
      showHeader: false,
      firstColumnBold: true,
      rows: [
        [tr("성명"), data.name || '—'],
        [tr("생년월일"), data.birth || '—'],
        [tr("연락처"), data.phone || '—'],
        [tr("이메일"), data.email || '—'],
        [tr("주소"), data.address || '—'],
      ],
    },
    { type: 'heading', text: tr("학력 사항") },
    {
      type: 'table',
      columns: [tr("기간"), tr("학교"), tr("전공"), tr("상태")],
      widths: [1.4, 2, 1.5, 0.9],
      rows: data.education
        .filter((entry) => entry.school || entry.major || entry.period || entry.status)
        .map((entry) => [entry.period || '—', entry.school || '—', entry.major || '—', entry.status || '—']),
      emptyText: tr("입력된 학력 정보가 없습니다."),
    },
    { type: 'heading', text: tr("경력 사항") },
    {
      type: 'table',
      columns: [tr("기간"), tr("회사"), tr("직무"), tr("담당 업무")],
      widths: [1.2, 1.4, 1.2, 2.1],
      rows: data.careers
        .filter((entry) => entry.company || entry.role || entry.period || entry.duties)
        .map((entry) => [entry.period || '—', entry.company || '—', entry.role || '—', entry.duties || '—']),
      emptyText: tr("입력된 경력 정보가 없습니다."),
    },
    { type: 'heading', text: tr("자격 및 어학") },
  ]

  const certificates = data.certificates
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  if (certificates.length > 0) {
    blocks.push({ type: 'bullets', items: certificates })
  } else {
    blocks.push({ type: 'paragraph', text: tr("입력된 자격·어학 정보가 없습니다."), muted: true, size: 10.5 })
  }

  blocks.push({ type: 'heading', text: tr("자기소개서") })
  for (const field of ESSAY_FIELDS) {
    blocks.push({ type: 'subheading', text: field.label })
    const value = (data[field.key] ?? '').trim()
    if (value) {
      blocks.push({ type: 'paragraph', text: value, size: 10.8 })
    } else {
      blocks.push({ type: 'paragraph', text: tr("작성되지 않았습니다."), muted: true, size: 10.5 })
    }
  }

  blocks.push({
    type: 'signature',
    label: tr("위 기재 내용은 사실과 다름이 없습니다."),
    dateText: data.date,
    name: data.name || undefined,
    imagePng: signaturePng ?? null,
    caption: data.consent
      ? tr("지원서 작성 내용 확인 및 개인정보 수집·이용에 동의합니다.")
      : tr("작성 내용 확인 동의가 아직 완료되지 않았습니다."),
  })

  blocks.push({
    type: 'note',
    label: tr("안내"),
    text: tr("이 지원서는 PAPERLY에 입력한 정보로 자동 생성되었습니다. 제출 전에 「제출 전 검증」에서 누락 항목과 개인정보를 확인하세요."),
  })

  return blocks
}

export async function buildApplicationPdf(
  data: ApplicationData,
  signaturePng?: Uint8Array | null,
): Promise<Uint8Array> {
  return generatePdf(buildApplicationBlocks(data, signaturePng), {
    title: tr("입사지원서 · {0}", [data.name || data.company || tr("지원자")]),
    footerLeft: tr("입사지원서 · {0}", [data.name || tr("지원자")]),
    footerRight: data.company || undefined,
    baseSize: 11,
    lineHeight: 1.62,
  })
}
