import { GuidePage } from '@/components/marketing/pages'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata('/guide', 'en', 'PAPERLY PDF guides', 'How to edit, sign, merge, split and convert PDFs.')

export default function Page() {
  return <GuidePage locale="en" />
}
