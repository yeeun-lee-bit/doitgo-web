import { FaqPage } from '@/components/marketing/pages'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata('/faq', 'ko', 'PAPERLY 자주 묻는 질문', 'PAPERLY의 저장 방식, 지원 기능과 한계를 정리했습니다.')

export default function Page() {
  return <FaqPage locale="ko" />
}
