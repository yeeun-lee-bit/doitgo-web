# Development Guide


## 실행과 검사

Node.js 22를 기준으로 합니다. `.nvmrc`는 `22`, `package.json`의 `engines.node`는 `22.x`, `@types/node`는 `^22`로 맞춰져 있으며 pnpm 버전은 `packageManager`(`pnpm@12.3.4`)로 고정합니다.

```bash
nvm use                          # 선택: .nvmrc의 Node 22 적용
pnpm install --frozen-lockfile   # Node 22.24.0 · pnpm 12.3.4 기준 검증
pnpm dev                         # 개발 서버 http://localhost:3000
pnpm typecheck                   # tsc --noEmit
pnpm check:i18n                  # tr() 문구의 영어 번역 누락 검사
pnpm check                       # typecheck + i18n
pnpm build                       # 정적 내보내기 → out/
pnpm preview                     # out/ 결과를 로컬에서 확인 (serve)
```

`next.config.mjs`에 `output: 'export'`와 `trailingSlash: true`가 설정되어 있어 `pnpm build` 결과 `out/`에 정적 파일이 생성됩니다.
서버 런타임, 서버 액션, Route Handler에 의존하지 않습니다.

## Cloudflare Pages 배포

자세한 절차는 [docs/DEPLOY_CLOUDFLARE.md](./docs/DEPLOY_CLOUDFLARE.md)를 따르세요.

| 항목 | 값 |
|---|---|
| 빌드 명령 | `pnpm build` |
| 빌드 결과 디렉터리 | `out` |
| 환경 변수 | `NEXT_PUBLIC_SITE_URL=https://doitgo.pages.dev` (선택) |
| 보안 헤더 | `public/_headers` → `out/_headers` |
| 이전 주소 연결 | `public/_redirects` → `out/_redirects` |
| Node 버전 | 22 (`.nvmrc` = `22`, `engines.node` = `22.x`) |

Cloudflare Pages 대시보드에서 프로젝트를 만들고 이 Git 저장소를 연결하면 `main`에 푸시할 때마다 자동 배포됩니다.
Direct Upload를 쓸 경우 `npx wrangler pages deploy out --project-name=doitgo`로 같은 결과를 올릴 수 있습니다.

Cloudflare Pages는 `.nvmrc`로 Node.js 22를, `packageManager`로 pnpm 12.3.4를 자동 선택합니다. Vercel도 `engines.node`(`22.x`)와 `packageManager`를 인식해 같은 버전으로 빌드할 수 있지만, `public/_headers`와 `public/_redirects`는 Cloudflare Pages 전용이므로 운영 배포는 Cloudflare Pages만 사용합니다. `vercel.json`은 필요성이 검증될 때까지 유지합니다.

`NEXT_PUBLIC_SITE_URL`을 바꾸면 canonical·hreflang·sitemap·Open Graph 주소가 함께 바뀝니다. 값이 없으면 `https://doitgo.pages.dev`를 사용합니다.

## 디렉터리 구조

```
app/
  (main)/            한국어 공개 페이지와 작업 화면 (/app, /editor)
  (en)/en/           영어 페이지 (/en/...)
  globals.css        디자인 토큰과 유틸리티
components/
  landing/           랜딩 화면, 편집기 미리보기, PDF 끌어다 놓기
  marketing/         공용 헤더·푸터, 기능·가이드·FAQ·문의 페이지
  doitgo/            작업 공간 셸, 공용 UI
  editor/            PDF 편집기 (페이지 목록 · 캔버스 · 속성 패널)
  ...                변환·정리·서명·서식·지원서·검증 화면
lib/
  pdf/               pdf-lib·PDF.js 처리 로직
  i18n/              한국어 원문을 키로 쓰는 번역 (en.ts)
  site/              주소·메타데이터·기능 소개 문구
  db.ts, data.ts     IndexedDB 저장소와 SWR 훅
public/              글꼴, PDF.js 자원, 서비스 워커, _headers, _redirects
docs/                배포·SEO·로드맵 문서
legacy/              이전 정적 HTML 보관 (배포되지 않음)
```

## 다국어와 검색 페이지

- 화면 문구는 `tr('한국어 원문')`으로 감싸고 `lib/i18n/en.ts`에 영어를 추가합니다. 누락 검사: `pnpm check:i18n`.
- 한국어는 `/`, 영어는 `/en/` 아래입니다. UI 언어는 설정과 상단 전환 버튼에서 바꿀 수 있습니다.
- 소개·기능·FAQ 문구: `lib/site/content.ts`
- 검색 설정과 등록: `docs/seo-setup.md`
- sitemap·robots·manifest는 정적 생성됩니다. `robots.txt`는 `/editor`와 `/app/`을 제외하고 `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot` 등 검색 크롤러를 허용합니다.
- 각 공개 페이지에 canonical, hreflang(ko/en/x-default), Open Graph, Twitter 카드, JSON-LD가 있습니다.

## PDF.js 자원

`pdfjs-dist`를 업데이트하면 다음을 다시 복사합니다.

```bash
cp node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs public/pdf.worker.min.mjs
cp -r node_modules/pdfjs-dist/wasm/. public/pdfjs/wasm/
cp -r node_modules/pdfjs-dist/standard_fonts/. public/pdfjs/standard_fonts/
```

## 지원 범위

