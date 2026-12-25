import { ContactPage } from '@/components/marketing/pages'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata(
  '/contact',
  'ko',
  '문의 · PAPERLY',
  'PAPERLY 사용 중 막힌 점이나 개선 의견을 보내 주세요. 문서 파일은 보내지 마시고 상황만 간단히 알려 주세요.',
)

export default function Page() {
  return <ContactPage locale="ko" />
}
