import { FaqPage } from '@/components/marketing/pages'
import { pageMetadata } from '@/lib/site/config'

export const metadata = pageMetadata('/faq', 'ko', '두잇고(DOITGO) 자주 묻는 질문: 무료 여부, 파일 보관, 지원 형식', '두잇고는 무료인지, 파일이 서버로 전송되는지, HWP와 Excel을 고칠 수 있는지, 서명에 효력이 있는지 답합니다.')

export default function Page() {
  return <FaqPage locale="ko" />
}
