import type { Metadata } from 'next'
import type { Locale } from '@/lib/i18n'

/** Cloudflare Pages 운영 주소. 환경 변수 NEXT_PUBLIC_SITE_URL로 바꿀 수 있습니다. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://paperly.pages.dev').replace(/\/$/, '')

/** 언어별 주소. 한국어는 그대로, 영어는 /en 아래입니다. 정적 내보내기의 trailingSlash에 맞춥니다. */
export const localized = (path: string, locale: Locale) => {
  const base = locale === 'ko' ? path : path === '/' ? '/en' : `/en${path}`
  if (base === '/') return '/'
  return base.endsWith('/') ? base : `${base}/`
}

export function pageMetadata(path: string, locale: Locale, title: string, description: string): Metadata {
  const url = localized(path, locale)
  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: url,
      languages: { ko: localized(path, 'ko'), en: localized(path, 'en'), 'x-default': localized(path, 'en') },
    },
    openGraph: {
      type: 'website',
      siteName: 'PAPERLY',
      url,
      title,
      description,
      locale: locale === 'ko' ? 'ko_KR' : 'en_US',
      alternateLocale: locale === 'ko' ? 'en_US' : 'ko_KR',
      images: [{ url: '/og.png', width: 1200, height: 630, alt: 'PAPERLY' }],
    },
    twitter: { card: 'summary_large_image', title, description, images: ['/og.png'] },
  }
}
