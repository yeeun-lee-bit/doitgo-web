import { BetaPage } from '@/components/marketing/pages'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata('/beta', 'ko', 'PAPERLY 베타 테스터 모집', 'PAPERLY를 써 보고 의견을 주실 테스터를 모집합니다.')

export default function Page() {
  return <BetaPage locale="ko" />
}