| 항목 | 상태 |
|---|---|
| PDF 본문 글자 수정, 텍스트·이미지·서명, 양식, 찾아 바꾸기, 머리말·쪽 번호·워터마크, 영구 가림 | 지원 (문단 자동 재배치 없음) |
| OCR(한국어·영어), 압축, 비밀번호, 병합·분할·추출·회전·순서, 일괄 처리 | 지원 |
| HWP·HWPX 열기, 문단·표 칸 글자 수정, 확인란, 서명·도장, 내 글꼴, HWP·HWPX·PDF 저장 | 지원 (글꼴·표 모양 편집 없음) |
| XLSX 원본 서식 유지 편집, 정렬·필터·중복 제거·자료 합치기, CSV·PDF 내보내기 | 지원 (차트·피벗·조건부 서식은 보존만) |
| Word·Excel·PowerPoint 변환 | 내용·표 구조 중심. PowerPoint는 글 위주 |
| 문서함: 폴더, 즐겨찾기, 휴지통, 버전 기록, 미리보기 | 지원 (이 브라우저에만 저장) |
| 문서 서식, 입사지원서 작성, 제출 전 검증 | 지원 |
| 인증서 전자서명, DRM·배포용 문서, 공동 편집, 클라우드 동기화 | 미지원 |

## 알아둘 제한

- 글꼴 파일은 `scripts/build-fonts.mjs`로 만들며, 자주 쓰는 한글 2,350자(core)만 먼저 받고 부족할 때 전체(full)를 받습니다. 편집기 화면과 PDF의 줄바꿈·위치는 `lib/pdf/text-layout.ts`와 `lib/editor/layout.ts` 하나로 계산합니다. 한쪽만 바꾸지 마세요.
- 저장할 때 쓴 글자만 골라 글꼴을 넣습니다. 내장 글꼴에 없는 글자가 있으면 저장을 멈추고 어떤 글자인지 알려 줍니다.
- PDF 본문 수정은 줄 단위입니다. 원본 글꼴에 필요한 글자가 없으면 비슷한 글꼴로 바뀝니다.
- 형식 변환은 원본과 완전히 같지 않습니다. 유지되는 범위를 변환 전에 표시합니다.
- 한글 엔진(약 11MB)과 OCR 자료는 해당 기능을 처음 쓸 때만 내려받습니다.
- 백업은 암호화되지 않으며 최대 200MB입니다.
- 편집 자동 저장은 원본 문서별 1건입니다. 여러 탭에서 같은 문서를 편집하면 마지막 저장이 남습니다.
- 데이터는 브라우저(IndexedDB)에만 저장됩니다. 계정·클라우드 동기화는 없습니다.

## 브라우저 저장소 구조

- 문서함은 IndexedDB `paperly`(버전 1)에 그대로 두고, 새 자료(폴더·버전 기록·자동 백업·편집 초안·내 글꼴)는 `doitgo-extra`에 따로 둡니다. 그래서 이전 배포로 롤백해도 문서함이 열립니다.
- 새 배포를 처음 열 때 문서를 한 벌 복사해 둡니다(`lib/constants.ts`의 `DATA_RELEASE`). 설정에서 업데이트 전으로 되돌릴 수 있습니다. 저장 형식을 바꾸는 배포에서는 이 값을 올리세요.

## 시험

| 명령 | 내용 |
|---|---|
| `pnpm test:engine` | 문서 엔진 (PDF·HWP·Office 변환) |
| `pnpm test:sheet` | Excel 편집 엔진. 이어서 `python3 tests/check_sheets.py`로 openpyxl·LibreOffice 대조 |
| `pnpm test:forms <폴더>` | 가지고 있는 HWP·HWPX 서식을 실제로 고치고 저장·재열기. 서식은 저장소에 올리지 않습니다 |
| `pnpm test:ui` | 빌드한 화면 전체 과정. `BROWSER`·`CHANNEL`·`BASE_URL`로 브라우저와 배포 주소 지정 |
| `pnpm test:migrate <이전 out>` | 이전 배포 → 새 배포 → 롤백 → 새 배포 |

## 브랜드명 변경 (PAPERLY → DOITGO)

- 화면·메타데이터·문서 문구의 브랜드명은 DOITGO이며 운영 주소는 `https://doitgo.pages.dev`입니다.
- 기존 이용자 데이터를 유지하기 위해 저장소 키는 바꾸지 않았습니다. IndexedDB `paperly`, localStorage `paperly.locale`·`paperly.locale.hint`·`paperly.paper`, 서비스 워커 캐시 `paperly-web-v1`을 그대로 사용합니다.
- 백업 파일은 새 백업에도 기존 식별자(`PAPERLY`)를 기록하고, 복원할 때 `PAPERLY`와 `DOITGO`를 모두 허용합니다.
- Cloudflare Pages 프로젝트 이름은 `doitgo`입니다. GitHub 저장소 이름 변경 시 배포 연결을 확인하세요.

## PWA

`/manifest.webmanifest`, 아이콘, 서비스 워커(네트워크 우선)가 있습니다. 오프라인에서는 한 번 방문한 화면과 자원만 동작합니다. 문서 내용은 서비스 워커 캐시에 저장되지 않습니다.

## 이전 자료

- 이전 모바일 앱 패키징(Android/iOS, Capacitor)은 이 웹 저장소에서 제외했습니다. 기존 앱은 `yeeun-lee-bit/applyform-ai`에 있습니다.
- 이전 정적 사이트 HTML은 `legacy/`에 보관하며 배포되지 않습니다.
- 남은 일은 [기능 현황과 로드맵](./roadmap.md)을 보세요.

[테스트 결과](./TEST_RESULTS.md) · [출시 체크리스트](./RELEASE_CHECKLIST.md) · [Cloudflare 배포](./docs/DEPLOY_CLOUDFLARE.md)
