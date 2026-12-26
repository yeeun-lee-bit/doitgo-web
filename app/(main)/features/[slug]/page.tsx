import { notFound } from 'next/navigation'
import { FeaturePage } from '@/components/marketing/pages'
import { pageMetadata } from '@/lib/site/config'
import { FEATURES } from '@/lib/site/content'

export const dynamicParams = false
export const generateStaticParams = () => FEATURES.map(({ slug }) => ({ slug }))

type Props = { params: Promise<{ slug: string }> }
const find = async (params: Props['params']) => {
  const { slug } = await params
  return FEATURES.find((f) => f.slug === slug) ?? notFound()
}

export async function generateMetadata({ params }: Props) {
  const f = await find(params)
  return pageMetadata(`/features/${f.slug}`, 'ko', `${f.title.ko} | 두잇고 DOITGO`, f.description.ko)
}

export default async function Page({ params }: Props) {
  return <FeaturePage feature={await find(params)} locale="ko" />
}
