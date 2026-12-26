import { FeaturesIndexPage } from '@/components/marketing/pages'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata(
  '/features',
  'ko',
  '기능별 안내: PDF·한글·Excel 편집과 변환 | 두잇고 DOITGO',
  'PDF 편집·서명·압축·문자 인식, 한글(HWP)과 Excel 편집, 형식 변환, 입사지원서 작성까지 두잇고의 기능과 지원하지 않는 범위를 정리했습니다.',
)

export default function Page() {
  return <FeaturesIndexPage locale="ko" />
}
