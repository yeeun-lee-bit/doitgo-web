# 테스트 결과

## 최종 점검 (2026-12-25, PR #3)

자동 시험은 합성 문서와 공개 견본으로 돌렸습니다. 실제 브라우저·기기는 `.github/workflows/browsers.yml`(GitHub Actions)에서 확인합니다.

| 환경 | 엔진 | 화면 조작 | Excel | 한글 서식 | 화면 배치 |
|---|---|---|---|---|---|
| Chrome 159 (Linux) | 62/62 | 32/32 | 23/23 | 7/7 | 통과 |
| Edge 159 (Windows) | 62/62 | 32/32 | 23/23 | 7/7 | 통과 |
| Firefox 155 | 62/62 | 31/31 | 23/23 | 7/7 | 통과 |
| WebKit 26.6 (macOS) | 62/62 | 아래 참고 | 23/23 | 7/7 | 아래 참고 |
| WebKit 26.6 (Linux) | 61/62 | 31/31 | 23/23 | 7/7 | 통과 |

- 실제 Safari 27.2(macOS), iPhone 시뮬레이터의 Safari 26.2, Android 15 에뮬레이터의 Chrome 124: 열기 → 편집 → 저장 → 다시 열기 통과.
  Actions의 macOS 가상 컴퓨터는 어떤 캔버스도 그리지 못해, 그곳에서는 PDF **그림이 보이는지**를 건너뛰었습니다. iPhone 시뮬레이터와 WebKit에서는 그림까지 확인했습니다.
- Cloudflare 미리보기 주소에서 화면 조작 32/32.
- 저장한 XLSX·DOCX: Microsoft Open XML SDK 검사 7/7.
- WebKit (macOS)에서 커밋 4d7b0be 기준 화면 조작 30/31, 선택 상자 높이 14곳이 44px 미만이었습니다. 이후 커밋에서 고쳤습니다.
- WebKit (Linux)의 1건: 스캔 PDF에서 편집하지 않은 부분의 모양 비교가 3.19% 달라 경고합니다. macOS·다른 브라우저에서는 나오지 않습니다.
- 화면 배치: 26개 화면 × 320·375·390·430·768·1024·1280·1440px × 한국어·영어(416개)에서 넘침·잘림·겹침·16px 미만 입력 칸·44px 미만 단추·12px 미만 글자·axe 위반 0건.
- 한글 서식 공개 견본과 합성 서식 45개: 저장 후 다시 열기 43개 통과. 나머지는 암호 문서 1개, HWP 3.0 문서 1개(저장을 막고 안내).
- 저장소 이전·되돌리기: 이전 버전 → 새 버전 → 복원 → 이전 버전 → 새 버전 8항목 통과.

### 이번 점검에서 찾아 고친 결함
- Blob을 저장하지 못하는 WebKit(예: 개인정보 보호 브라우징)에서 백업 복원이 끝나지 않고 멈춤
- 저장과 초안 쓰기가 겹치면 저장한 문서의 초안이 다시 생길 수 있음
- Safari에서 선택 상자가 권장 높이보다 작음

### 확인하지 못한 것
- 한컴오피스와 MS Office 프로그램에서 직접 열기
- 실제 iPhone·Android 기기, 실제 카카오톡 앱(접속 정보를 흉내 내어 시험)
- 스크린리더, 영어 문구의 원어민 검수

---

# 이전 기록 (2026-12-25, DOITGO Web)

환경: Linux, pnpm 12.3.4, Next.js 16.4.6, Headless Chromium(agent-browser).
대상: 개발 서버(`http://localhost:3000`)와 정적 내보내기 결과(`out/`, `python3 -m http.server`로 4173에서 제공).
결과 PDF 검증: Node에서 `pdf-lib`로 페이지 수, `pdfjs-dist`(legacy)로 텍스트 추출.

- 1~6장은 2026-12-25 Node 24.16.0 환경에서 수행한 기록입니다.
- 7장은 배포 기준인 Node.js 22.24.0에서 다시 검증한 결과입니다.

**아직 확인하지 않은 것: 실제 Cloudflare Pages 운영 배포 화면·커스텀 도메인·실기기(Safari/모바일)·스크린리더·Search Console 색인.**

## 1. 정적 검사와 빌드

| 검사 | 명령 | 결과 |
|---|---|---|
| 의존성 잠금 일치 | `pnpm install --frozen-lockfile` | 통과 |
| TypeScript | `pnpm typecheck` (`tsc --noEmit`) | 통과 (오류 0) |
| 번역 누락 | `pnpm check:i18n` | 통과 (1320건, 누락 없음) |
| 정적 내보내기 빌드 | `pnpm build` | 통과, 49개 페이지 생성, `out/`에 `_headers`·`_redirects` 포함 |

