# 검색·AI 검색 노출: 구성과 등록 방법

여기 있는 설정은 **발견되고 읽힐 수 있게** 하는 준비입니다. 검색 순위나 AI 답변의 인용은 누구도 보장할 수 없습니다.

## 1. 사이트에 들어 있는 것

| 항목 | 위치 | 설명 |
|---|---|---|
| 소개 페이지 88개(한국어 44, 영어 44) | `lib/site/content.ts`, `features-more.ts`, `guides.ts` | 기능 23, 상황별 가이드 8, 대상별 안내 4, 파일 처리 방식, FAQ 등 |
| `/robots.txt` | `app/robots.ts` | 모든 크롤러 허용. OAI-SearchBot, Googlebot, Bingbot, PerplexityBot, Yeti(네이버)를 이름으로 명시 |
| 작업 화면 제외 | `app/(main)/app/layout.tsx`, `editor/layout.tsx` | `noindex`. robots.txt로 막으면 검색엔진이 이 표시를 읽지 못해 막지 않습니다 |
| `/sitemap.xml` | `app/sitemap.ts` | 모든 소개 페이지, 언어 짝, 실제 수정일 |
| canonical, hreflang | `lib/site/config.ts` | ko, en, x-default(영어) |
| 구조화 데이터 | `lib/site/schema.ts` | Organization, WebSite, WebApplication(SoftwareApplication의 하위 종류), BreadcrumbList, FAQPage, TechArticle, HowTo |
| `/llms.txt` | `app/llms.txt/route.ts` | 콘텐츠 파일에서 자동 생성 |

알아 둘 점:
- `llms.txt`는 보조 문서입니다. Google은 검색에 쓰지 않는다고 안내합니다. ([공식 가이드](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide))
- 별점과 후기는 실제 자료가 없어 넣지 않았습니다. Google은 앱의 별점 표시에 평점이나 후기를 요구하므로 **별이 붙은 검색 결과는 나오지 않습니다.**
- FAQ와 HowTo 데이터는 내용을 이해시키는 용도이며, 검색 결과가 특별한 모양으로 나온다는 뜻이 아닙니다.

글을 고치면 `lib/site/guides.ts`의 `CONTENT_DATE`도 실제 날짜로 바꿉니다. 고치지 않고 날짜만 바꾸지 마세요.

## 2. 검사

```
pnpm build && pnpm test:seo                          # JavaScript 없이 읽히는지, 링크·언어 짝·구조화 데이터
node tests/seo.mjs http https://doitgo.pages.dev     # 상태 코드, 크롤러 이름별 응답
```

GitHub Actions의 `seo`가 푸시할 때와 매주 월요일에 같은 검사를 합니다. 크롤러 **이름만 흉내 낸** 요청이므로, 실제 방문은 아래 도구에서 확인하세요.

## 3. 직접 등록할 곳

세 곳 모두 무료이고 계정이 필요해 대신할 수 없습니다. **운영에 배포한 뒤** 순서대로 하세요.
소유 확인 값은 Cloudflare Pages → doitgo → Settings → Variables and Secrets(Production)에 넣고 **다시 배포**해야 반영됩니다.

### Google Search Console
1. https://search.google.com/search-console → 속성 추가 → **URL 접두어** → `https://doitgo.pages.dev/`
2. 확인 방법에서 **HTML 태그**를 고르고 `content="…"` 안의 값만 복사
3. 환경 변수 `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`에 넣고 다시 배포한 뒤 **확인**
4. Sitemaps에 `sitemap.xml` 제출
5. URL 검사에서 `/`, `/guide/public-job-application/`, `/guide/open-hwp-without-hancom/`, `/features/edit-hwp/`, `/en/`의 색인 생성 요청
6. 설정에 생성형 AI 검색 기능 포함 여부가 보이면 포함으로 되어 있는지 확인

### Bing Webmaster Tools
1. https://www.bing.com/webmasters → **Google Search Console에서 가져오기**가 가장 쉽습니다
2. 직접 추가한다면 HTML 메타 태그 값을 `NEXT_PUBLIC_BING_SITE_VERIFICATION`에 넣고 다시 배포
3. Sitemaps에 `https://doitgo.pages.dev/sitemap.xml` 제출
4. **AI Performance**에서 Copilot과 Bing AI 답변의 인용을 볼 수 있습니다

### 네이버 서치어드바이저
1. https://searchadvisor.naver.com → 웹마스터 도구 → `https://doitgo.pages.dev` 추가
2. **HTML 태그**의 `content` 값을 `NEXT_PUBLIC_NAVER_SITE_VERIFICATION`에 넣고 다시 배포한 뒤 소유 확인
3. 요청 → 사이트맵 제출에 `sitemap.xml`
4. 검증 → robots.txt에서 수집 가능 여부 확인, 요청 → 웹 페이지 수집에 주요 주소 입력

### IndexNow (Bing, 네이버에 변경 알림, 선택)
```
node scripts/indexnow.mjs --dry    # 보낼 주소만 보기
node scripts/indexnow.mjs          # 실제로 보내기. 배포가 끝난 뒤에 한 번
```
자동으로 보내지 않습니다. 접수 응답(200·202)은 색인됐다는 뜻이 아닙니다.

