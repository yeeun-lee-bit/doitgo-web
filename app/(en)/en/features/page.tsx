import { FeaturesIndexPage } from '@/components/marketing/pages'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata(
  '/features',
  'en',
  'Features: edit and convert PDF, HWP and Excel | DOITGO',
  'Edit, sign, compress and OCR PDFs, edit Korean HWP and Excel files, convert formats and build job applications, with the limits of each feature.',
)

export default function Page() {
  return <FeaturesIndexPage locale="en" />
}
