import { ContactPage } from '@/components/marketing/pages'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata(
  '/contact',
  'en',
  'Contact · DOITGO',
  'Tell us where you got stuck or what could work better in DOITGO. Do not send documents — just describe what happened.',
)

export default function Page() {
  return <ContactPage locale="en" />
}
