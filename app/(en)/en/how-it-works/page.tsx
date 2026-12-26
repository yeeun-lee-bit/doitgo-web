import { ProcessingPage } from '@/components/marketing/guide-pages'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata('/how-it-works', 'en', 'How DOITGO handles your files: no upload, processed in the browser', 'DOITGO processes documents in your browser and does not send them to a server. See the architecture with links to the code, how to verify it, and what it cannot protect against.')

export default function Page() {
  return <ProcessingPage locale="en" />
}