### 등록 창구가 없는 곳
ChatGPT, Perplexity, Gemini에는 사이트를 등록하는 화면이 따로 없습니다. 크롤러가 들어올 수 있고, 검색엔진에 색인되고, 다른 사이트가 언급하는 것이 할 수 있는 일입니다.

## 4. 크롤러와 Cloudflare

- ChatGPT 검색에는 `OAI-SearchBot`이 들어올 수 있어야 합니다. robots.txt를 바꾸면 반영에 약 24시간이 걸립니다. ([OpenAI 문서](https://developers.openai.com/api/docs/bots))
- `GPTBot`은 검색이 아니라 **모델 학습용**입니다. 지금은 허용됩니다. 막으려면 `app/robots.ts`의 rules에 `{ userAgent: 'GPTBot', disallow: '/' }`를 더하세요. 검색 노출과는 별개입니다.
- `*.pages.dev`에는 직접 관리하는 Cloudflare 영역(zone)이 없어 봇 차단 설정도 없습니다. **나중에 개인 도메인을 연결하면** 그 도메인의 Security → Bots에서 AI 봇 차단과 관리형 robots.txt가 꺼져 있는지 확인하세요.
- 미리보기 주소는 Cloudflare가 `X-Robots-Tag: noindex`를 붙여 색인되지 않습니다.

## 5. 방문자 출처

### 지금 바로 되는 것 (코드 변경 없음)
| 알고 싶은 것 | 볼 곳 |
|---|---|
| Google에서 어떤 검색어로 왔나 | Search Console → 실적 |
| Google AI 답변에 나왔나 | Search Console의 생성형 AI 실적 보고서(계정에 보일 때) |
| Bing, Copilot의 인용 | Bing Webmaster Tools → AI Performance |
| 네이버 노출과 클릭 | 서치어드바이저 → 리포트 |

### Cloudflare Web Analytics (선택, 기본은 꺼짐)
ChatGPT, 커뮤니티, 디렉터리에서 온 방문까지 보려면 켭니다. 무료이고 쿠키를 쓰지 않습니다.

1. Cloudflare 대시보드 → Web Analytics → 사이트 추가 → `doitgo.pages.dev` → **수동 설치**에서 `token` 값 복사
2. Pages 환경 변수 `NEXT_PUBLIC_CF_ANALYTICS_TOKEN`에 넣고 다시 배포

토큰을 넣으면 소개 페이지에만 통계 코드가 들어가고, 개인정보처리방침과 처리 방식 페이지의 문구, 보안 정책(CSP)이 함께 바뀝니다. **켜는 순간 "추적 도구를 사용하지 않습니다"라는 약속이 바뀌므로 운영자가 결정해야 합니다.**
**Pages 프로젝트 → Metrics의 Web Analytics(자동 삽입)는 끄세요.** 편집기와 내 문서를 포함한 모든 화면에 통계 코드를 넣습니다. 지금은 보안 정책이 막아 숫자가 모이지 않고, 정책을 풀면 작업 화면까지 집계되어 방침과 어긋납니다. 2026-12-26 미리보기 시험에서 켜져 있는 것을 확인했습니다.

읽는 법과 한계:
- Referrer가 `chatgpt.com`, `perplexity.ai`, `gemini.google.com`, `copilot.microsoft.com`이면 AI 답변의 링크에서 온 방문입니다.
- Google AI 개요에서 온 방문은 `google.com`으로 보여 일반 검색과 구별되지 않습니다.
- 앱 안에서 연 링크는 Referrer가 없어 "직접 방문"으로 잡힙니다. 실제보다 적게 보입니다.
- Cloudflare는 `?utm_source=…` 같은 주소 뒤 값을 기록하지 않습니다. ChatGPT가 붙이는 `utm_source=chatgpt.com`과 직접 붙인 UTM은 **여기서 볼 수 없습니다.** UTM별 집계가 꼭 필요하면 다른 분석 도구가 필요하며, 개인정보 문구를 다시 검토해야 합니다.
- 소개 페이지에서 작업 화면으로 넘어간 뒤에도 이미 불러온 통계 코드는 창을 닫을 때까지 남습니다. 작업 화면의 방문은 따로 세지 않습니다.

### 직접 해 보는 월간 확인
`docs/search-strategy.md`의 질문 10개를 ChatGPT(검색 켬), Perplexity, Gemini, Google에 똑같이 묻고 두잇고가 나왔는지, 설명이 맞는지, 어떤 사이트가 인용됐는지 적습니다. 답은 매번 달라지므로 한 번의 결과로 판단하지 마세요.

## 6. 환경 변수

| 이름 | 용도 |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | 대표 주소. 비우면 `https://doitgo.pages.dev` |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`, `NEXT_PUBLIC_BING_SITE_VERIFICATION`, `NEXT_PUBLIC_NAVER_SITE_VERIFICATION` | 소유 확인 |
| `NEXT_PUBLIC_CF_ANALYTICS_TOKEN` | 방문 통계(선택) |
| `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_FEEDBACK_URL` | 문의 접수(선택) |

모두 HTML에 그대로 드러나는 공개 값입니다. 비밀번호나 비밀 키를 넣지 마세요.
