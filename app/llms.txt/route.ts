import { localized, SITE_URL } from '@/lib/site/config'
import { FEATURES } from '@/lib/site/content'
import { AUDIENCES, CONTENT_DATE, GUIDES } from '@/lib/site/guides'
import { SOURCE_URL } from '@/lib/site/schema'

export const dynamic = 'force-static'

/** AI 도구가 읽는 보조 요약(https://llmstxt.org). Google 검색 노출에는 영향을 주지 않습니다. */
export function GET() {
  const url = (path: string, locale: 'ko' | 'en') => SITE_URL + localized(path, locale)
  const line = (path: string, name: { ko: string; en: string }, text: { ko: string; en: string }) =>
    `- [${name.en}](${url(path, 'en')}): ${text.en} (한국어: [${name.ko}](${url(path, 'ko')}))`
  const body = `# DOITGO (두잇고)

> DOITGO is a free, browser-based document tool made by LY STUDIO in South Korea. It edits and converts PDF, Korean HWP/HWPX and Excel (XLSX) files with no install or account. Files are processed in the browser and are not sent to a server. Interface languages: Korean and English.

두잇고(DOITGO)는 PDF, 한글(HWP·HWPX), Excel 문서를 설치와 가입 없이 브라우저에서 고치고 바꾸는 무료 문서 도구입니다. 파일을 서버로 보내지 않습니다.

- Price: free. No account, no watermark, no daily limit.
- Limits: 50MB per file; merging up to 100MB in total; batch jobs up to 50 PDFs.
- Not supported: certificate-based e-signatures, real-time collaboration, cloud sync, DRM or distribution-locked files, XLS/XLSM/DOC/PPT, editing Word or PowerPoint in their original layout. Signatures are images and do not verify identity.
- Conversions to and from Word, PowerPoint and PDF move text and tables; the exact design is not preserved.
- DOITGO is not affiliated with Hancom, Microsoft or Adobe.
- Last reviewed: ${CONTENT_DATE}

## Core pages

- [Home](${url('/', 'en')}): overview, all tools and what is not supported (한국어: [홈](${url('/', 'ko')}))
- [How files are handled](${url('/how-it-works', 'en')}): architecture, how to verify that nothing is uploaded, and limits (한국어: [파일 처리 방식](${url('/how-it-works', 'ko')}))
- [FAQ](${url('/faq', 'en')}): common questions (한국어: [자주 묻는 질문](${url('/faq', 'ko')}))
- [Source code](${SOURCE_URL}): public GitHub repository

## Guides

${GUIDES.map((item) => line(`/guide/${item.slug}`, item.title, item.description)).join('\n')}

## Features

${FEATURES.map((item) => line(`/features/${item.slug}`, item.name, item.description)).join('\n')}

## For specific readers

${AUDIENCES.map((item) => line(`/for/${item.slug}`, item.name, item.description)).join('\n')}

## Optional

- [Privacy policy](${url('/privacy', 'en')})
- [Terms](${url('/terms', 'en')})
- [Contact](${url('/contact', 'en')})
`
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
