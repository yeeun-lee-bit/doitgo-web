import { FaqPage } from '@/components/marketing/pages'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata('/faq', 'en', 'DOITGO FAQ: price, file storage and supported formats', 'Is DOITGO free, are files uploaded, can it edit HWP and Excel, and is the signature legally binding? Short answers with the limits.')

export default function Page() {
  return <FaqPage locale="en" />
}
