import { GuideIndexPage } from '@/components/marketing/guide-pages'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata('/guide', 'en', 'DOITGO guides: HWP forms, PDF size limits, redaction and more', 'Step-by-step guides for common paperwork: open and fill in HWP files, get a PDF under a size limit, hide ID numbers, combine certificates and sign contracts.')

export default function Page() {
  return <GuideIndexPage locale="en" />
}
