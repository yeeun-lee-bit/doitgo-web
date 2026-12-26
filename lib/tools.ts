import {
  ClipboardList, Eraser, FileDown, FileImage, FilePenLine, FileSearch, FileSpreadsheet, FileText, FormInput, Hash,
  Image as ImageIcon, Layers, Minimize2, PenLine, RotateCw, Scissors, ScanText, Sheet, ShieldCheck, SquareStack, TextCursorInput, Type,
  type LucideIcon,
} from 'lucide-react'
import { tr, type Locale } from '@/lib/i18n'

/**
 * 첫 화면·메뉴·작업 홈이 함께 쓰는 기능 목록.
 * href를 열면 그 기능이 이미 골라진 상태로 시작합니다. 실제로 작동하고 시험이 있는 기능만 넣으세요.
 */
export type ToolCategory = 'edit' | 'organize' | 'convert' | 'office' | 'write'
export type Tool = {
  id: string
  category: ToolCategory
  label: string
  description: string
  href: string
  icon: LucideIcon
  /** 검색용 낱말. 화면에는 나오지 않습니다. */
  words: string
}

export const TOOL_CATEGORIES: { id: ToolCategory; label: string }[] = [
  { id: 'edit', label: 'PDF 편집·서명' },
  { id: 'organize', label: '페이지 정리' },
  { id: 'convert', label: '형식 변환' },
  { id: 'office', label: '한글·Excel' },
  { id: 'write', label: '작성·제출' },
]

