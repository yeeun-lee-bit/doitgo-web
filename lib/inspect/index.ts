import { formatBytes, fileExtension, baseName } from '@/lib/format'
import { isOleContainer, parseHwp, type HwpParseResult } from './hwp'
import { listZipEntries, parseHwpx, type HwpxParseResult } from './hwpx'
import { tr } from '@/lib/i18n'

export type DetectedFormat =
  | 'pdf'
  | 'hwpx'
  | 'hwp'
  | 'docx'
  | 'xlsx'
  | 'pptx'
  | 'ole'
  | 'zip'
  | 'png'
  | 'jpeg'
  | 'unknown'

export type InspectionStatus = 'pass' | 'warn' | 'fail' | 'info' | 'unsupported'

export type InspectionCheck = {
  id: string
  label: string
  status: InspectionStatus
  detail: string
}

export type InspectionResult = {
  fileName: string
  size: number
  detected: DetectedFormat
  detectedLabel: string
  extension: string
  extensionMatches: boolean | null
  version?: string
  verdict: InspectionStatus
  checks: InspectionCheck[]
  warnings: string[]
  previewText?: string
  previewLabel?: string
  meta: { label: string; value: string }[]
  hwpx?: HwpxParseResult
  hwp?: HwpParseResult
}

const FORMAT_LABELS: Record<DetectedFormat, string> = {
  pdf: tr("PDF 문서"),
  hwpx: tr("HWPX 문서 (한글 2014 이상)"),
  hwp: tr("HWP 5.0 문서 (한글 바이너리)"),
  docx: tr("DOCX 문서 (Word)"),
  xlsx: tr("XLSX 문서 (Excel)"),
  pptx: tr("PPTX 문서 (PowerPoint)"),
  ole: tr("OLE 컨테이너"),
  zip: tr("ZIP 압축 파일"),
  png: tr("PNG 이미지"),
  jpeg: tr("JPEG 이미지"),
  unknown: tr("알 수 없는 형식"),
}

const EXPECTED_EXTENSION: Partial<Record<DetectedFormat, string>> = {
  pdf: 'pdf',
  hwpx: 'hwpx',
  hwp: 'hwp',
  docx: 'docx',
  xlsx: 'xlsx',
  pptx: 'pptx',
  png: 'png',
  jpeg: 'jpg',
}

function verdictOf(checks: InspectionCheck[]): InspectionStatus {
  if (checks.some((check) => check.status === 'fail')) return 'fail'
  if (checks.some((check) => check.status === 'warn')) return 'warn'
  if (checks.some((check) => check.status === 'unsupported')) return 'unsupported'
  return 'pass'
}

function textIncludesPercentPdf(header: Uint8Array): boolean {
  return new TextDecoder('latin1').decode(header.slice(0, 1024)).includes('%PDF-')
}

function extensionCheck(ext: string, format: DetectedFormat): InspectionCheck | null {
  const expected = EXPECTED_EXTENSION[format]
  if (!expected) return null
  if (ext === expected || (format === 'jpeg' && ext === 'jpeg')) {
    return {
      id: 'extension',
      label: tr("확장자 일치"),
      status: 'pass',
      detail: tr("확장자(.{0})가 실제 형식({1})과 일치합니다.", [ext || tr("없음"), expected.toUpperCase()]),
    }
  }
  return {
    id: 'extension',
    label: tr("확장자 일치"),
    status: 'warn',
    detail: tr("확장자(.{0})와 실제 형식({1})이 다릅니다. 파일 이름을 확인하세요.", [ext || tr("없음"), expected.toUpperCase()]),
  }
}

