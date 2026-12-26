# Cloudflare Pages 배포 가이드

DOITGO Web은 정적 내보내기(`next build` → `out/`)로 빌드되며, Cloudflare Pages 무료 플랜에서 그대로 동작합니다.
서버 런타임·환경별 서버 코드·유료 애드온이 필요하지 않습니다.

## 1. 준비

- Node.js 22 (`.nvmrc` = `22`, `package.json`의 `engines.node` = `22.x`와 일치)
- pnpm 12.3.4 (`packageManager` 필드와 같은 버전)
- Cloudflare 계정과 GitHub 저장소 `yeeun-lee-bit/paperly-web` 접근 권한
- 저장소: private, 기본 브랜치 `main`

## 2. Git 연동으로 배포 (권장)

1. Cloudflare 대시보드 → **Workers & Pages → Create → Pages → Connect to Git**.
2. GitHub 계정을 연결하고 `yeeun-lee-bit/paperly-web`을 선택합니다.
3. 빌드 설정을 아래처럼 입력합니다.

| 항목 | 값 |
|---|---|
| Production branch | `main` |
| Framework preset | `Next.js (Static HTML Export)` 또는 `None` |
| Build command | `pnpm build` |
| Build output directory | `out` |
| Root directory | 저장소 루트 (비워 둠) |
| 환경 변수 | `NEXT_PUBLIC_SITE_URL` = `https://doitgo.pages.dev` (선택) |

4. **Save and Deploy**를 누릅니다. 첫 배포가 끝나면 `https://<프로젝트>.pages.dev` 주소가 나옵니다.
5. 프로젝트 이름을 `doitgo`로 만들면 목표 주소 `https://doitgo.pages.dev`로 바로 배포됩니다. 이미 다른 프로젝트가 그 이름을 쓰고 있다면 **Custom domains**에서 원하는 도메인을 연결하세요.

> Pages 빌드 이미지 v3는 저장소 루트의 `.nvmrc`(`22`)를 읽어 Node.js 22를 자동으로 사용합니다. 대시보드 **Settings → Environment variables**의 `NODE_VERSION=22`는 우선 적용되는 보조 설정이므로 `.nvmrc`와 같은 값으로 유지하세요. pnpm은 `packageManager`(`pnpm@12.3.4`)를 Corepack으로 읽습니다.

### 환경 변수

| 이름 | 값 | 설명 |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://doitgo.pages.dev` | canonical·hreflang·sitemap·OG 주소의 기준. 비워 두면 이 주소를 기본값으로 사용합니다. |
| `NEXT_PUBLIC_CONTACT_EMAIL` | 문의 받을 메일 | 문의/베타 양식의 `이메일로 보내기` 버튼을 켭니다. (선택) |
| `NEXT_PUBLIC_FEEDBACK_URL` | 설문 주소 | 문의/베타 양식의 `온라인 설문 열기` 버튼을 켭니다. (선택) |

`NEXT_PUBLIC_*` 값은 빌드 시 HTML에 포함되므로 값을 바꾸면 **재배포**해야 반영됩니다.

### Node.js 22 · Vercel 빌드 호환성

- 로컬 개발과 배포는 Node.js 22를 기준으로 합니다. `.nvmrc`는 `22`, `package.json`의 `engines.node`는 `22.x`, `@types/node`는 `^22`로 맞춰져 있습니다.
- Cloudflare Pages는 `.nvmrc`와 `packageManager`를 읽어 Node.js 22 · pnpm 12.3.4로 빌드합니다.
- Vercel은 `engines.node`(`22.x`)로 Node.js 22를 선택하고 `packageManager`로 pnpm 12.3.4를 사용합니다. 정적 내보내기(`output: 'export'` → `out/`)도 Vercel에서 지원됩니다.
- 다만 Vercel은 Cloudflare Pages 전용 `public/_headers`와 `public/_redirects`를 적용하지 않습니다. 보안 헤더와 이전 주소 301 연결이 빠지므로 운영 배포는 Cloudflare Pages만 사용합니다.
- `vercel.json`(`framework: nextjs`)은 필요성이 검증될 때까지 삭제하지 않고 유지합니다. 현재 운영 배포에는 영향을 주지 않습니다.

## 3. Direct Upload (CLI)

Git 연동 없이 로컬 빌드 결과를 바로 올릴 수도 있습니다.

```bash
pnpm install --frozen-lockfile
pnpm build
npx wrangler pages deploy out --project-name=doitgo
```

- 처음 실행하면 Cloudflare 로그인(브라우저)이 필요합니다. CI에서는 `CLOUDFLARE_API_TOKEN`과 `CLOUDFLARE_ACCOUNT_ID` 환경 변수를 사용합니다.
- `out/_headers`와 `out/_redirects`가 함께 업로드되어 보안 헤더와 이전 주소 연결이 적용됩니다.

## 4. 보안 헤더와 이전 주소

정적 HTML에는 HTTP 응답 헤더를 설정할 코드가 없으므로 Cloudflare Pages의 파일 규칙을 사용합니다.

- `public/_headers` → `out/_headers`
  - `Content-Security-Policy`: `default-src 'self'` 기준, PDF.js용 `'wasm-unsafe-eval'`·`blob:` 허용, `frame-ancestors 'self'`
  - `X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`, `X-Frame-Options`, `Permissions-Policy`
  - `/_next/static/*` 장기 캐시, `sw.js` 캐시 금지
- `public/_redirects` → `out/_redirects`
  - `/index.html` → `/`
  - `/pdf-tools.html` → `/app/organize/`
  - `/signature.html` → `/app/signature/`
  - `/formatter.html` → `/app/format/`

