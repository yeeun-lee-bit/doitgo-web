import { Landing } from '@/components/landing/landing-page'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata(
  '/',
  'ko',
  'PAPERLY — 브라우저에서 PDF 편집·서명·병합·변환',
  'PDF에 텍스트와 서명 이미지를 넣고, 병합·분할·회전·변환하는 문서 도구. 가입 없이 브라우저에서 처리합니다.',
)

export default function Page() {
  return <Landing locale="ko" />
}
