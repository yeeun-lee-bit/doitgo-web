import { Landing } from '@/components/landing/landing-page'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata(
  '/',
  'en',
  'DOITGO — Free PDF, HWP and Excel editor in your browser',
  'Edit PDF, Korean HWP and Excel files for free, with no install or account. Sign, merge, compress, OCR and convert in your browser; files are not sent to a server.',
)

export default function Page() {
  return <Landing locale="en" />
}
