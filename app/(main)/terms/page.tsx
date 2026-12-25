import { TermsContent } from '@/components/marketing/terms-content'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata('/terms', 'ko', '이용약관 · PAPERLY', 'PAPERLY 이용 조건')

export default function Page() {
  return <TermsContent />
}
