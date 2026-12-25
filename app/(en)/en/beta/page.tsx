import { BetaPage } from '@/components/marketing/pages'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata('/beta', 'en', 'PAPERLY beta testers', 'Try PAPERLY and tell us what to improve.')

export default function Page() {
  return <BetaPage locale="en" />
}
