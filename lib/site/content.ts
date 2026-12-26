/**
 * 랜딩·가이드·FAQ 문구. 실제 코드와 자동 테스트로 확인한 동작만 적습니다.
 * 기능을 바꾸면 이 파일도 함께 고치세요.
 */
import type { Locale } from '@/lib/i18n'
import { MORE_FEATURES } from '@/lib/site/features-more'

export type Text = Record<Locale, string>
export type Feature = {
  slug: string
  app: string
  name: Text
  title: Text
  description: Text
  steps: Record<Locale, string[]>
  limits: Record<Locale, string[]>
  faq: { q: Text; a: Text }[]
}

const local: { q: Text; a: Text } = {
  q: { ko: '파일이 서버로 업로드되나요?', en: 'Are my files uploaded to a server?' },
  a: {
    ko: '아니요. 문서 처리는 브라우저 안에서 실행되며 DOITGO 서버로 파일을 보내지 않습니다.',
    en: 'No. Documents are processed in your browser and are not sent to a DOITGO server.',
  },
}

const BASE_FEATURES: Feature[] = [
  {
    slug: 'edit-pdf',
    app: '/editor',
    name: { ko: 'PDF 편집', en: 'Edit PDF' },
    title: { ko: '브라우저에서 PDF 편집: 본문 수정·서명·양식 입력', en: 'Edit a PDF in your browser: change text, sign and fill forms' },
    description: {
      ko: 'PDF의 원래 글자를 고치고 텍스트·이미지·서명을 넣고 양식을 채웁니다. 페이지 순서 변경, 회전, 삭제도 함께 합니다. 가입과 설치 없이 브라우저에서 처리합니다.',
      en: 'Change existing text, add text, images and signatures, fill forms, and reorder, rotate or delete pages. No sign-up or install.',
    },
    steps: {
      ko: ['편집기에서 PDF(50MB 이하)를 엽니다.', '본문 수정 도구로 글자를 누르거나, 텍스트·이미지·서명 도구를 골라 배치합니다.', '왼쪽(모바일은 페이지 메뉴)에서 순서를 바꾸거나 회전·삭제합니다.', '저장하면 원본은 그대로 두고 편집본이 새 문서로 만들어집니다.'],
      en: ['Open a PDF (up to 50MB) in the editor.', 'Click existing text with the edit tool, or place text, images and signatures.', 'Reorder, rotate or delete pages from the page rail (the pages menu on mobile).', 'Save: the original is kept and an edited copy is created.'],
    },
    limits: {
      ko: ['본문 수정은 줄 단위이며 문단 전체가 다시 흐르지는 않습니다.', '원본과 같은 글꼴이 없으면 비슷한 글꼴로 바뀝니다.', '비밀번호가 걸린 PDF는 올바른 비밀번호가 있어야 엽니다.'],
      en: ['Text is edited line by line; paragraphs do not reflow.', 'If the original font is unavailable, a similar one is used.', 'Protected PDFs open only with the correct password.'],
    },
    faq: [
      { q: { ko: '원본 PDF의 오타를 고칠 수 있나요?', en: 'Can I fix a typo in the original text?' }, a: { ko: '네. 고칠 줄을 누르면 원래 글자를 지우고 새 글자를 넣습니다. 스캔 문서는 글자가 이미지이므로 먼저 문자 인식(OCR)을 실행하세요.', en: 'Yes. Click the line and DOITGO removes the original text and writes the new text. Scanned pages are images, so run OCR first.' } },
      local,
    ],
  },
  {
    slug: 'sign-pdf',
    app: '/app/signature',
    name: { ko: 'PDF 서명', en: 'Sign PDF' },
    title: { ko: 'PDF에 서명 이미지 넣기', en: 'Add your signature to a PDF' },
    description: {
      ko: '서명을 직접 그리거나 이미지로 올려 저장하고 PDF에 배치합니다. 인증서 기반 전자서명은 아닙니다.',
      en: 'Draw or upload a signature image and place it on a PDF. This is not a certificate-based digital signature.',
    },
    steps: {
      ko: ['서명 화면에서 직접 그리거나 이미지를 올립니다.', '서명을 저장합니다. PNG로 내려받을 수도 있습니다.', "'PDF에 서명'을 눌러 문서를 고릅니다.", '원하는 위치에 놓고 크기를 조절한 뒤 저장합니다.'],
      en: ['Draw a signature or upload an image.', 'Save it; you can also download it as a PNG.', "Choose 'Sign a PDF' and pick a document.", 'Place and resize it, then save.'],
    },
    limits: {
      ko: ['신원 확인, 위·변조 검증, 서명 요청 보내기는 지원하지 않습니다.', '인증 전자서명을 요구하는 계약·기관 제출에는 별도 서비스를 사용하세요.'],
      en: ['No identity verification, tamper detection or signature requests.', 'Use a dedicated e-signature service when certificate-based signing is required.'],
    },
    faq: [
      { q: { ko: '이 서명은 법적 효력이 있나요?', en: 'Is this signature legally binding?' }, a: { ko: 'DOITGO는 법적 효력을 보장하지 않습니다. 국가와 문서 종류에 따라 요건이 다르므로 상대방과 관련 법령을 확인하세요.', en: 'DOITGO makes no claim of legal effect. Requirements differ by country and document type, so check with the recipient and applicable law.' } },
      local,
    ],
  },
  {
    slug: 'merge-pdf',
    app: '/app/organize?mode=merge',
    name: { ko: 'PDF 병합', en: 'Merge PDF' },
    title: { ko: '여러 PDF 하나로 합치기', en: 'Merge PDF files into one' },
    description: { ko: '여러 PDF를 원하는 순서로 합쳐 하나의 파일로 만듭니다. 브라우저에서 처리합니다.', en: 'Combine several PDFs into one file in the order you choose, in your browser.' },
    steps: {
      ko: ['페이지 정리에서 병합을 고릅니다.', 'PDF를 두 개 이상 추가합니다(전체 100MB 이하).', '순서를 맞춘 뒤 병합합니다.'],
      en: ['Open Organize pages and choose Merge.', 'Add two or more PDFs (100MB total).', 'Set the order and merge.'],
    },
    limits: { ko: ['파일당 50MB, 전체 100MB까지입니다.', '비밀번호가 걸린 PDF는 올바른 비밀번호가 필요합니다.'], en: ['50MB per file, 100MB total.', 'Protected PDFs need the correct password.'] },
    faq: [local],
  },
  {
    slug: 'split-pdf',
    app: '/app/organize?mode=split',
    name: { ko: 'PDF 분할·추출', en: 'Split PDF' },
    title: { ko: 'PDF 나누기와 페이지 추출', en: 'Split a PDF and extract pages' },
    description: { ko: 'PDF를 페이지별 또는 범위별로 나누거나 필요한 페이지만 뽑아 새 파일을 만듭니다.', en: 'Split a PDF page by page or by ranges, or extract only the pages you need.' },
    steps: {
      ko: ['페이지 정리에서 분할 또는 추출을 고릅니다.', 'PDF를 열고 범위(예: 1-3, 5)를 입력하거나 썸네일을 고릅니다.', '분할 결과는 ZIP으로, 추출 결과는 PDF로 받습니다.'],
      en: ['Open Organize pages and choose Split or Extract.', 'Open a PDF and enter ranges (e.g. 1-3, 5) or pick thumbnails.', 'Split results come as a ZIP, extracted pages as a PDF.'],
    },
    limits: { ko: ['50MB 이하의 PDF를 지원합니다.'], en: ['Supports PDFs up to 50MB.'] },
    faq: [local],
  },
  {
    slug: 'rotate-pdf',
    app: '/app/organize?mode=rotate',
    name: { ko: 'PDF 회전', en: 'Rotate PDF' },
    title: { ko: 'PDF 페이지 회전하기', en: 'Rotate PDF pages' },
    description: { ko: '옆으로 누운 PDF 페이지를 시계 방향으로 돌려 새 파일로 저장합니다.', en: 'Turn sideways PDF pages clockwise and save a new file.' },
    steps: { ko: ['페이지 정리에서 회전을 고릅니다.', '페이지별로 또는 전체를 90°씩 돌립니다.', '회전을 적용해 저장합니다.'], en: ['Open Organize pages and choose Rotate.', 'Rotate single pages or all pages in 90° steps.', 'Apply and save.'] },
    limits: { ko: ['90° 단위로만 회전합니다.'], en: ['Rotation is in 90° steps only.'] },
    faq: [local],
  },
  {
    slug: 'images-to-pdf',
    app: '/app/convert?mode=images-to-pdf',
    name: { ko: '이미지 → PDF', en: 'Images to PDF' },
    title: { ko: '이미지(JPG·PNG)를 PDF로 변환', en: 'Convert JPG and PNG images to PDF' },
    description: { ko: '여러 이미지를 한 PDF로 만듭니다. A4·US Letter·US Legal 용지와 여백을 고를 수 있습니다.', en: 'Turn images into one PDF with A4, US Letter or US Legal paper and adjustable margins.' },
    steps: { ko: ['파일 변환에서 이미지 → PDF를 고릅니다.', '이미지를 추가하고 순서를 맞춥니다.', '용지 방향과 여백을 정해 PDF를 만듭니다. 용지 종류는 설정에서 바꿉니다.'], en: ['Open Convert and choose Images → PDF.', 'Add images and set the order.', 'Pick orientation and margin, then create. Change paper size in Settings.'] },
    limits: { ko: ['이미지 한 장은 50MB 이하입니다.', '이미지 속 글자는 PDF로 만든 뒤 편집기에서 문자 인식을 실행해야 검색됩니다.'], en: ['Each image up to 50MB.', 'Run OCR in the editor afterwards to make text in images searchable.'] },
    faq: [local],
  },
  {
    slug: 'pdf-to-images',
    app: '/app/convert?mode=pdf-to-images',
    name: { ko: 'PDF → 이미지', en: 'PDF to images' },
    title: { ko: 'PDF를 PNG 이미지로 변환', en: 'Convert PDF pages to PNG images' },
    description: { ko: 'PDF 페이지를 PNG로 바꿔 ZIP으로 받습니다. 페이지 범위와 해상도를 고를 수 있습니다.', en: 'Export PDF pages as PNG files in a ZIP, with page range and resolution options.' },
    steps: { ko: ['파일 변환에서 PDF → 이미지를 고릅니다.', 'PDF를 열고 범위와 해상도를 정합니다.', 'ZIP 파일을 내려받습니다.'], en: ['Open Convert and choose PDF → Images.', 'Open a PDF and set range and resolution.', 'Download the ZIP.'] },
    limits: { ko: ['결과 형식은 PNG입니다.'], en: ['Output format is PNG.'] },
    faq: [local],
  },
  {
    slug: 'pdf-to-text',
    app: '/app/convert?to=txt',
    name: { ko: 'PDF → 텍스트', en: 'PDF to text' },
    title: { ko: 'PDF에서 텍스트 추출', en: 'Extract text from a PDF' },
    description: { ko: 'PDF에 들어 있는 글자를 TXT로 뽑습니다. 스캔 문서는 문자 인식을 먼저 실행해야 합니다.', en: 'Export the text contained in a PDF as TXT. Scanned pages need OCR first.' },
    steps: { ko: ['파일 변환에 PDF를 추가합니다.', '바꿀 형식으로 TXT를 고릅니다.', '변환한 뒤 내려받습니다.'], en: ['Add a PDF in Convert.', 'Choose TXT as the target format.', 'Convert and download.'] },
    limits: { ko: ['스캔 문서는 편집기에서 문자 인식을 먼저 실행하세요.', '표와 단 배치는 보존되지 않을 수 있습니다.'], en: ['Run OCR in the editor first for scanned pages.', 'Tables and columns may not keep their layout.'] },
    faq: [local],
  },
  {
    slug: 'hwp-to-pdf',
    app: '/app/convert?to=pdf',
    name: { ko: 'HWP → PDF', en: 'HWP to PDF' },
    title: { ko: 'HWP·HWPX를 PDF로 변환', en: 'Convert HWP and HWPX to PDF' },
    description: { ko: '한글 문서를 설치 없이 열어 쪽 배치와 표를 유지한 PDF로 바꿉니다. HWP와 HWPX 사이의 변환도 됩니다.', en: 'Open Korean HWP/HWPX documents without installing anything and convert them to PDF, keeping page layout and tables. HWP ↔ HWPX also works.' },
    steps: { ko: ['파일 변환에 HWP나 HWPX를 추가합니다.', 'PDF를 고릅니다.', '변환 결과의 안내를 읽고 내려받아 확인합니다.'], en: ['Add an HWP or HWPX file in Convert.', 'Choose PDF.', 'Read the notes on the result, download it and check it.'] },
    limits: { ko: ['한컴 글꼴이 없으면 비슷한 글꼴로 바뀝니다.', '배포용·DRM 문서는 열 수 없습니다.', '한컴의 공식 제품이 아닙니다.'], en: ['Hancom fonts are replaced with similar ones when unavailable.', 'Distribution-locked or DRM files cannot be opened.', 'Not an official Hancom product.'] },
    faq: [
      { q: { ko: '한글 문서 내용도 고칠 수 있나요?', en: 'Can I edit the document too?' }, a: { ko: '네. 한글 문서 화면에서 문단과 표 칸의 글자를 고칠 수 있습니다. 글꼴이나 표 모양은 바꿀 수 없습니다.', en: 'Yes. The Hangul documents screen edits text in paragraphs and table cells. Fonts and table styling cannot be changed.' } },
      local,
    ],
  },
]

