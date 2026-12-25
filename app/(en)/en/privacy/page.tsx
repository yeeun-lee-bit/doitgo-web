import { PrivacyContent } from '@/components/marketing/privacy-content'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata('/privacy', 'en', 'PAPERLY Privacy Policy', 'How PAPERLY handles your data.')

export default function Page() {
  return <PrivacyContent locale="en" />
}
