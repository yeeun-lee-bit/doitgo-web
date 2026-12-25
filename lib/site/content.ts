/**
 * 랜딩·가이드·FAQ 문구. 실제 코드와 자동 테스트로 확인한 동작만 적습니다.
 * 기능을 바꾸면 이 파일도 함께 고치세요.
 */
import type { Locale } from '@/lib/i18n'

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

export const FEATURES: Feature[] = [
  {
    slug: 'edit-pdf',
    app: '/editor',
    name: { ko: 'PDF 편집', en: 'Edit PDF' },
    title: { ko: '브라우저에서 PDF 편집: 텍스트 추가·페이지 순서 변경', en: 'Edit a PDF in your browser: add text and reorder pages' },
    description: {
      ko: 'PDF에 텍스트·이미지·서명을 올리고 페이지 순서를 바꾸거나 회전·삭제합니다. 가입과 설치 없이 브라우저에서 처리합니다.',
      en: 'Add text, images and signatures to a PDF, then reorder, rotate or delete pages. No sign-up or install.',
    },
    steps: {
      ko: ['편집기에서 PDF(50MB 이하)를 엽니다.', '텍스트·이미지·서명 도구를 고르고 문서를 눌러 배치합니다.', '왼쪽(모바일은 페이지 메뉴)에서 순서를 바꾸거나 회전·삭제합니다.', '저장하면 원본은 그대로 두고 편집본이 새 문서로 만들어집니다.'],
      en: ['Open a PDF (up to 50MB) in the editor.', 'Pick the text, image or signature tool and click the page to place it.', 'Reorder, rotate or delete pages from the page rail (the pages menu on mobile).', 'Save: the original is kept and an edited copy is created.'],
    },
    limits: {
      ko: ['PDF에 원래 있는 글자는 수정하지 않습니다.', 'OCR은 지원하지 않습니다.', '비밀번호나 편집 제한이 있는 PDF는 수정할 수 없습니다.'],
      en: ['Text already in the PDF cannot be rewritten.', 'OCR is not supported.', 'Password-protected or edit-restricted PDFs cannot be modified.'],
    },
    faq: [
      { q: { ko: '원본 PDF의 오타를 고칠 수 있나요?', en: 'Can I fix a typo in the original text?' }, a: { ko: '원본 글자를 다시 쓰는 기능은 없습니다. 위에 새 텍스트를 올리는 방식입니다.', en: 'No. DOITGO places new text on top of the page; it does not rewrite existing text.' } },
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
    app: '/app/organize',
    name: { ko: 'PDF 병합', en: 'Merge PDF' },
    title: { ko: '여러 PDF 하나로 합치기', en: 'Merge PDF files into one' },
    description: { ko: '여러 PDF를 원하는 순서로 합쳐 하나의 파일로 만듭니다. 브라우저에서 처리합니다.', en: 'Combine several PDFs into one file in the order you choose, in your browser.' },
    steps: {
      ko: ['페이지 정리에서 병합을 고릅니다.', 'PDF를 두 개 이상 추가합니다(전체 100MB 이하).', '순서를 맞춘 뒤 병합합니다.'],
      en: ['Open Organize pages and choose Merge.', 'Add two or more PDFs (100MB total).', 'Set the order and merge.'],
    },
    limits: { ko: ['파일당 50MB, 전체 100MB까지입니다.', '보호된 PDF는 합칠 수 없습니다.'], en: ['50MB per file, 100MB total.', 'Protected PDFs cannot be merged.'] },
    faq: [local],
  },
  {
    slug: 'split-pdf',
    app: '/app/organize',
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
    app: '/app/organize',
    name: { ko: 'PDF 회전', en: 'Rotate PDF' },
    title: { ko: 'PDF 페이지 회전하기', en: 'Rotate PDF pages' },
    description: { ko: '옆으로 누운 PDF 페이지를 시계 방향으로 돌려 새 파일로 저장합니다.', en: 'Turn sideways PDF pages clockwise and save a new file.' },
    steps: { ko: ['페이지 정리에서 회전을 고릅니다.', '페이지별로 또는 전체를 90°씩 돌립니다.', '회전을 적용해 저장합니다.'], en: ['Open Organize pages and choose Rotate.', 'Rotate single pages or all pages in 90° steps.', 'Apply and save.'] },
    limits: { ko: ['90° 단위로만 회전합니다.'], en: ['Rotation is in 90° steps only.'] },
    faq: [local],
  },
  {
    slug: 'images-to-pdf',
    app: '/app/convert',
    name: { ko: '이미지 → PDF', en: 'Images to PDF' },
    title: { ko: '이미지(JPG·PNG)를 PDF로 변환', en: 'Convert JPG and PNG images to PDF' },
    description: { ko: '여러 이미지를 한 PDF로 만듭니다. A4·US Letter·US Legal 용지와 여백을 고를 수 있습니다.', en: 'Turn images into one PDF with A4, US Letter or US Legal paper and adjustable margins.' },
    steps: { ko: ['파일 변환에서 이미지 → PDF를 고릅니다.', '이미지를 추가하고 순서를 맞춥니다.', '용지 방향과 여백을 정해 PDF를 만듭니다. 용지 종류는 설정에서 바꿉니다.'], en: ['Open Convert and choose Images → PDF.', 'Add images and set the order.', 'Pick orientation and margin, then create. Change paper size in Settings.'] },
    limits: { ko: ['이미지 한 장은 50MB 이하입니다.', '이미지 속 글자를 인식하지 않습니다.'], en: ['Each image up to 50MB.', 'Text inside images is not recognized.'] },
    faq: [local],
  },
  {
    slug: 'pdf-to-images',
    app: '/app/convert',
    name: { ko: 'PDF → 이미지', en: 'PDF to images' },
    title: { ko: 'PDF를 PNG 이미지로 변환', en: 'Convert PDF pages to PNG images' },
    description: { ko: 'PDF 페이지를 PNG로 바꿔 ZIP으로 받습니다. 페이지 범위와 해상도를 고를 수 있습니다.', en: 'Export PDF pages as PNG files in a ZIP, with page range and resolution options.' },
    steps: { ko: ['파일 변환에서 PDF → 이미지를 고릅니다.', 'PDF를 열고 범위와 해상도를 정합니다.', 'ZIP 파일을 내려받습니다.'], en: ['Open Convert and choose PDF → Images.', 'Open a PDF and set range and resolution.', 'Download the ZIP.'] },
    limits: { ko: ['결과 형식은 PNG입니다.'], en: ['Output format is PNG.'] },
    faq: [local],
  },
  {
    slug: 'pdf-to-text',
    app: '/app/convert',
    name: { ko: 'PDF → 텍스트', en: 'PDF to text' },
    title: { ko: 'PDF에서 텍스트 추출', en: 'Extract text from a PDF' },
    description: { ko: 'PDF에 들어 있는 글자를 TXT로 뽑습니다. 스캔 이미지의 글자는 추출하지 않습니다.', en: 'Export the text contained in a PDF as TXT. Text in scanned images is not extracted.' },
    steps: { ko: ['파일 변환에서 PDF → 텍스트를 고릅니다.', 'PDF를 열고 텍스트 추출을 누릅니다. 문서 전체를 추출합니다.', 'TXT를 내려받습니다.'], en: ['Open Convert and choose PDF → Text.', 'Open a PDF and choose Extract text. The whole document is extracted.', 'Download the TXT file.'] },
    limits: { ko: ['OCR은 지원하지 않습니다.', '표와 단 배치는 보존되지 않을 수 있습니다.'], en: ['No OCR.', 'Tables and columns may not keep their layout.'] },
    faq: [local],
  },
]

export const GENERAL_FAQ: { q: Text; a: Text }[] = [
  { q: { ko: 'DOITGO는 무엇인가요?', en: 'What is DOITGO?' }, a: { ko: 'PDF 편집, 서명 이미지 배치, 병합·분할·회전, 이미지·텍스트 변환을 브라우저 안에서 처리하는 문서 도구입니다.', en: 'A document tool that edits PDFs, places signature images, merges, splits, rotates and converts, all in your browser.' } },
  { q: { ko: '무료인가요? 가입이 필요한가요?', en: 'Is it free? Do I need an account?' }, a: { ko: '현재는 무료이며 계정 없이 사용합니다.', en: 'It is currently free and works without an account.' } },
  local,
  { q: { ko: '작업한 문서는 어디에 저장되나요?', en: 'Where are my documents stored?' }, a: { ko: '사용 중인 브라우저의 로컬 저장소(IndexedDB)에 저장됩니다. 사이트 데이터를 지우면 함께 삭제되므로 필요한 파일은 내려받으세요.', en: "In your browser's local storage (IndexedDB). Clearing site data deletes them, so download what you need." } },
  { q: { ko: 'PDF 압축이나 OCR을 지원하나요?', en: 'Does it compress PDFs or do OCR?' }, a: { ko: '아니요. 압축, OCR, 원본 글자 수정, 개인정보 자동 마스킹은 아직 지원하지 않습니다.', en: 'No. Compression, OCR, editing original text and automatic redaction are not supported yet.' } },
  { q: { ko: '어떤 언어를 지원하나요?', en: 'Which languages are supported?' }, a: { ko: '화면은 한국어와 영어를 지원하며 설정에서 바꿀 수 있습니다. PDF에 넣는 글자는 한글과 라틴 문자를 기준으로 확인했습니다.', en: 'The interface is available in Korean and English (change it in Settings). Text added to PDFs has been checked with Hangul and Latin characters.' } },
]

export const UI = {
  home: { ko: '홈', en: 'Home' },
  features: { ko: '기능', en: 'Features' },
  guide: { ko: '사용 가이드', en: 'Guides' },
  faq: { ko: '자주 묻는 질문', en: 'FAQ' },
  beta: { ko: '베타 테스터 모집', en: 'Beta testers' },
  open: { ko: 'PDF 도구 열기', en: 'Open the PDF tool' },
  how: { ko: '사용 방법', en: 'How to use it' },
  limits: { ko: '지원하지 않는 것', en: 'Limitations' },
  related: { ko: '다른 기능', en: 'More tools' },
  privacy: { ko: '개인정보처리방침', en: 'Privacy' },
  terms: { ko: '이용약관', en: 'Terms' },
} satisfies Record<string, Text>
