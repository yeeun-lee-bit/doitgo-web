import { FeaturesIndexPage } from '@/components/marketing/pages'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata(
  '/features',
  'ko',
  '기능별 안내 · PAPERLY',
  'PDF 편집, 서명, 병합·분할, 이미지 변환, HWPX 호환성 검사, 문서 서식과 입사지원서 작성까지 PAPERLY의 기능과 지원 범위를 정리했습니다.',
)

export default function Page() {
  return <FeaturesIndexPage locale="ko" />
}
