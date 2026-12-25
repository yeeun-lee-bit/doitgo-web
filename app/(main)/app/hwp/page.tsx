import type { Metadata } from 'next'
import { HwpView } from '@/components/hwp/hwp-view'

export const metadata: Metadata = {
  title: 'HWP 호환성 검사',
  description:
    'HWP 5.0과 HWPX 문서의 실제 형식, 구조, 보호 설정, 텍스트 추출 가능 여부를 브라우저에서 검사합니다.',
}

export default function HwpPage() {
  return <HwpView />
}
