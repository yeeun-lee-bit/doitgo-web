import { GuidePage } from '@/components/marketing/pages'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata('/guide', 'ko', 'PAPERLY PDF 사용 가이드', 'PDF 편집, 서명, 병합, 분할, 변환 순서를 설명합니다.')

export default function Page() {
  return <GuidePage locale="ko" />
}