빌드 산출물 확인:

- `/`, `/en/`, `/features/`, `/en/features/`, 기능 상세 8개(ko/en), `/contact/`, `/en/contact/`, `/privacy/`, `/terms/`, `/guide/`, `/faq/`, `/app/`, `/editor/`, `/sitemap.xml`, `/robots.txt`, `/manifest.webmanifest`, `/_headers`, `/_redirects`, `/pdf.worker.min.mjs`, `/pdfjs/wasm/openjpeg.wasm`, `/icons/icon-192.png` → 모두 HTTP 200 (정적 서버)
- `out/en/index.html` canonical·`og:url` = `https://doitgo.pages.dev/en/`
- `out/sitemap.xml`에 ko/en hreflang 대체 링크 포함 (총 26개 주소)
- `robots.txt`: `/editor`, `/app/` 제외, `OAI-SearchBot`·`ChatGPT-User`·`PerplexityBot`·`Googlebot`·`Bingbot` 허용, `Sitemap:` 표시

## 2. 브라우저에서 실행한 검사

### 랜딩·공개 페이지

| 검사 | 결과 |
|---|---|
| 한국어 랜딩 `/` 1440px 렌더: 히어로·편집기 미리보기·도구 카드 8개·업로드 영역·이용 방법·개인정보·지원 범위·FAQ·CTA·푸터 | 통과, 가로 넘침 없음 (`scrollWidth == clientWidth`) |
| 한국어 랜딩 390px 렌더 | 통과, 가로 넘침 없음 |
| 영어 랜딩 `/en/` 1440px 렌더, 문구 번역 확인 | 통과 |
| 랜딩 끌어다 놓기 영역에서 PDF 선택 → 편집기로 이동 | 통과 |
| `/features/`, `/features/edit-pdf/`, `/en/features/sign-pdf/`, `/guide/`, `/faq/`, `/beta/`, `/contact/`, `/privacy/`, `/terms/` 렌더 | 통과 |
| 없는 주소 | 404 화면 표시 |

### 편집기 (개발 서버, 1440px)

테스트 PDF: 3페이지, 한국어(Pretendard 임베드) + 영어 텍스트.

| 검사 | 결과 |
|---|---|
| 생성한 3페이지 PDF를 랜딩에서 올려 편집기 열림 (`/editor/?doc=...`) | 통과, 3페이지·한글 정상 렌더 |
| 텍스트 도구 → 페이지 클릭 → 속성 패널에 문구 입력 → 캔버스에 반영 | 통과 |
| 확대/축소: 너비에 맞추기 → 114%, 페이지에 맞추기 → 66% (표시값 확인) | 통과 |
| 다음 페이지 버튼 → `2 / 3 페이지`, 2페이지로 스크롤·활성 썸네일 변경 | 통과 |
| 편집본 내려받기 → 파일 저장 → `pdf-lib`로 3페이지 확인, `pdfjs-dist`로 1페이지에 추가한 문구 `Reviewed by DOITGO — 2026` 포함 확인 | 통과 |
| 저장 → “내 문서에 저장했습니다” → `/app/documents/`에 `test-3page (edited).pdf` 표시, 새로고침 후 유지 | 통과 |
| 서명: 그리기 → 이름 입력 → 저장 → “1개” 표시, 서명 미리보기 표시 | 통과 |
| 편집기에서 `tool=signature`로 서명 선택 모달 → 저장한 서명 선택 → 페이지 클릭 배치 → 저장 | 통과 |
| 모바일 390px 편집기: 하단 도구 막대, 페이지 시트, 시트 안 “너비에 맞추기 / 페이지에 맞추기” 표시, 가로 넘침 없음 | 통과 |

### 작업 공간

| 검사 | 결과 |
|---|---|
| `/app/` 한국어 작업 홈: 사이드바(작업/도구/설정), 상단 바, PDF 끌어다 놓기, 도구 카드 8개 | 통과, 가로 넘침 없음 |
| 상단 언어 버튼으로 English → 한국어 전환(새로고침 후 UI 전체 반영) | 통과 |
| `/app/documents/` 문서 목록, 유형 필터·검색·정렬·저장 공간·활동 표시 | 통과 (문서 3건 표시 확인) |
| `/app/signature/`, `/app/convert/`, `/app/organize/`, `/app/format/`, `/app/apply/`, `/app/validate/`, `/app/hwp/`, `/app/settings/`, `/editor/` 화면 렌더 | 모두 통과 (제목·본문 표시) |
| 작업 홈 모바일 390px: 상단 바 + 하단 내비게이션, 가로 넘침 없음 | 통과 |

