import { FaqPage } from '@/components/marketing/pages'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata('/faq', 'en', 'PAPERLY FAQ', 'How PAPERLY stores files, what it supports and what it does not.')

export default function Page() {
  return <FaqPage locale="en" />
}