export const TOOLS: Tool[] = [
  { id: 'edit-pdf', category: 'edit', label: 'PDF 편집', description: '글자·이미지·서명을 넣고 쪽을 정리합니다', href: '/editor', icon: FilePenLine, words: 'pdf edit editor 피디에프 수정 편집기 이미지 사진 넣기 비밀번호 password lock' },
  { id: 'edit-text', category: 'edit', label: 'PDF 글자 수정', description: '원본에 있던 글자를 눌러 고칩니다', href: '/editor?tool=edit-text', icon: TextCursorInput, words: 'text typo 오타 본문 고치기 찾아 바꾸기 replace' },
  { id: 'sign', category: 'edit', label: '서명 넣기', description: '서명을 그려 저장하고 문서에 놓습니다', href: '/app/signature', icon: PenLine, words: 'sign signature 싸인 사인 도장 계약서 contract' },
  { id: 'fields', category: 'edit', label: '입력 칸 만들기', description: '받는 사람이 채울 수 있는 칸을 넣습니다', href: '/editor?tool=field-text', icon: FormInput, words: 'form field 양식 폼 입력칸 체크박스 checkbox' },
  { id: 'redact', category: 'edit', label: '개인정보 가리기', description: '가린 내용을 파일에서 완전히 지웁니다', href: '/editor?tool=redact', icon: Eraser, words: 'redact privacy 가림 마스킹 주민번호 전화번호 삭제 black out' },
  { id: 'merge', category: 'organize', label: 'PDF 합치기', description: '여러 PDF를 원하는 순서로 하나로 만듭니다', href: '/app/organize?mode=merge', icon: SquareStack, words: 'merge combine 병합 합본 묶기' },
  { id: 'split', category: 'organize', label: 'PDF 나누기', description: '한 쪽씩 또는 범위로 나눕니다', href: '/app/organize?mode=split', icon: Scissors, words: 'split 분할 쪼개기 자르기' },
  { id: 'extract', category: 'organize', label: '쪽 뽑기', description: '필요한 쪽만 골라 새 PDF로 만듭니다', href: '/app/organize?mode=extract', icon: Layers, words: 'extract pages 추출 페이지 발췌' },
  { id: 'rotate', category: 'organize', label: 'PDF 돌리기', description: '옆으로 누운 쪽을 바로 세웁니다', href: '/app/organize?mode=rotate', icon: RotateCw, words: 'rotate 회전 방향' },
  { id: 'compress', category: 'organize', label: 'PDF 용량 줄이기', description: '사진을 다시 압축합니다. 여러 개도 됩니다', href: '/app/batch?job=compress', icon: Minimize2, words: 'compress reduce size 압축 용량 메일 첨부' },
  { id: 'number', category: 'organize', label: '쪽 번호·워터마크', description: '여러 PDF에 한 번에 넣습니다', href: '/app/batch?job=decor', icon: Hash, words: 'page number watermark header footer 페이지 번호 머리말 꼬리말' },
  { id: 'hwp-to-pdf', category: 'convert', label: '한글 → PDF', description: 'HWP·HWPX를 배치를 살려 바꿉니다', href: '/app/convert?to=pdf', icon: FileDown, words: 'hwp hwpx to pdf 한컴 hancom 변환' },
  { id: 'office-to-pdf', category: 'convert', label: 'Word·Excel → PDF', description: 'DOCX·XLSX·PPTX를 PDF로 바꿉니다', href: '/app/convert?to=pdf', icon: FileText, words: 'word docx excel xlsx powerpoint pptx 워드 엑셀 파워포인트 피피티 to pdf 변환' },
  { id: 'pdf-to-word', category: 'convert', label: 'PDF → Word', description: '글과 표를 DOCX로 옮깁니다', href: '/app/convert?to=docx', icon: FileText, words: 'pdf to word docx 워드 변환' },
  { id: 'pdf-to-excel', category: 'convert', label: 'PDF → Excel', description: '표의 값을 XLSX로 옮깁니다', href: '/app/convert?to=xlsx', icon: FileSpreadsheet, words: 'pdf to excel xlsx 엑셀 표 추출 table 변환' },
  { id: 'images-to-pdf', category: 'convert', label: '이미지 → PDF', description: '사진 여러 장을 한 PDF로 묶습니다', href: '/app/convert?mode=images-to-pdf', icon: ImageIcon, words: 'jpg png image photo to pdf 사진 스캔 변환' },
  { id: 'pdf-to-images', category: 'convert', label: 'PDF → 이미지', description: '쪽마다 PNG로 저장합니다', href: '/app/convert?mode=pdf-to-images', icon: FileImage, words: 'pdf to jpg png image 사진 그림 변환' },
  { id: 'ocr', category: 'convert', label: '스캔 문서 글자 인식', description: '검색하고 복사할 수 있는 PDF로 만듭니다', href: '/app/batch?job=ocr', icon: ScanText, words: 'ocr scan searchable 문자 인식 텍스트' },
  { id: 'hwp', category: 'office', label: '한글 문서 편집', description: '글자와 표를 고치고 HWP·HWPX로 저장합니다', href: '/app/hwp', icon: FileSearch, words: 'hwp hwpx hangul 한컴 아래아한글 공문서 지원서 양식 표' },
  { id: 'sheet', category: 'office', label: 'Excel 편집', description: '원본 서식을 지키며 셀과 수식을 고칩니다', href: '/app/sheet', icon: Sheet, words: 'excel xlsx csv spreadsheet 엑셀 스프레드시트 수식 표' },
  { id: 'format', category: 'write', label: '문서 서식 맞추기', description: '글을 붙여 넣으면 공문서·보고서 모양이 됩니다', href: '/app/format', icon: Type, words: 'format report template 공문서 보고서 레포트 과제 서식' },
  { id: 'apply', category: 'write', label: '입사지원서 쓰기', description: '입력한 정보로 지원서 PDF를 만듭니다', href: '/app/apply', icon: ClipboardList, words: 'job application resume cv 이력서 자기소개서 취업' },
  { id: 'validate', category: 'write', label: '제출 전 점검', description: '빠진 칸, 서명, 개인정보를 살펴봅니다', href: '/app/validate', icon: ShieldCheck, words: 'check validate 검증 검사 제출 누락' },
]

export const toolById = (id: string) => TOOLS.find((tool) => tool.id === id)!

const plain = (text: string) => text.toLowerCase().replace(/[\s·→/-]+/g, '')

/** 이름·설명·검색용 낱말에서 찾습니다. 띄어쓰기로 나눈 낱말이 모두 들어 있어야 합니다. */
export function findTools(query: string, category: ToolCategory | 'all', locale: Locale): Tool[] {
  const parts = query.trim().split(/\s+/).map(plain).filter(Boolean)
  return TOOLS.filter((tool) => {
    if (category !== 'all' && tool.category !== category) return false
    if (parts.length === 0) return true
    const text = plain([tool.label, tool.description, tr(tool.label, undefined, locale), tr(tool.description, undefined, locale), tool.words].join(' '))
    return parts.every((part) => text.includes(part))
  })
}