### 기존 도구 동작 일부

| 검사 | 결과 |
|---|---|
| 파일 변환: PDF → 텍스트 → “텍스트 추출” | 통과, 결과 화면에 문서 텍스트 표시 |
| 위 결과 내려받기 | 통과, TXT 457바이트에 3페이지 텍스트 포함 확인 |
| 페이지 정리: PDF 2개 병합 → 결과 내려받기 | 통과, 병합본 6페이지 확인 |
| 서명 저장·배치 (위 편집기 항목) | 통과 |

### 정적 내보내기에서의 동작

| 검사 | 결과 |
|---|---|
| `out/`을 정적 서버로 제공 → `/` → 랜딩 PDF 업로드 → 편집기 열림 | 통과 |
| 정적 편집기에서 PDF.JS 렌더(페이지·썸네일 표시) | 통과 (로딩 후 정상 표시) |

## 3. 이전 소스의 테스트 결과 (참고)

첨부된 이전 소스의 `TEST_RESULTS.md`에는 2026-12-25 기준 다음이 기록되어 있었습니다. 이번 작업에서 그 전체를 다시 실행하지는 않았습니다.
- 기본 시나리오 31/31, 위치 9/9, 추가 18/18, 반응형 6/6 (일반 빌드·정적 빌드)
- 모의 Capacitor 앱 환경 15/15 — 이 웹 저장소에서는 Capacitor·네이티브 프로젝트를 제외했으므로 해당 없음

## 4. 확인하지 못한 것 · 남은 위험

- **Cloudflare Pages 실제 배포**: 빌드 산출물과 로컬 정적 서버까지만 확인. 대시보드 연결·`https://doitgo.pages.dev` 응답·`_headers` 적용은 배포 후 확인 필요.
- **실기기**: iPhone Safari, Android Chrome/touch 기기에서의 파일 선택·저장·성능은 확인하지 않음.
- **스크린리더**: 코드에 ARIA·포커스 링·건너뛰기 링크를 유지했지만 실제 스크린리더 검증은 하지 않음.
- **일부 도구의 실제 동작**: 문서 서식 생성, 입사지원서 작성, 제출 전 검증, HWP/HWPX 검사, 이미지→PDF, PDF→이미지, PDF 분할·추출·회전은 이번에 화면 렌더만 확인하고 동작 시나리오를 다시 실행하지 않음. (이전 소스에서 통과 기록이 있는 기능이며 코드 로직은 유지)
- **영어 번역 원어민 검수**, 검색 색인·AI 인용 여부.
- **법적 문서**: 개인정보처리방침·이용약관은 초안이며 운영자 문의처·시행일 확정과 법률 검토가 필요.
- **성능**: 큰 PDF(수십 MB) 처리 시간·메모리, 모바일 성능은 측정하지 않음.

## 5. 이번 작업에서 고친 것

- 랜딩을 데스크톱 중심 SaaS 레이아웃으로 재구성(끌어다 놓기 업로드 실동작, 편집기 화면 미리보기, 도구 카드, 이용 방법, 개인정보, 지원 범위, FAQ, 문의).
- 작업 공간 셸: 248px 사이드바, 상단 바(현재 위치·언어 전환·PDF 편집), 모바일 하단 내비게이션 유지.
- 편집기: 상단 바 정리, 이전/다음 페이지, 너비 맞추기·페이지 맞추기, 편집본 내려받기 버튼 추가. 모바일 페이지 시트에도 화면 맞춤 추가.
- 신규 공개 페이지: `/features/`(기능 목록), `/contact/`(문의) ko/en. 공용 헤더·푸터를 랜딩·기능·가이드·FAQ·문의·약관·방침에 통일.
- 정적 내보내기 기본화: `output: 'export'`, `trailingSlash: true`. Vercel 전용 설정·`@vercel/analytics`·Capacitor 의존성 제거. 보안 헤더는 `public/_headers`, 이전 주소는 `public/_redirects`로 이동.
- PDF.js wasm 파일이 `public/pdfjs/wasm/`에서 빠져 있어 `node_modules/pdfjs-dist/wasm/`에서 보완.
- i18n: 편집기 도구 이름 `선택`이 영어에서 “Optional”로 번역되던 문제를 `선택 도구` = “Select”로 분리, 새 문구의 영어 번역 추가.
- 방침·약관의 Vercel/모바일 앱 관련 문구를 Cloudflare Pages 기반 웹 전용 내용으로 정리.

