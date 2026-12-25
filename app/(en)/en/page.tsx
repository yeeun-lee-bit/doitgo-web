import { Landing } from '@/components/landing/landing-page'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata(
  '/',
  'en',
  'PAPERLY — Edit, sign, merge and convert PDFs in your browser',
  'Add text and signature images to PDFs, then merge, split, rotate and convert. No account; files are processed in your browser.',
)

export default function Page() {
  return <Landing locale="en" />
}
