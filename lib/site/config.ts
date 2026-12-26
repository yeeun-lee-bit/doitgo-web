import type { Metadata } from 'next'
import type { Locale } from '@/lib/i18n'

/** Cloudflare Pages 운영 주소. 환경 변수 NEXT_PUBLIC_SITE_URL로 바꿀 수 있습니다. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://doitgo.pages.dev').replace(/\/$/, '')

/** 검색 등록 서비스의 소유 확인 값. Cloudflare Pages 환경 변수로 넣으면 첫 화면에 태그가 생깁니다. */
export const verification: Metadata['verification'] = {
  google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
  other: {
    ...(process.env.NEXT_PUBLIC_NAVER_SITE_VERIFICATION ? { 'naver-site-verification': process.env.NEXT_PUBLIC_NAVER_SITE_VERIFICATION } : {}),
    ...(process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION ? { 'msvalidate.01': process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION } : {}),
  },
}

/** 언어별 주소. 한국어는 그대로, 영어는 /en 아래입니다. 정적 내보내기의 trailingSlash에 맞춥니다. */
export const localized = (path: string, locale: Locale) => {
  const base = locale === 'ko' ? path : path === '/' ? '/en' : `/en${path}`
  if (base === '/') return '/'
  return base.endsWith('/') ? base : `${base}/`
}

export function pageMetadata(path: string, locale: Locale, title: string, description: string, type: 'website' | 'article' = 'website'): Metadata {
  const url = localized(path, locale)
  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: url,
      languages: { ko: localized(path, 'ko'), en: localized(path, 'en'), 'x-default': localized(path, 'en') },
    },
    openGraph: {
      type,
      siteName: locale === 'ko' ? '두잇고 DOITGO' : 'DOITGO',
      url,
      title,
      description,
      locale: locale === 'ko' ? 'ko_KR' : 'en_US',
      alternateLocale: locale === 'ko' ? 'en_US' : 'ko_KR',
      images: [{ url: '/og.png', width: 1200, height: 630, alt: locale === 'ko' ? '두잇고 DOITGO 문서 도구' : 'DOITGO document tools' }],
    },
    twitter: { card: 'summary_large_image', title, description, images: ['/og.png'] },
  }
}