## 6. DOITGO 브랜드명 변경 검증 (2026-12-25)

| 검사 | 결과 |
|---|---|
| `pnpm typecheck` | 통과 (오류 0) |
| `pnpm check:i18n` | 통과 (1320건, 누락 없음) |
| `pnpm build` (정적 내보내기) | 통과, 49개 페이지 생성 |
| `out/index.html` 제목·OG·canonical | `DOITGO — 브라우저에서 PDF 편집·서명·병합·변환`, `og:site_name` DOITGO, `https://doitgo.pages.dev/` |
| `out/en/index.html` | 제목·OG DOITGO, canonical `https://doitgo.pages.dev/en/` |
| `out/manifest.webmanifest` | `name`·`short_name` DOITGO, 아이콘 경로 유지 |
| `out/sitemap.xml`·`out/robots.txt` | 모든 절대 주소 `https://doitgo.pages.dev` |
| 빌드 HTML에서 PAPERLY 문자열 | 0건 (JS 번들의 백업 식별자 상수만 유지) |
| 브라우저 확인 `/`, `/en/`, `/features/`, `/faq/`, `/en/faq/`, `/app/`, `/app/settings/` | 제목·헤더·본문·푸터 모두 DOITGO, 이전 명칭 노출 없음 |
| 아이콘·OG 이미지 | 문서+화살표 마크(`app/icon.svg`, `public/icons/icon-192.png`, `icon-512.png`)와 DOITGO 워드마크 OG(`public/og.png`)로 교체 |

기존 데이터 호환: IndexedDB `paperly`, localStorage `paperly.locale`·`paperly.locale.hint`·`paperly.paper`, 서비스 워커 캐시 `paperly-web-v1`은 변경하지 않았습니다. 백업 파일은 기존 식별자(`PAPERLY`)로 기록하고 복원 시 `PAPERLY`·`DOITGO`를 모두 허용합니다.

## 7. Node.js 22 환경 통일 검증 (2026-12-25)

배포 기준 환경: Node.js 22.24.0, pnpm 12.3.4, Next.js 16.4.6.

| 검사 | 명령 | 결과 |
|---|---|---|
| Node·pnpm 버전 | `node -v` / `pnpm -v` | `v22.24.0` / `12.3.4` |
| 버전 설정 일치 | `.nvmrc` = `22`, `engines.node` = `22.x`, `@types/node` = `22.20.8` | 일치 |
| 의존성 잠금 | `pnpm install --frozen-lockfile` | 통과 |
| TypeScript | `pnpm typecheck` | 통과 (오류 0) |
| 번역 누락 | `pnpm check:i18n` | 통과 (1320건, 누락 없음) |
| 정적 내보내기 빌드 | `pnpm build` | 통과, 49개 페이지 생성 |
| 빌드 산출물 | `out/` | HTML 46개, sitemap URL 32개, 필수 파일(`_headers`, `_redirects`, `sw.js`, PDF.js wasm, 아이콘, OG) 모두 존재, `_next` 누락 자산 0 |
| 정적 서버 | `python3 -m http.server 4173 --directory out` | 21개 주소 모두 200, `/missing-page` 404, `_headers`·`_redirects`는 `public/`과 동일 |
| 브라우저: 정적 빌드 | `http://localhost:4173` 958×798, light | 랜딩 제목·`LESS PAPERWORK, MORE LIFE.` 렌더, 가로 넘침 없음. `/editor/`·`/app/documents/` 로드, 가로 넘침 없음, 콘솔 오류 없음 |
| 브라우저: Node 22 개발 서버 | 임시 복사본에서 `pnpm exec next dev -p 3100` | 서버 프로세스가 Node 22.24.0 바이너리로 실행됨을 `/proc/<pid>/exe`로 확인. `/`와 `/editor/` 200, 랜딩 렌더·가로 넘침 없음·콘솔 오류 없음 |

호환성 확인:

