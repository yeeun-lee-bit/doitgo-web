import { Landing } from '@/components/landing/landing-page'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata(
  '/',
  'ko',
  '두잇고(DOITGO) — 무료 PDF·한글·Excel 편집, 설치 없이 브라우저에서',
  'PDF, 한글(HWP), Excel 문서를 설치와 가입 없이 고치는 무료 문서 도구. 서명, 병합, 용량 줄이기, 문자 인식, 변환까지 브라우저에서 처리하고 파일은 서버로 보내지 않습니다.',
)

export default function Page() {
  return <Landing locale="ko" />
}
