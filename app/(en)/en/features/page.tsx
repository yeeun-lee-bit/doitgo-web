import { FeaturesIndexPage } from '@/components/marketing/pages'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata(
  '/features',
  'en',
  'Features · PAPERLY',
  'Edit, sign, merge, split, rotate and convert PDFs, check HWPX files and build formatted documents — with a clear list of what PAPERLY does and does not support.',
)

export default function Page() {
  return <FeaturesIndexPage locale="en" />
}
