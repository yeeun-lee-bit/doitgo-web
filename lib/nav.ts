import {
  ClipboardList,
  FilePenLine,
  Files,
  FileSearch,
  House,
  Layers,
  ListChecks,
  PenLine,
  RefreshCw,
  Settings,
  Sheet,
  ShieldCheck,
  Type,
  type LucideIcon,
} from 'lucide-react'

export type NavItem = {
  href: string
  label: string
  description: string
  icon: LucideIcon
}

export const mainNav: NavItem[] = [
  { href: '/app', label: '작업 홈', description: '문서를 열고 작업을 시작합니다', icon: House },
  { href: '/app/documents', label: '내 문서', description: '최근 작업과 저장한 문서', icon: Files },
]

export const toolNav: NavItem[] = [
  {
    href: '/editor',
    label: 'PDF 편집',
    description: '본문 수정, 서명, 양식, 가림, 페이지 정리',
    icon: FilePenLine,
  },
  {
    href: '/app/signature',
    label: '서명',
    description: '서명을 만들고 PDF에 서명합니다',
    icon: PenLine,
  },
  {
    href: '/app/convert',
    label: '파일 변환',
    description: 'PDF · 한글 · Word · Excel · 이미지 변환',
    icon: RefreshCw,
  },
  {
    href: '/app/organize',
    label: '페이지 정리',
    description: '병합 · 분할 · 추출 · 회전',
    icon: Layers,
  },
  {
    href: '/app/hwp',
    label: '한글 문서',
    description: 'HWP · HWPX를 열어 고치고 검사합니다',
    icon: FileSearch,
  },
  {
    href: '/app/sheet',
    label: 'Excel 편집',
    description: '원본 서식을 지키며 셀 · 수식 · 시트를 고칩니다',
    icon: Sheet,
  },
  {
    href: '/app/batch',
    label: '일괄 처리',
    description: '여러 PDF를 한 번에 압축 · 쪽 번호 · OCR',
    icon: ListChecks,
  },
  {
    href: '/app/format',
    label: '문서 서식',
    description: '규칙 기반 서식으로 문서를 만듭니다',
    icon: Type,
  },
  {
    href: '/app/apply',
    label: '입사지원서',
    description: '입력한 정보로 지원서를 완성합니다',
    icon: ClipboardList,
  },
  {
    href: '/app/validate',
    label: '제출 전 검증',
    description: '누락 · 서명 · 개인정보를 점검합니다',
    icon: ShieldCheck,
  },
]

export const settingsNav: NavItem = {
  href: '/app/settings',
  label: '설정 및 개인정보',
  description: '저장 공간과 개인정보 관리',
  icon: Settings,
}
