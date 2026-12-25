# DOITGO

**LESS PAPERWORK, MORE LIFE.**

Free, browser-based PDF & document workspace.

복잡한 문서 작업은 줄이고, 중요한 일에 집중하세요.

DOITGO(두잇고)는 회원가입이나 프로그램 설치 없이 PDF 편집, 문서 작성, 파일 변환, 서명 및 제출 전 검증을 지원하는 무료 웹서비스입니다.

**[Live Demo · 서비스 바로가기](https://doitgo.pages.dev/)**

## Key Features

- PDF Editor — 텍스트, 이미지, 서명 추가
- PDF Organizer — 병합, 분할, 추출, 회전 및 순서 변경
- File Converter — 이미지와 PDF 간 변환, PDF 텍스트 추출
- Document Builder — 공문서, 보고서 및 일반 문서 작성
- Application Builder — 단계별 입사지원서 작성
- Document Validator — 제출 전 검증
- Local Workspace — 브라우저 기반 문서 관리
- Multilingual Support — 한국어 및 영어 지원

## Why DOITGO?

Free to use · No sign-up · No installation · Client-side document processing · Korean document workflows

## Tech Stack

| Category | Technology |
|---|---|
| Framework | Next.js 16 |
| Frontend | React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| PDF Processing | pdf-lib, PDF.js, Fontkit |
| Local Storage | IndexedDB |
| State & Data | Zustand, SWR |
| Deployment | Cloudflare Pages |
| Runtime | Node.js 22, pnpm |

## Development Roadmap

- [x] Browser-based PDF tools and document templates
- [x] Application builder and signature tools
- [x] Korean and English support
- [x] Public web deployment
- [ ] PDF size and rendering performance optimization
- [ ] Advanced rich-text, table and image editing
- [ ] PDF compression and OCR
- [ ] Extended HWP/HWPX and Office document compatibility
- [ ] Mobile application release

## Feedback

Bug reports and feature suggestions are welcome through GitHub Issues. Please do not attach confidential documents or personal information.

## Developer

**Yeeun Lee | LY STUDIO**

Independent developer building practical digital tools for everyday life.

## License

Public visibility does not itself grant permission to redistribute or commercially reuse the source code. See any applicable license files and third-party notices in this repository.

---

## Developer Documentation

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
| PDF 텍스트·이미지·서명 배치, 병합·분할·추출·회전·순서 | 지원 |
| 이미지↔PDF, PDF→텍스트 | 지원 |
| HWPX | 구조 검사, 텍스트 추출 (서식·표 배치 보존 안 함) |
| HWP 5.0 | 구조 검사만 |
| 문서 서식, 입사지원서 작성, 제출 전 검증 | 지원 |
| HWP/HWPX 편집·PDF 변환, OCR, PDF 압축, 마스킹, 원본 글자 수정, 인증 전자서명 | 미지원 |

## 브랜드명 변경 (PAPERLY → DOITGO)

- 화면·메타데이터·문서 문구의 브랜드명은 DOITGO이며 운영 주소는 `https://doitgo.pages.dev`입니다.
- 기존 이용자 데이터를 유지하기 위해 저장소 키는 바꾸지 않았습니다. IndexedDB `paperly`, localStorage `paperly.locale`·`paperly.locale.hint`·`paperly.paper`, 서비스 워커 캐시 `paperly-web-v1`을 그대로 사용합니다.
- 백업 파일은 새 백업에도 기존 식별자(`PAPERLY`)를 기록하고, 복원할 때 `PAPERLY`와 `DOITGO`를 모두 허용합니다.
- Cloudflare Pages 프로젝트 이름은 `doitgo`입니다. GitHub 저장소 이름 변경 시 배포 연결을 확인하세요.

## 알아둘 제한

- 글꼴 전체를 PDF에 넣기 때문에 글자를 추가한 PDF는 파일이 MB 단위로 커집니다.
- Pretendard에 없는 글자는 편집기 저장이 차단됩니다. 지원서·서식·리포트 화면에는 이 검사가 없습니다.
- 백업은 암호화되지 않으며 최대 200MB입니다.
- 편집 자동 저장은 원본 문서별 1건입니다. 여러 탭에서 같은 문서를 편집하면 마지막 저장이 남습니다.
- 데이터는 브라우저(IndexedDB)에만 저장됩니다. 계정·클라우드 동기화는 없습니다.

## PWA

`/manifest.webmanifest`, 아이콘, 서비스 워커(네트워크 우선)가 있습니다. 오프라인에서는 한 번 방문한 화면과 자원만 동작합니다. 문서 내용은 서비스 워커 캐시에 저장되지 않습니다.

## 이전 자료

- 이전 모바일 앱 패키징(Android/iOS, Capacitor)은 이 웹 저장소에서 제외했습니다. 기존 앱은 `yeeun-lee-bit/applyform-ai`에 있습니다.
- 이전 정적 사이트 HTML은 `legacy/`에 보관하며 배포되지 않습니다.
- 로드맵(미구현): HWP/HWPX 호환 변환, DOC/DOCX·XLS/XLSX·PPT/PPTX 변환, OCR, AI 문서 분석.

[테스트 결과](./TEST_RESULTS.md) · [출시 체크리스트](./RELEASE_CHECKLIST.md) · [Cloudflare 배포](./docs/DEPLOY_CLOUDFLARE.md)
