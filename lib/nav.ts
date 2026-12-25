import {
  ClipboardList,
  FilePenLine,
  Files,
  FileSearch,
  House,
  Layers,
  PenLine,
  RefreshCw,
  Settings,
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
    description: '페이지 순서 변경, 텍스트·서명 배치',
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
    description: '이미지 → PDF, PDF → 이미지·텍스트',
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
    label: 'HWP 호환성 검사',
    description: 'HWP · HWPX 구조를 검사합니다',
    icon: FileSearch,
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
