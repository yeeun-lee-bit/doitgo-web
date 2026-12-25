import { PrivacyContent } from '@/components/marketing/privacy-content'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata('/privacy', 'ko', '개인정보처리방침 · PAPERLY', 'PAPERLY의 데이터 처리 방식')

export default function Page() {
  return <PrivacyContent />
}
