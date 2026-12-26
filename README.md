<div align="center">

<img src="https://doitgo.pages.dev/favicon.ico" alt="DOITGO · Mr. Doitgo mascot" width="96" />

# DOITGO

### LESS PAPERWORK, MORE LIFE.

**A browser-first workspace for everyday documents.**

PDF 편집부터 문서 작성, 서명, 제출까지 — 하나의 작업 공간에서.

[**Explore DOITGO ↗**](https://doitgo.pages.dev/)

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-20232a?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Cloudflare](https://img.shields.io/badge/Cloudflare-Pages-F38020?logo=cloudflare&logoColor=white)

</div>

---

## Overview

DOITGO는 일상적인 문서 작업을 하나의 브라우저 기반 워크스페이스로 통합하는 프로젝트입니다. 별도의 프로그램 설치나 회원가입 없이 PDF를 편집하고 문서를 작성할 수 있도록 설계했습니다.

**Mr. Doitgo (미스터 두잇고)** — Your friendly document assistant. 복잡한 문서 작업을 조금 더 친근하게 만들어 주는 DOITGO의 공식 콧수염 종이 캐릭터입니다.

## Features

| Workspace | Capabilities |
| :--- | :--- |
| PDF Editor | 본문 글자 수정, 텍스트, 이미지, 서명, 양식, 영구 가림 |
| PDF Organizer | 병합, 분할, 추출, 회전, 페이지 순서 변경 |
| Hangul Editor | HWP·HWPX 문단·표 칸 수정, 체크 표시, 서명·도장 |
| Sheet Editor | XLSX 원본 서식을 유지하는 셀·수식·시트 편집 |
| File Converter | PDF · HWP · HWPX · Word · Excel · 이미지 변환 |
| Document Builder | 문서 서식 및 입사지원서 작성 |
| Document Validator | 제출 전 검증, HWP/HWPX 구조 검사 |
| Local Workspace | 브라우저 저장, 한국어·영어 지원 |

## Engineering

세 가지 설계 원칙을 중심으로 개발하고 있습니다.

- **Browser-first:** PDF 처리 로직을 클라이언트에서 실행하여 문서 처리 서버에 파일을 업로드할 필요가 없는 구조.
- **Local-first:** IndexedDB 기반 문서 저장과 작업 상태 관리.
- **Static delivery:** Next.js 정적 내보내기와 Cloudflare Pages를 활용한 서버 런타임 없는 배포.

```mermaid
flowchart LR
    A[Local document] --> B[React workspace]
    B --> C[PDF.js rendering]
    B --> D[pdf-lib processing]
    B <--> E[(IndexedDB)]
    D --> F[Export document]
```

| Layer | Technology |
| :--- | :--- |
| Application | Next.js 16 · React 19 · TypeScript |
| Interface | Tailwind CSS 4 |
| Document engine | PDF.js · pdf-lib · Fontkit · qpdf · rhwp · Tesseract |
| State & persistence | Zustand · SWR · IndexedDB |
| Infrastructure | Cloudflare Pages · Node.js 22 · pnpm |

한국어·영어 랜딩 페이지, 정적 sitemap, 구조화 데이터 및 PWA 기반도 구성되어 있습니다.

## Getting Started

Node.js 22 및 pnpm 12.3.4 기준입니다.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open http://localhost:3000.

```bash
pnpm check
pnpm build
pnpm preview
```

## Roadmap

- [x] PDF editing and page organization
- [x] Document templates and signature tools
- [x] Bilingual interface and public web deployment
- [ ] Rendering performance and PDF size optimization
- [ ] Advanced text, table and image editing
- [ ] OCR and PDF compression
- [ ] Extended HWP/HWPX and Office format compatibility
- [ ] Mobile application release

현재 PDF 원본 텍스트 직접 수정, OCR, 완전한 HWP/Office 변환 및 클라우드 동기화는 지원하지 않습니다. 브라우저에 저장된 중요 문서는 별도로 다운로드하고 백업해 주세요.

## Documentation

[Development Guide](docs/DEVELOPMENT.md) · [Deployment](docs/DEPLOY_CLOUDFLARE.md) · [SEO](docs/seo-setup.md) · [Test Results](TEST_RESULTS.md) · [Release Checklist](RELEASE_CHECKLIST.md)

## Feedback & License

GitHub Issues를 통해 오류 및 개선 의견을 남겨 주세요. 개인정보나 실제 민감 문서는 첨부하지 말아 주세요.

저장소 공개 자체가 소스코드의 재배포 또는 상업적 이용을 허용하는 것은 아닙니다. 적용되는 라이선스 및 제3자 고지를 확인해 주세요.

---

<div align="center">

**Designed & developed by Yeeun Lee · LY STUDIO**

DOITGO — Less paperwork, more life.

</div>