/** 기능 소개 페이지 전체 */
export const FEATURES: Feature[] = [...BASE_FEATURES, ...MORE_FEATURES]

export const GENERAL_FAQ: { q: Text; a: Text }[] = [
  { q: { ko: '두잇고(DOITGO)는 무엇인가요?', en: 'What is DOITGO?' }, a: { ko: '두잇고(DOITGO)는 PDF, 한글(HWP·HWPX), Excel 문서를 설치와 가입 없이 브라우저에서 고치고 바꾸는 무료 문서 도구입니다. PDF 편집과 서명, 병합·분할, 개인정보 가리기, 문자 인식, 형식 변환, 제출 전 점검을 할 수 있습니다. LY STUDIO가 만듭니다.', en: 'DOITGO is a free document tool for editing and converting PDF, Korean HWP/HWPX and Excel files in your browser, with no install or account. It covers PDF editing and signing, merging and splitting, redaction, OCR, format conversion and a pre-submit check. It is made by LY STUDIO.' } },
  { q: { ko: '정말 무료인가요? 가입이 필요한가요?', en: 'Is it really free? Do I need an account?' }, a: { ko: '현재 모든 기능이 무료이며 계정 없이 씁니다. 워터마크를 넣거나 하루 사용 횟수를 제한하지 않습니다. 파일 크기는 파일당 50MB까지입니다.', en: 'Every feature is currently free and works without an account. No watermark is added and there is no daily limit. Files can be up to 50MB each.' } },
  local,
  { q: { ko: '파일이 전송되지 않는다는 것을 어떻게 확인하나요?', en: 'How can I verify that files are not sent?' }, a: { ko: '브라우저 개발자 도구의 네트워크 탭을 열고 문서를 편집해 보세요. 글꼴과 처리 엔진을 내려받는 요청만 보이고 문서를 보내는 요청은 없습니다. 소스 코드도 GitHub에 공개되어 있습니다.', en: 'Open the Network tab in your browser’s developer tools while you edit. You will see fonts and engines being downloaded, but no request that sends your document. The source code is also public on GitHub.' } },
  { q: { ko: '작업한 문서는 어디에 저장되나요?', en: 'Where are my documents stored?' }, a: { ko: '사용 중인 브라우저의 로컬 저장소(IndexedDB)에 저장됩니다. 다른 기기에서는 보이지 않고, 사이트 데이터를 지우면 함께 삭제되므로 필요한 파일은 내려받으세요.', en: "In your browser's local storage (IndexedDB). They are not visible on other devices, and clearing site data deletes them, so download what you need." } },
  { q: { ko: '한글(HWP) 파일을 한글 프로그램 없이 고칠 수 있나요?', en: 'Can I edit HWP files without Hancom Office?' }, a: { ko: '네. HWP와 HWPX의 문단과 표 칸을 고치고 HWP, HWPX, PDF로 저장합니다. 글꼴과 테두리 변경, 머리말과 각주 수정은 아직 안 됩니다.', en: 'Yes. Edit paragraphs and table cells in HWP and HWPX and save as HWP, HWPX or PDF. Changing fonts and borders, or editing headers and footnotes, is not available yet.' } },
  { q: { ko: 'Excel 파일도 편집할 수 있나요?', en: 'Can I edit Excel files?' }, a: { ko: '네. XLSX의 셀, 수식, 서식, 시트를 고칩니다. 차트와 피벗은 파일 안에 그대로 남지만 화면에는 보이지 않습니다. XLS와 매크로 파일은 열 수 없습니다.', en: 'Yes. Edit cells, formulas, formatting and sheets in XLSX. Charts and pivots stay in the file but are not shown. XLS and macro files cannot be opened.' } },
  { q: { ko: 'PDF 압축이나 OCR을 지원하나요?', en: 'Does it compress PDFs or do OCR?' }, a: { ko: '네. 압축은 이미지를 다시 저장하는 방식이라 화질이 조금 낮아질 수 있고, OCR은 한국어와 영어를 지원합니다. 인식 결과는 틀릴 수 있으니 확인해 주세요.', en: 'Yes. Compression re-encodes images, so quality can drop slightly. OCR supports Korean and English; results can contain mistakes, so please check them.' } },
  { q: { ko: '전자서명으로 법적 효력이 있나요?', en: 'Is the signature legally binding?' }, a: { ko: '두잇고의 서명은 이미지이며 신원 확인이나 위·변조 방지 기능이 없습니다. 인증서 전자서명이 필요한 문서에는 전용 서비스를 쓰세요.', en: 'A DOITGO signature is an image, with no identity verification or tamper detection. Use a dedicated service when a certificate-based signature is required.' } },
  { q: { ko: '어떤 기기와 브라우저에서 되나요?', en: 'Which devices and browsers work?' }, a: { ko: '최신 Chrome, Edge, Safari, Firefox에서 씁니다. 휴대전화에서도 되지만 표가 많은 문서는 넓은 화면이 편합니다.', en: 'Recent versions of Chrome, Edge, Safari and Firefox. It works on phones too, though documents with many tables are easier on a wide screen.' } },
  { q: { ko: '두잇고로 할 수 없는 것은 무엇인가요?', en: 'What can DOITGO not do?' }, a: { ko: '인증서 전자서명, 여러 사람의 동시 편집, 클라우드 동기화, DRM·배포용 문서 열기, Word와 PowerPoint의 원본 서식 편집은 지원하지 않습니다.', en: 'Certificate-based signatures, real-time collaboration, cloud sync, opening DRM or distribution-locked files, and editing Word or PowerPoint in their original layout are not supported.' } },
  { q: { ko: '어떤 언어를 지원하나요?', en: 'Which languages are supported?' }, a: { ko: '화면은 한국어와 영어를 지원하며 설정에서 바꿀 수 있습니다. PDF에 넣는 글자는 한글, 라틴 문자, 한자, 일본어를 확인했습니다.', en: 'The interface is available in Korean and English (change it in Settings). Text added to PDFs has been checked with Hangul, Latin, Chinese characters and Japanese.' } },
]

export const UI = {
  home: { ko: '홈', en: 'Home' },
  features: { ko: '기능', en: 'Features' },
  guide: { ko: '사용 가이드', en: 'Guides' },
  faq: { ko: '자주 묻는 질문', en: 'FAQ' },
  beta: { ko: '베타 테스터 모집', en: 'Beta testers' },
  open: { ko: '지금 열기', en: 'Open the tool' },
  how: { ko: '사용 방법', en: 'How to use it' },
  limits: { ko: '지원하지 않는 것', en: 'Limitations' },
  related: { ko: '다른 기능', en: 'More tools' },
  privacy: { ko: '개인정보처리방침', en: 'Privacy' },
  terms: { ko: '이용약관', en: 'Terms' },
} satisfies Record<string, Text>