- Cloudflare Pages: `.nvmrc`의 `22`로 Node.js 22를 자동 선택하고 `packageManager`(`pnpm@12.3.4`)를 Corepack으로 읽습니다. `NODE_VERSION=22`는 대시보드에서 덮어쓸 때만 쓰는 보조 설정입니다.
- Vercel: `engines.node`(`22.x`)로 Node.js 22를 선택하고 pnpm 12를 지원합니다. 정적 내보내기(`out/`)도 지원합니다. 다만 `public/_headers`와 `public/_redirects`는 Vercel에서 적용되지 않으므로 운영 배포는 Cloudflare Pages만 사용합니다. `vercel.json`은 삭제하지 않았습니다.
- 실제 Cloudflare Pages·Vercel 클라우드 빌드는 실행하지 않았습니다. Vercel CLI 빌드는 연결된 프로젝트가 없어 실행하지 않았고, 공식 문서의 지원 버전과 저장소 설정으로 호환성만 확인했습니다.
- v0 프리뷰 서버(포트 3000)가 샌드박스 기본 Node 24.16.0으로 이미 실행 중이었고 Next 16은 같은 디렉터리에 dev 서버 중복 실행을 막습니다. 프리뷰는 그대로 두고, Node 22 개발 서버는 임시 복사본(`pnpm install --frozen-lockfile` 후 `next dev -p 3100`)에서 검증했습니다.

## 8. 출시 전 검증과 엔진 1단계 개선 (2026-12-25)

대상: 정적 빌드(`out/`)를 `_headers`(CSP)·`_redirects`를 적용한 로컬 서버로 제공. Chromium(Playwright), WebKitGTK 2.52(WebDriver). 결과 PDF는 qpdf, Poppler, Ghostscript, MuPDF로 다시 열어 검사.

| 측정 | 수정 전 main | 수정 후 |
|---|---|---|
| 1쪽 서식 PDF | 2,494,942 B | 13,089 B |
| 첫 미리보기, 고속 4G(9Mbps)·CPU 4배 저속 | 10.9~11.9초 | 4.1~5.1초 |
| 첫 미리보기, 느린 4G(1.6Mbps)·CPU 4배 저속 | 34.7~35.4초 | 12.6~12.8초 |
| 첫 방문 전송량 | 5,130 KB | 1,659 KB |
| 120쪽 문서 캔버스 메모리 | 463 MB | 8 MB |
| E2E 시나리오 | 34/49 | 49/49 |

- 편집기 화면과 저장된 PDF의 글자 위치 차이: 가로 0.0pt, 세로 0.3pt. 회전·CropBox 문서 포함 최대 1.1pt.
- 서브셋 글꼴은 14,336자 전부 원본 글꼴과 외곽선·너비를 비교해 차이가 없음을 확인.
- WebKitGTK: 서식 PDF, 서명, 편집·저장, 새로고침 복구, 이미지→PDF, 지원서 6/6 통과. Safari와 같은 계열 엔진이지만 **실제 iPhone Safari 검증은 아님**.
- 모바일은 Chromium의 412px·390px 터치 모의 환경. **실기기 검증은 하지 않음.**
- 실행하지 않음: Firefox, 한컴오피스, Adobe Acrobat, 스크린리더, 50MB에 가까운 파일.

## 9. 문서 엔진 고도화 (2026-12-25)

환경: Node.js 22, Chromium 159.0.8154.112(헤드리스)와 Chrome for Testing 159. 빌드 결과(`out/`)를 운영과 같은 보안 헤더로 제공해 확인했습니다. 시험 문서는 모두 합성 문서입니다(`tests/make_fixtures.py`).

| 검사 | 명령 | 결과 |
|---|---|---|
| 타입·번역 | `pnpm check` | 통과 (1,725건, 누락 없음) |
| 빌드, 파일당 25MB 이하 | `pnpm build` | 통과 |
| 엔진 | `pnpm test:engine` | 63/63 통과 |
| 화면 조작과 저장 결과 | `pnpm test:ui` | 19/19 통과 (Chromium, Chrome for Testing 각각) |

`test:ui`는 예전 저장소(버전 1) 열기, 편집 → 저장 → 재열기, 본문 수정, 양식, 가림, 찾아 바꾸기, 복구, 암호, 변환, 한글 문서 표 칸 수정, 문서함, 일괄 처리, 백업 복원, 390px 화면, 영어 화면을 확인합니다.

**실행하지 않은 것**
- Firefox, Safari, Edge: 시험 환경에 설치할 수 없었습니다. 통과로 보지 마세요.
- 실제 휴대전화·태블릿: 화면 크기와 터치만 흉내 냈습니다.
- 저장한 HWP·HWPX·DOCX·XLSX를 한컴오피스·Microsoft Office에서 여는 확인
- 실제 스캔 문서의 OCR 정확도: 합성 스캔 1건에서 핵심 단어 10개를 확인했을 뿐입니다.