헤더를 바꾼 뒤에는 반드시 새로 배포하고 `curl -I https://doitgo.pages.dev/`로 확인하세요.
Cloudflare 대시보드의 Transform Rules에서 같은 헤더를 중복으로 설정하지 마세요. 한 곳에서만 관리합니다.

### CSP를 조정해야 할 때

- 외부 스크립트·분석 도구를 추가하면 `script-src`와 `connect-src`에 해당 출처를 추가합니다.
- `frame-ancestors`는 미리보기·임베드 정책에 따라 `'self'` 또는 `'none'`으로 정합니다. 현재는 같은 출처만 허용합니다.
- `public/_headers`는 Cloudflare Pages에서만 적용됩니다. 로컬 `next dev`나 다른 호스팅에서는 보안 헤더가 붙지 않습니다.

## 5. 라우팅 동작

- `next.config.mjs`에 `trailingSlash: true`가 있어 모든 페이지가 폴더형(`/guide/index.html`)으로 생성됩니다.
- Cloudflare Pages는 `/guide` 요청을 `/guide/`로 정규화하고 `index.html`을 제공합니다.
- SPA fallback은 사용하지 않습니다. 모든 공개 페이지와 기능 상세 페이지(8개)가 빌드 시 정적 생성됩니다.
- 없는 주소는 `out/404.html`을 사용합니다.

## 6. PWA와 서비스 워커

- `/manifest.webmanifest`, `/icons/icon-192.png`, `/icons/icon-512.png`, `/sw.js`가 `public/`에서 그대로 배포됩니다.
- `sw.js`는 네트워크 우선이며 실패할 때만 캐시를 사용합니다. 문서 데이터는 캐시하지 않습니다.
- 서비스 워커가 이전 캐시를 물고 있으면 Cloudflare 대시보드 **Caching → Purge Everything** 후 브라우저를 새로고침하세요. 캐시 이름은 `doitgo-web-v2`입니다.

## 7. 배포 후 확인 체크리스트

```bash
curl -I https://doitgo.pages.dev/ | grep -i "content-security-policy\|x-frame-options\|strict-transport"
curl -s https://doitgo.pages.dev/sitemap.xml | head
curl -s https://doitgo.pages.dev/robots.txt
curl -sI https://doitgo.pages.dev/pdf-tools.html | head -1   # 301 → /app/organize/
```

- [ ] `/`, `/en/`, `/features/edit-pdf/`, `/en/features/edit-pdf/`, `/guide/`, `/faq/`, `/contact/`, `/privacy/`, `/terms/` 모두 200
- [ ] `/app/`, `/editor/` 화면이 열리고 PDF를 열어 편집기 기능이 동작
- [ ] PDF 업로드 → 저장 → 내려받기, 서명 배치, 병합·분할이 브라우저에서 동작
- [ ] `sitemap.xml`의 도메인이 실제 배포 주소와 일치
- [ ] `robots.txt`에 `OAI-SearchBot` 허용과 `Sitemap:` 주소가 표시
- [ ] `/_headers`의 CSP로 PDF.js(worker, wasm)가 정상 동작 (콘솔 오류 없음)
- [ ] 모바일 폭에서 하단 도구 막대와 시트가 동작
- [ ] Cloudflare 대시보드에서 **Web Analytics**를 켤 경우, 별도 스크립트 없이 호스팅 통계만 사용하며 방침 문구와 맞는지 확인

## 8. Google Search Console · Bing

1. [Google Search Console](https://search.google.com/search-console)에서 URL 접두어 속성으로 `https://doitgo.pages.dev` 추가
2. 소유권 확인 파일을 `public/`에 넣고 재배포하거나 DNS 확인 방식 사용
3. Sitemaps에 `sitemap.xml` 제출
4. [Bing Webmaster Tools](https://www.bing.com/webmasters)에서 Search Console 가져오기 후 sitemap 확인
5. 자세한 내용은 [docs/seo-setup.md](./seo-setup.md)

## 9. 롤백과 캐시

- Cloudflare Pages → **Deployments**에서 이전 성공 배포의 **Rollback**을 선택합니다.
- 정적 자산은 `/_next/static/*`에 해시 파일명으로 올라가므로 롤백 후에도 캐시 충돌이 없습니다.
- 롤백해도 이용자 문서함은 열립니다. 폴더·버전 기록은 이전 배포에서 보이지 않다가 다시 새 배포로 바꾸면 나타납니다(`pnpm test:migrate`로 확인).
- 도메인을 옮기면 `NEXT_PUBLIC_SITE_URL`을 새 주소로 바꾸고 재배포합니다.

## 10. 문제 해결

| 증상 | 확인할 것 |
|---|---|
| 빌드 실패 `Session with pnpm lockfile` | `pnpm install --frozen-lockfile`이 로컬에서 통과하는지, `pnpm-lock.yaml`이 커밋됐는지 확인 |
| 페이지 404 | `out/`에 해당 폴더의 `index.html`이 있는지, output directory가 `out`인지 확인 |
| PDF.js 오류 / worker 404 | `public/pdf.worker.min.mjs`, `public/pdfjs/wasm/*`가 저장소에 있는지 확인 |
| CSP 위반 콘솔 오류 | `public/_headers`의 `script-src`, `worker-src`, `connect-src` 확인 후 재배포 |
| 서명·문서가 사라짐 | 데이터는 브라우저 IndexedDB에만 있습니다. 사이트 데이터 삭제·기기 변경 시 사라지므로 백업 기능 사용 |
| 오래된 화면이 보임 | 서비스 워커 캐시 정리(Purge) 및 강력 새로고침 |
