import { ProcessingPage } from '@/components/marketing/guide-pages'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata('/how-it-works', 'ko', '파일은 어떻게 처리되나요? 서버 전송 없는 구조 | 두잇고 DOITGO', '두잇고는 문서를 서버로 보내지 않고 브라우저에서 처리합니다. 실제 코드에 근거한 구조, 직접 확인하는 방법, 보호하지 못하는 것을 설명합니다.')

export default function Page() {
  return <ProcessingPage locale="ko" />
}
