# DOITGO — 웹 서비스 홍보 및 운영 가이드

## 서비스 등록용 소개
- 이름: DOITGO (두잇고)
- 주소: https://doitgo.pages.dev/
- 카테고리: PDF tools / Document productivity
- 한 줄 소개: 설치나 회원가입 없이 브라우저에서 PDF 서명, 병합, 분할 및 문서 작업을 할 수 있는 웹 도구.
- English tagline: Everyday PDF and document tools, right in your browser.
- English description: DOITGO is a browser-first document workspace for signing PDFs, organizing pages and preparing everyday documents without installing desktop software. Check individual tools for supported formats and limitations.

## 등록 대상
- AlternativeTo: https://alternativeto.net/
- Disquiet: https://disquiet.io/
- Product Hunt: https://www.producthunt.com/
- 등록 전 최신 정책과 비용 확인. 실제 등록 및 승인 여부는 별도로 기록.

## 출시 전 검증
Node 22 및 저장소 지정 pnpm 사용.
```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test:engine
pnpm test:sheet
pnpm test:forms
pnpm test:migrate
pnpm build
pnpm test:ui
```
각 테스트의 실행 전제는 테스트 코드에서 확인. 결과를 기록하고 실패 기능은 홍보에서 제외. 실제 샘플 파일로 다운로드 결과를 다시 열어 확인.

## 개인정보 보호형 분석
Cloudflare Pages의 Web Analytics 활성화 여부 확인. 방문 경로와 랜딩 페이지를 우선 측정. 편집 화면에 세션 녹화나 문서 내용, 파일명, 입력 텍스트, 서명 수집 금지. 기능별 완료율은 별도 개인정보 검토 후 익명 집계로만 구현.

## 사용자 피드백
NEXT_PUBLIC_FEEDBACK_URL 및 NEXT_PUBLIC_CONTACT_EMAIL 설정 확인. 민감 문서 첨부 금지 안내. 기능명, 재현 단계, 브라우저, 기대 결과만 요청.

## 공개 GPT 초안
이름: DOITGO Document Assistant
역할: 문서 제출 준비 및 PDF 작업 방법 안내. 실제 편집은 https://doitgo.pages.dev/ 에서 사용자가 수행하도록 안내. 지원되지 않는 기능을 약속하지 않으며 민감 문서 업로드를 요구하지 않음. 공개 GPT 생성 및 게시 자체는 별도 계정 작업.

## 운영 지표
주간 방문자, 유입 출처, 피드백 건수, 재현된 오류 및 해결 건수. 실제 수치가 확보되기 전에는 성과로 홍보하지 않음.

## 상태
이 문서는 홍보 준비 자료이며 외부 등록, 운영 배포, 분석 활성화, 테스트 통과를 의미하지 않는다.
