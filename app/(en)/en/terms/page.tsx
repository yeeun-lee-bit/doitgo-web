import { TermsContent } from '@/components/marketing/terms-content'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata('/terms', 'en', 'PAPERLY Terms of Service', 'Terms for using PAPERLY.')

export default function Page() {
  return <TermsContent locale="en" />
}
