import type { Metadata } from 'next'
import { SignatureView } from '@/components/signature/signature-view'

export const metadata: Metadata = {
  title: '서명',
  description:
    '직접 그린 서명을 기기에 저장하고 PDF 위에 배치합니다. 서명은 서버로 전송되지 않습니다.',
}

export default function SignaturePage() {
  return <SignatureView />
}
