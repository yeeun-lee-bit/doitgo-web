import { notFound } from 'next/navigation'
import { AudiencePage } from '@/components/marketing/guide-pages'
import { pageMetadata } from '@/lib/site/config'
import { AUDIENCES } from '@/lib/site/guides'

export const dynamicParams = false
export const generateStaticParams = () => AUDIENCES.map(({ slug }) => ({ slug }))

type Props = { params: Promise<{ slug: string }> }
const find = async (params: Props['params']) => {
  const { slug } = await params
  return AUDIENCES.find((item) => item.slug === slug) ?? notFound()
}

export async function generateMetadata({ params }: Props) {
  const item = await find(params)
  return pageMetadata(`/for/${item.slug}`, 'ko', `${item.title.ko} | 두잇고 DOITGO`, item.description.ko)
}

export default async function Page({ params }: Props) {
  return <AudiencePage audience={await find(params)} locale="ko" />
}
