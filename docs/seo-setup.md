# 검색 노출 설정과 등록 방법

순위나 AI 답변의 인용은 보장되지 않습니다. 여기 설정은 **발견·색인될 수 있게** 하는 준비입니다.
SEO 내용은 `main` 브랜치에 푸시해 Cloudflare Pages 운영 배포가 끝난 뒤에야 효과가 있습니다.

## 1. 배포 전 환경변수 (Cloudflare Pages → Settings → Environment variables)

| 이름 | 값 | 필수 |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | 실제 대표 주소(예: `https://paperly.pages.dev`) | 권장. 없으면 `https://paperly.pages.dev` 사용 |
| `NEXT_PUBLIC_CONTACT_EMAIL` | 문의 메일 | 문의·베타 의견 접수용 (선택) |
| `NEXT_PUBLIC_FEEDBACK_URL` | 설문(Google Forms 등) 주소 | 선택 |

변수를 바꾸면 다시 배포해야 HTML의 canonical·hreflang·sitemap 주소에 반영됩니다.
Vercel Analytics와 `NEXT_PUBLIC_ANALYTICS`는 이 웹 저장소에서 사용하지 않습니다.

## 2. 생성되는 검색 자원

- `app/sitemap.ts` → `/sitemap.xml`: 한국어·영어 26개 주소(홈, 기능별 안내, 기능 상세 8개, 가이드, FAQ, 문의, 베타, 방침, 약관)와 hreflang 대체 링크
- `app/robots.ts` → `/robots.txt`: `/editor`와 `/app/` 제외, `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Googlebot`, `Bingbot` 허용
- `lib/site/config.ts`의 `pageMetadata()`: 페이지별 canonical, `hreflang`(ko/en/x-default), Open Graph, Twitter 카드
- JSON-LD: 홈(Organization/WebSite/SoftwareApplication), 기능 상세(SoftwareApplication), 기능 목록(CollectionPage), FAQ(FAQPage), 문의(ContactPage)
- `NEXT_PUBLIC_SITE_URL`이 비어 있으면 모든 절대 주소가 `https://paperly.pages.dev`를 사용합니다.

## 3. Google Search Console

1. https://search.google.com/search-console 에서 속성 추가. 직접 산 도메인이 있으면 "도메인" 속성(DNS TXT), 없으면 "URL 접두어" 속성(`https://paperly.pages.dev`).
2. URL 접두어 방식은 HTML 확인 파일을 `public/`에 넣고 배포해 소유권을 확인합니다.
3. Sitemaps에 `sitemap.xml` 제출.
4. URL 검사에서 `/`, `/en/`, `/features/edit-pdf/`, `/en/features/edit-pdf/` 색인 요청.

## 4. Bing Webmaster Tools

1. https://www.bing.com/webmasters 에서 "Google Search Console에서 가져오기"를 선택하면 가장 간단합니다.
2. Sitemap 제출 확인. Bing 색인은 일부 AI 답변 서비스에도 쓰입니다.

## 5. ChatGPT Search · Perplexity · Gemini

- ChatGPT 검색 노출은 **OAI-SearchBot** 접근이 기준입니다([OpenAI 크롤러 문서](https://developers.openai.com/api/docs/bots.md)). `robots.txt`에서 허용했습니다. Cloudflare에서 봇 차단 기능을 켜면 막힐 수 있습니다.
- `GPTBot`(모델 학습용)은 별도 결정입니다. 현재는 `*` 규칙에 따라 허용됩니다. 원치 않으면 `app/robots.ts`에 차단 규칙을 추가하세요.
- Google은 AI 검색 최적화도 SEO이며 특별한 마크업이나 `llms.txt`가 필요 없다고 안내합니다([공식 가이드](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)). 그래서 `llms.txt`는 만들지 않았습니다.

## 6. 유입 확인

- Cloudflare Pages 프로젝트의 **Web Analytics**를 켜면 호스팅 사업자의 집계로 유입 경로를 확인할 수 있습니다. 이 저장소는 별도 분석 스크립트를 넣지 않습니다.
- ChatGPT는 링크에 `utm_source=chatgpt.com`을 붙인다고 [OpenAI 안내](https://help.openai.com/en/articles/12627856-publishers-and-developers-faq)에 나와 있습니다. Cloudflare Web Analytics에서 Referrer를 확인하세요.
- 작업 화면(`/app`, `/editor`)에는 통계 코드를 넣지 않았습니다.
