import { GuideIndexPage } from '@/components/marketing/guide-pages'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata('/guide', 'ko', '두잇고 사용 가이드: 지원서·증명서·계약서 문서 작업 순서', '공공기관 지원서 HWP 작성, PDF 용량 줄이기, 주민등록번호 가리기, 증명서 합치기 등 상황별 문서 작업 순서를 설명합니다.')

export default function Page() {
  return <GuideIndexPage locale="ko" />
}
