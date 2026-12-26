import { notFound } from 'next/navigation'
import { GuideDetailPage } from '@/components/marketing/guide-pages'
import { pageMetadata } from '@/lib/site/config'
import { GUIDES } from '@/lib/site/guides'

export const dynamicParams = false
export const generateStaticParams = () => GUIDES.map(({ slug }) => ({ slug }))

type Props = { params: Promise<{ slug: string }> }
const find = async (params: Props['params']) => {
  const { slug } = await params
  return GUIDES.find((item) => item.slug === slug) ?? notFound()
}

export async function generateMetadata({ params }: Props) {
  const item = await find(params)
  return pageMetadata(`/guide/${item.slug}`, 'en', `${item.title.en} | DOITGO`, item.description.en, 'article')
}

export default async function Page({ params }: Props) {
  return <GuideDetailPage guide={await find(params)} locale="en" />
}
