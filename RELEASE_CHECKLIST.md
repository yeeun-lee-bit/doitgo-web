# 웹 출시 체크리스트

기준일 2026-12-25. 이 저장소는 데스크톱 중심 웹서비스(`yeeun-lee-bit/paperly-web`)만 다룹니다. 모바일 앱 저장소 `yeeun-lee-bit/applyform-ai`는 수정하지 않습니다.

## 0. 결정할 것
- [x] 운영자명: 이예은
- [ ] 문의처·개인정보 보호책임자·시행일 확정 후 법률 검토 (방침·약관은 초안 상태)
- [ ] 문의 메일(`NEXT_PUBLIC_CONTACT_EMAIL`) 또는 설문 주소(`NEXT_PUBLIC_FEEDBACK_URL`) 설정
- [ ] 영어 화면 원어민 검수

## 1. 저장소와 배포

### Node.js 22 환경 통일 (2026-12-25 완료)
- [x] `.nvmrc` = `22`, `package.json` `engines.node` = `22.x`, `@types/node` = `^22`, `packageManager` = `pnpm@12.3.4`
- [x] Node 22.24.0 · pnpm 12.3.4에서 `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm check:i18n`, `pnpm build` 통과
- [x] Cloudflare Pages: `.nvmrc`로 Node 22 자동 적용, pnpm은 `packageManager`를 Corepack으로 읽음
- [x] Vercel 호환성: `engines.node: 22.x`, pnpm 12, 정적 내보내기(`out/`) 지원 확인. 보안 헤더·리다이렉트는 Cloudflare 전용
- [x] `vercel.json`은 필요성 검증 전까지 유지(운영 배포에는 사용하지 않음)

- [ ] `yeeun-lee-bit/paperly-web` 저장소가 private인지 확인
- [ ] `main` 브랜치에 완성 코드 푸시
- [ ] Cloudflare Pages 프로젝트 이름 `doitgo` 생성 → `https://doitgo.pages.dev`
- [ ] Cloudflare Pages 빌드 설정: 빌드 명령 `pnpm build`, 출력 디렉터리 `out`, Root 비움 (Node 22는 `.nvmrc`로 자동 적용, 필요 시 `NODE_VERSION=22`)
- [ ] `NEXT_PUBLIC_SITE_URL=https://doitgo.pages.dev` (또는 실제 도메인) 설정
- [ ] Vercel 프로젝트와 연결하지 않음 (운영 배포는 Cloudflare Pages만 사용)
- [ ] 커스텀 도메인을 연결했다면 `NEXT_PUBLIC_SITE_URL`도 같은 주소로 설정 후 재배포

## 2. 배포 후 기능 확인
- [ ] 랜딩 `/`, `/en/` 표시
- [ ] 랜딩 PDF 끌어다 놓기 → 편집기 열림
- [ ] `/editor`: PDF 열기, 페이지 순서 변경·회전·삭제, 텍스트·서명·이미지 배치, 속성 패널
- [ ] 편집기 확대·축소, 너비 맞춤, 페이지 맞춤, 이전/다음 페이지
- [ ] 편집본 저장 → 내 문서에 표시, 내려받기 → 파일 생성
- [ ] `/app/signature`: 서명 그리기·저장, PDF에 배치
- [ ] `/app/organize`: 병합·분할·추출·회전
- [ ] `/app/convert`: 이미지→PDF, PDF→이미지(ZIP), PDF→텍스트
- [ ] `/app/format`, `/app/apply`, `/app/validate`, `/app/hwp` 동작
- [ ] `/app/documents`: 검색·필터·이름 바꾸기·삭제·내려받기
- [ ] `/app/settings`: 언어·용지·자동 다운로드·작업 기록, 백업/복원, 데이터 삭제
- [ ] 상단 언어 버튼으로 한국어↔영어 전환
- [ ] 320·390·768·1024·1440·1920px에서 가로 넘침 없음, 모바일에서 사이드바·속성 패널이 시트로 접힘
- [ ] 키보드만으로 랜딩 메뉴·업로드·편집기 도구·모달 조작 가능

## 3. SEO·보안
- [ ] `https://doitgo.pages.dev/sitemap.xml` 주소와 도메인 일치
- [ ] `robots.txt`에 `OAI-SearchBot` 허용과 `Sitemap:` 표시
- [ ] 각 페이지 canonical·hreflang·OG 태그 확인
- [ ] 응답 헤더에 CSP·X-Content-Type-Options·Referrer-Policy·HSTS·X-Frame-Options·Permissions-Policy 포함 (`public/_headers`)
- [ ] `/pdf-tools.html` 등 이전 주소가 새 화면으로 301 이동
- [ ] Search Console·Bing에 sitemap 제출 (`docs/seo-setup.md`)

## 4. 개인정보·법적 문서
- [ ] 개인정보처리방침의 호스팅 사업자(Cloudflare) 문구 확인
- [ ] 방침·약관의 시행일과 문의처 확정
- [ ] Cloudflare 로그 보관 기간 확인 후 방침에 반영
- [ ] 공용 기기 주의 문구와 백업 비암호화 안내 유지

## 5. 아직 확인하지 않은 것
- 실제 Cloudflare Pages 운영 배포 화면과 커스텀 도메인
- 실제 Cloudflare Pages·Vercel 클라우드 빌드: 로컬 Node 22.24.0 빌드와 공식 문서 기준 호환성만 확인. Vercel CLI 빌드와 대시보드 환경 변수는 연결된 프로젝트가 없어 실행하지 않음
- iPhone Safari·Android Chrome 실기기 (코드 검토만 함)
- 스크린리더, 큰 파일 성능, 실제 HWP/HWPX 표본
- OCR·PDF 압축·마스킹·원본 텍스트 수정·인증 전자서명 (지원 범위 밖)