export function inspectBytes(fileName: string, input: Uint8Array): InspectionResult {
  const bytes = new Uint8Array(input)
  const size = bytes.byteLength
  const ext = fileExtension(fileName)
  let detected: DetectedFormat = 'unknown'
  let hwpx: HwpxParseResult | undefined
  let hwp: HwpParseResult | undefined
  const checks: InspectionCheck[] = []
  const warnings: string[] = []
  const meta: { label: string; value: string }[] = [{ label: tr("파일 크기"), value: formatBytes(size) }]
  let previewText: string | undefined
  let previewLabel: string | undefined
  let version: string | undefined

  if (textIncludesPercentPdf(bytes)) {
    detected = 'pdf'
    const tail = new TextDecoder('latin1').decode(bytes.slice(Math.max(0, size - 4096)))
    checks.push({
      id: 'signature',
      label: tr("PDF 파일 서명"),
      status: 'pass',
      detail: tr("파일 앞부분에서 %PDF- 서명을 확인했습니다."),
    })
    if (tail.includes('%%EOF')) {
      checks.push({
        id: 'eof',
        label: tr("문서 끝 표시"),
        status: 'pass',
        detail: tr("문서 끝 표시(%%EOF)를 확인했습니다. 파일이 끝까지 저장된 것으로 보입니다."),
      })
    } else {
      checks.push({
        id: 'eof',
        label: tr("문서 끝 표시"),
        status: 'warn',
        detail: tr("문서 끝 표시(%%EOF)가 없습니다. 파일이 잘렸거나 손상되었을 수 있습니다."),
      })
    }
    const extCheck = extensionCheck(ext, detected)
    if (extCheck) checks.push(extCheck)
    checks.push({
      id: 'scope',
      label: tr("검사 범위"),
      status: 'info',
      detail: tr("이 검사는 파일 구조만 확인합니다. 문서 내용과 서식의 정확성은 검증하지 않습니다."),
    })
  } else if (isOleContainer(bytes)) {
    hwp = parseHwp(bytes)
    if (hwp.isHwp) {
      detected = 'hwp'
      version = hwp.version
      checks.push({
        id: 'container',
        label: tr("OLE 컨테이너"),
        status: 'pass',
        detail: tr("OLE 복합 문서 컨테이너를 확인했습니다."),
      })
      checks.push({
        id: 'signature',
        label: 'HWP FileHeader',
        status: 'pass',
        detail: hwp.version
          ? tr("HWP Document File 서명과 버전 {0}을 확인했습니다.", [hwp.version])
          : tr("HWP Document File 서명을 확인했습니다."),
      })
      const extCheck = extensionCheck(ext, detected)
      if (extCheck) checks.push(extCheck)

      if (hwp.encrypted) {
        checks.push({
          id: 'protection',
          label: tr("문서 보호"),
          status: 'fail',
          detail:
            tr("암호 보호가 설정된 문서입니다. 비밀번호를 우회하지 않으며 본문 검사와 변환을 지원하지 않습니다."),
        })
      } else if (hwp.distribution) {
        checks.push({
          id: 'protection',
          label: tr("문서 보호"),
          status: 'warn',
          detail: tr("배포용 문서로 설정되어 있습니다. 본문 검사와 변환은 지원하지 않습니다."),
        })
      } else if (hwp.drm) {
        checks.push({
          id: 'protection',
          label: tr("문서 보호"),
          status: 'warn',
          detail: tr("DRM 보호가 설정되어 있습니다. 보호를 우회하지 않으며 변환을 지원하지 않습니다."),
        })
      } else {
        checks.push({
          id: 'protection',
          label: tr("문서 보호"),
          status: 'pass',
          detail: tr("암호·배포용 보호가 설정되어 있지 않습니다."),
        })
      }

      checks.push({
        id: 'streams',
        label: tr("본문 구조"),
        status: hwp.error ? 'warn' : 'pass',
        detail: hwp.error
          ? hwp.error
          : tr("본문 섹션 {0}개, 첨부 데이터(BinData) {1}개, 스트림 압축 {2}을 확인했습니다.", [hwp.sectionCount, hwp.binDataCount, hwp.compressed ? tr("사용") : tr("미사용")]),
      })
      checks.push({
        id: 'scope',
        label: tr("지원 범위"),
        status: 'info',
        detail:
          tr("바이너리 HWP는 구조 검사만 지원합니다. 본문 텍스트 추출, 편집, PDF 변환은 지원하지 않습니다."),
      })

      if (hwp.previewText) {
        previewText = hwp.previewText
        previewLabel = tr("미리보기 텍스트 (PrvText 스트림)")
      }
      meta.push({ label: tr("HWP 버전"), value: hwp.version ?? tr("확인 불가") })
      meta.push({ label: tr("본문 섹션"), value: tr("{0}개", [hwp.sectionCount]) })
      meta.push({ label: 'BinData', value: tr("{0}개", [hwp.binDataCount]) })
      meta.push({ label: tr("스트림 압축"), value: hwp.compressed ? tr("사용") : tr("사용 안 함") })
    } else {
      detected = 'ole'
      checks.push({
        id: 'signature',
        label: 'HWP FileHeader',
        status: 'fail',
        detail:
          tr("OLE 컨테이너이지만 HWP Document File 서명을 찾지 못했습니다. 구형 Office 문서이거나 다른 형식일 수 있습니다."),
      })
      checks.push({
        id: 'scope',
        label: tr("지원 범위"),
        status: 'unsupported',
        detail: tr("HWP 5.0 · HWPX 문서만 검사할 수 있습니다."),
      })
    }
  } else if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const entries = listZipEntries(bytes)
    if (entries.includes('Contents/content.hpf')) {
      detected = 'hwpx'
      hwpx = parseHwpx(bytes)
      version = hwpx.version
      checks.push({
        id: 'container',
        label: tr("HWPX 컨테이너"),
        status: hwpx.error ? 'fail' : 'pass',
        detail: hwpx.error ?? tr("ZIP 기반 HWPX 컨테이너와 항목 {0}개를 확인했습니다.", [hwpx.entryCount]),
      })
      const extCheck = extensionCheck(ext, detected)
      if (extCheck) checks.push(extCheck)

      const mimetypeCheck: InspectionCheck =
        hwpx.mimetype === 'application/hwp+zip'
          ? {
              id: 'mimetype',
              label: tr("MIME 형식"),
              status: 'pass',
              detail: tr("mimetype이 application/hwp+zip으로 표준과 일치합니다."),
            }
          : {
              id: 'mimetype',
              label: tr("MIME 형식"),
              status: 'warn',
              detail: hwpx.mimetype
                ? tr("mimetype 값({0})이 표준(application/hwp+zip)과 다릅니다.", [hwpx.mimetype])
                : tr("mimetype 항목이 없습니다. 일부 편집기에서 파일을 열지 못할 수 있습니다."),
            }
      checks.push(mimetypeCheck)

      const missingRequired = hwpx.requiredEntries.filter(
        (entry) => entry.required && !entry.present,
      )
      const missingOptional = hwpx.requiredEntries.filter(
        (entry) => !entry.required && !entry.present,
      )
      if (missingRequired.length === 0) {
        checks.push({
          id: 'structure',
          label: tr("필수 구조 파일"),
          status: missingOptional.length > 0 ? 'warn' : 'pass',
          detail:
            missingOptional.length > 0
              ? tr("필수 구조는 모두 있지만 {0} 항목이 없습니다.", [missingOptional.map((entry) => entry.name).join(', ')])
              : tr("mimetype, content.hpf, 섹션 XML 등 필수 구조 파일을 모두 확인했습니다."),
        })
      } else {
        checks.push({
          id: 'structure',
          label: tr("필수 구조 파일"),
          status: 'fail',
          detail: tr("필수 항목이 없습니다: {0}", [missingRequired.map((entry) => entry.name).join(', ')]),
        })
      }

      if (hwpx.paragraphCount > 0) {
        checks.push({
          id: 'text',
          label: tr("본문 텍스트"),
          status: 'pass',
          detail: tr("문단 {0}개, {1}자를 추출할 수 있습니다.", [hwpx.paragraphCount, hwpx.charCount.toLocaleString('ko-KR')]),
        })
      } else {
        checks.push({
          id: 'text',
          label: tr("본문 텍스트"),
          status: 'warn',
          detail: hwpx.error ?? tr("본문 문단 텍스트를 찾지 못했습니다. 빈 문서이거나 구조가 다를 수 있습니다."),
        })
      }

      if (hwpx.tableCount > 0 || hwpx.binaryCount > 0) {
        checks.push({
          id: 'objects',
          label: tr("포함 개체"),
          status: 'info',
          detail: tr("표 {0}개, 이미지·첨부(BinData) {1}개가 포함되어 있습니다. 텍스트 추출 시 표는 문단 단위로 풀어집니다.", [hwpx.tableCount, hwpx.binaryCount]),
        })
      }

      checks.push({
        id: 'scope',
        label: tr("지원 범위"),
        status: 'info',
        detail: tr("HWPX는 구조 검사와 텍스트 추출을 지원합니다. 서식과 레이아웃은 보존되지 않습니다."),
      })

      if (hwpx.paragraphs.length > 0) {
        previewText = hwpx.paragraphs.join('\n').slice(0, 1500)
        previewLabel = tr("본문 미리보기 (추출된 텍스트)")
      }
      meta.push({ label: tr("HWPX 버전"), value: hwpx.version ?? tr("확인 불가") })
      meta.push({ label: tr("문단"), value: tr("{0}개", [hwpx.paragraphCount]) })
      meta.push({ label: tr("표"), value: tr("{0}개", [hwpx.tableCount]) })
      meta.push({ label: 'BinData', value: tr("{0}개", [hwpx.binaryCount]) })
      if (hwpx.fonts.length > 0) {
        meta.push({ label: tr("참조 글꼴"), value: hwpx.fonts.slice(0, 4).join(', ') })
      }
    } else {
      const zipMarker: [string, DetectedFormat][] = [
        ['word/document.xml', 'docx'],
        ['xl/workbook.xml', 'xlsx'],
        ['ppt/presentation.xml', 'pptx'],
      ]
      const match = zipMarker.find(([marker]) => entries.includes(marker))
      if (match) {
        detected = match[1]
        checks.push({
          id: 'container',
          label: tr("문서 형식"),
          status: 'pass',
          detail: tr("ZIP 컨테이너에서 {0} 구조를 확인했습니다.", [detected.toUpperCase()]),
        })
        const extCheck = extensionCheck(ext, detected)
        if (extCheck) checks.push(extCheck)
        checks.push({
          id: 'scope',
          label: tr("지원 범위"),
          status: 'unsupported',
          detail: tr("{0} 변환은 아직 지원하지 않습니다. PAPERLY는 HWPX 텍스트 추출과 HWP/HWPX 구조 검사만 제공합니다.", [detected.toUpperCase()]),
        })
      } else if (entries.length === 0) {
        detected = 'zip'
        checks.push({
          id: 'container',
          label: tr("ZIP 컨테이너"),
          status: 'fail',
          detail: tr("압축 항목을 읽지 못했습니다. 암호가 걸려 있거나 손상된 파일일 수 있습니다."),
        })
      } else {
        detected = 'zip'
        checks.push({
          id: 'container',
          label: tr("문서 형식"),
          status: 'warn',
          detail: tr("ZIP 압축 파일(항목 {0}개)입니다. HWPX·Office 문서 구조를 찾지 못했습니다.", [entries.length]),
        })
      }
    }
  } else if (
    (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) ||
    (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
  ) {
    detected = bytes[0] === 0x89 ? 'png' : 'jpeg'
    checks.push({
      id: 'signature',
      label: tr("파일 서명"),
      status: 'pass',
      detail: tr("{0} 이미지 헤더를 확인했습니다.", [detected.toUpperCase()]),
    })
    const extCheck = extensionCheck(ext, detected)
    if (extCheck) checks.push(extCheck)
    checks.push({
      id: 'scope',
      label: tr("지원 범위"),
      status: 'info',
      detail: tr("이미지는 형식만 확인합니다. 글자 인식(OCR)은 지원하지 않습니다."),
    })
  } else {
    detected = 'unknown'
    checks.push({
      id: 'signature',
      label: tr("파일 서명"),
      status: 'fail',
      detail: tr("PDF · HWPX · HWP(5.0) · Office(ZIP) 서명을 찾지 못했습니다. 지원하지 않는 형식이거나 손상된 파일입니다."),
    })
  }

  checks.forEach((check) => {
    if (check.status === 'warn' || check.status === 'fail') warnings.push(`${check.label}: ${check.detail}`)
  })

  meta.unshift({ label: tr("감지 형식"), value: FORMAT_LABELS[detected] })
  meta.push({ label: tr("확장자"), value: ext ? `.${ext}` : tr("없음") })

  const verdict = verdictOf(checks)
  const extensionMatches =
    detected in EXPECTED_EXTENSION
      ? ext === EXPECTED_EXTENSION[detected] || (detected === 'jpeg' && ext === 'jpeg')
      : null

  return {
    fileName,
    size,
    detected,
    detectedLabel: FORMAT_LABELS[detected],
    extension: ext,
    extensionMatches,
    version,
    verdict,
    checks,
    warnings,
    previewText,
    previewLabel,
    meta,
    hwpx,
    hwp,
  }
}

export async function inspectFile(file: File): Promise<InspectionResult> {
  const buffer = await file.arrayBuffer()
  return inspectBytes(file.name, new Uint8Array(buffer))
}

export function reportTitleFor(result: InspectionResult): string {
  return tr("{0} 호환성 검사 리포트", [baseName(result.fileName)])
}
