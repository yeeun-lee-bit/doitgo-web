import { TermsContent } from '@/components/marketing/terms-content'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata('/terms', 'en', 'DOITGO Terms of Service', 'Terms for using DOITGO.')

export default function Page() {
  return <TermsContent locale="en" />
}
