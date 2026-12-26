/** 상황별 사용 가이드와 대상별 안내. 실제 화면에서 할 수 있는 순서만 적습니다. */
import type { Text } from '@/lib/site/content'

const both = (ko: string, en: string): Text => ({ ko, en })

export type Guide = {
  slug: string
  title: Text
  description: Text
  /** 맨 위에 보여 주는 짧은 답 */
  answer: Text
  steps: { name: Text; text: Text; href?: string }[]
  notes: { title: Text; text: Text }[]
  faq: { q: Text; a: Text }[]
  features: string[]
  shot?: 'pdf' | 'hwp' | 'sheet'
}

export const CONTENT_DATE = '2026-12-26'

export const GUIDES: Guide[] = [
  {
    slug: 'public-job-application', shot: 'hwp',
    title: both('공공기관 지원서 HWP 작성부터 PDF 제출까지', 'Fill in a Korean public-sector application form (HWP) and submit it as PDF'),
    description: both('공공기관 채용 응시원서와 자기소개서 HWP 양식을 한글 프로그램 없이 채우고, 서명을 넣고, PDF로 바꿔 점검하는 순서입니다.', 'How to complete an HWP application form without Hancom Office, add a signature, convert it to PDF and check it.'),
    answer: both('두잇고의 한글 문서 화면에서 응시원서 HWP를 열고 표의 칸을 눌러 입력합니다. 서명 이미지를 놓은 뒤 HWP로 저장하거나 PDF로 내보내고, 제출 전 점검으로 빠진 칸과 개인정보를 확인합니다. 공고에서 정한 제출 형식을 먼저 확인하세요.', 'Open the HWP form in DOITGO’s Hangul documents screen and click the table cells to fill them in. Place a signature image, save as HWP or export a PDF, then run the pre-submit check. Check the notice for the required file format first.'),
    steps: [
      { name: both('공고에서 제출 형식 확인', 'Check the required format'), text: both('HWP 원본으로 낼지 PDF로 낼지, 파일 이름 규칙과 용량 제한이 있는지 공고문에서 확인합니다.', 'See whether the notice asks for HWP or PDF, and whether it sets file names or size limits.') },
      { name: both('양식 열기', 'Open the form'), text: both('한글 문서 화면에 양식 파일을 놓습니다. 원본은 바뀌지 않습니다.', 'Drop the form into Hangul documents. The original is not changed.'), href: '/app/hwp' },
      { name: both('칸 채우기', 'Fill in the cells'), text: both('표의 칸을 눌러 쓰고 Enter로 적용합니다. 동의란의 네모(□)는 눌러서 체크합니다. 경력 줄이 모자라면 ‘표 줄·칸 바꾸기’로 줄을 추가합니다.', 'Click a cell, type and press Enter. Click the □ in consent lines to tick it. Add rows with the table menu if you need more.') },
      { name: both('서명 넣기', 'Add your signature'), text: both('‘서명·도장’에서 서명 이미지를 골라 (서명) 자리에 놓습니다.', 'Choose a signature image and place it at the signature line.'), href: '/app/signature' },
      { name: both('쪽수 확인하고 저장', 'Check page count and save'), text: both('글이 길어져 쪽수가 늘면 화면에서 알려 줍니다. 분량 제한을 확인하고 HWP로 저장하거나 PDF로 내보냅니다.', 'You are told if longer text adds a page. Check the length limit, then save as HWP or export a PDF.') },
      { name: both('제출 전 점검', 'Run the pre-submit check'), text: both('PDF를 점검에 넣어 빈 항목과 개인정보를 확인합니다.', 'Check the PDF for gaps and personal data.'), href: '/app/validate' },
    ],
    notes: [
      { title: both('블라인드 채용이라면', 'For anonymous hiring'), text: both('학교명, 출신지, 가족 관계처럼 금지되는 항목은 공고마다 다릅니다. 자동 점검이 모두 찾아 주지 못하니 공고문의 목록과 직접 대조하세요.', 'Banned details such as school names or hometown differ by notice. The automatic check cannot find them all; compare against the notice yourself.') },
      { title: both('제출 직전에', 'Right before you submit'), text: both('한컴 글꼴이 없는 기기에서는 비슷한 글꼴로 보입니다. HWP로 낸다면 한컴오피스나 한컴독스에서 표와 쪽수를 한 번 확인하는 것이 안전합니다.', 'Without Hancom fonts, similar ones are shown. If you submit HWP, open it once in Hancom Office or Hancom Docs to check tables and pages.') },
    ],
    faq: [
      { q: both('PDF로 내라는데 양식이 HWP예요. 어떻게 하나요?', 'They want a PDF but the form is HWP. What do I do?'), a: both('HWP를 채운 뒤 위쪽의 PDF 단추로 내보내면 됩니다. 표와 쪽 배치를 유지한 PDF가 만들어집니다.', 'Fill in the HWP, then use the PDF button at the top. It keeps tables and page layout.') },
      { q: both('여러 서류를 하나로 합쳐야 해요.', 'I need to combine several documents.'), a: both('각 서류를 PDF로 만든 뒤 PDF 합치기에서 순서대로 묶으세요. 전체 100MB까지 됩니다.', 'Turn each into a PDF, then combine them in Merge PDFs, up to 100MB in total.') },
    ],
    features: ['edit-hwp', 'hwp-to-pdf', 'check-before-submit', 'merge-pdf'],
  },
  {
    slug: 'open-hwp-without-hancom', shot: 'hwp',
    title: both('한글 프로그램 없이 HWP 파일 여는 방법', 'How to open an HWP file without Hancom Office'),
    description: both('HWP·HWPX 파일을 설치 없이 열고, 읽거나 고치거나 PDF·Word로 바꾸는 방법과 안 되는 경우를 정리했습니다.', 'Open HWP and HWPX files without installing anything, then read, edit or convert them. Includes the cases that do not work.'),
    answer: both('HWP는 한컴오피스 한글의 문서 형식입니다. 프로그램이 없으면 두잇고의 한글 문서 화면에 파일을 놓아 브라우저에서 열 수 있습니다. 내용만 필요하면 PDF로 바꾸고, 고쳐야 하면 그 자리에서 고쳐 HWP나 HWPX로 저장합니다.', 'HWP is the file format of Hangul, a Korean word processor by Hancom. Without it, drop the file into DOITGO’s Hangul documents screen to open it in your browser. Convert it to PDF if you only need to read it, or edit it there and save as HWP or HWPX.'),
    steps: [
      { name: both('파일 놓기', 'Drop the file'), text: both('한글 문서 화면에 HWP나 HWPX를 놓습니다. 처음 한 번 문서 엔진 약 11MB를 내려받습니다.', 'Drop an HWP or HWPX file. The engine, about 11MB, downloads the first time.'), href: '/app/hwp' },
      { name: both('읽기만 할 때', 'If you only need to read it'), text: both('화면에서 바로 읽거나 PDF로 내보내 다른 사람에게 보냅니다.', 'Read it on screen, or export a PDF to share.') },
      { name: both('고칠 때', 'If you need to edit it'), text: both('문단이나 표의 칸을 눌러 고치고 원래 형식으로 저장합니다.', 'Click a paragraph or cell, edit, and save in the original format.') },
      { name: both('Word로 옮길 때', 'If you need Word'), text: both('파일 변환에서 DOCX를 고릅니다. 글과 표 구조는 옮기지만 쪽 배치는 달라집니다.', 'Choose DOCX in Convert. Text and tables carry over, page layout changes.'), href: '/app/convert?to=docx' },
    ],
    notes: [
      { title: both('열리지 않는 파일', 'Files that will not open'), text: both('암호가 걸린 문서, 배포용 문서, DRM이 걸린 문서는 열 수 없습니다. 파일을 준 곳에 잠금을 푼 파일이나 PDF를 요청하세요.', 'Password-protected, distribution-locked and DRM files cannot be opened. Ask the sender for an unlocked file or a PDF.') },
      { title: both('글꼴이 달라 보일 때', 'If fonts look different'), text: both('한컴 글꼴은 저작권 때문에 함께 제공하지 않습니다. 어떤 글꼴이 없는지 알려 드리며, 사용권이 있는 글꼴 파일은 직접 불러올 수 있습니다.', 'Hancom fonts are not included for licensing reasons. You are told which fonts are missing and can load files you are licensed to use.') },
    ],
    faq: [
      { q: both('HWP와 HWPX는 무엇이 다른가요?', 'What is the difference between HWP and HWPX?'), a: both('HWP는 오래 쓰인 바이너리 형식이고, HWPX는 공개 규격(OWPML)에 따라 내용을 XML로 담아 ZIP으로 묶은 형식입니다. 두잇고는 둘 사이의 변환도 지원합니다.', 'HWP is the long-used binary format. HWPX stores the content as XML in a ZIP, following the open OWPML standard. DOITGO also converts between them.') },
      { q: both('휴대전화에서도 열리나요?', 'Can I open it on a phone?'), a: both('네. 최신 모바일 브라우저에서 열리지만, 표가 많은 문서는 넓은 화면이 편합니다.', 'Yes, in a recent mobile browser, though documents with many tables are easier on a wide screen.') },
    ],
    features: ['edit-hwp', 'hwp-to-pdf', 'pdf-to-word'],
  },
  {
    slug: 'pdf-size-limit',
    title: both('PDF 용량 제한에 맞추는 방법', 'How to get a PDF under an upload size limit'),
    description: both('입사지원 사이트나 메일의 첨부 용량 제한에 걸렸을 때 PDF를 줄이는 순서와, 줄지 않을 때 할 일을 정리했습니다.', 'What to do when a PDF is too large for a job site or email: how to shrink it, and what to try when it will not shrink.'),
    answer: both('사진이나 스캔이 든 PDF는 두잇고의 PDF 용량 줄이기로 이미지를 다시 압축하면 작아집니다. 글자로만 된 PDF는 거의 줄지 않으므로 필요 없는 쪽을 빼거나 파일을 나눠 내는 편이 낫습니다. 목표 용량을 지정하는 기능은 없어 결과를 보고 단계를 바꿔야 합니다.', 'If the PDF contains photos or scans, Compress PDFs makes it smaller by recompressing the images. Text-only PDFs hardly shrink, so remove pages or split the file instead. You cannot set a target size; check the result and try another level.'),
    steps: [
      { name: both('보통으로 줄여 보기', 'Try the normal level'), text: both('PDF를 추가하고 ‘보통’으로 실행합니다. 전후 용량이 표시됩니다.', 'Add the PDF and run it at Normal. Before and after sizes are shown.'), href: '/app/batch?job=compress' },
      { name: both('부족하면 용량 우선', 'Still too big? Size first'), text: both('원본 PDF로 다시 ‘용량 우선’을 실행합니다. 줄인 파일을 또 줄이면 화질만 나빠집니다.', 'Run the original again at Size first. Compressing an already compressed file mostly loses quality.') },
      { name: both('필요 없는 쪽 빼기', 'Remove pages you do not need'), text: both('쪽 뽑기에서 제출할 쪽만 골라 새 PDF를 만듭니다.', 'Use Extract pages to keep only what you must submit.'), href: '/app/organize?mode=extract' },
      { name: both('글자가 읽히는지 확인', 'Check that it is readable'), text: both('증명서의 작은 글자와 도장이 읽히는지 100% 크기로 확인하고 제출합니다.', 'View small print and stamps at 100% before you submit.') },
    ],
    notes: [
      { title: both('사진으로 PDF를 만들 때', 'When making a PDF from photos'), text: both('휴대전화 사진은 한 장이 몇 MB씩 됩니다. 이미지를 PDF로 묶은 뒤 용량 줄이기를 한 번 실행하세요.', 'Phone photos are several MB each. Combine them into a PDF first, then compress it once.') },
    ],
    faq: [
      { q: both('압축하면 글자가 흐려지나요?', 'Does compression blur text?'), a: both('PDF의 글자는 건드리지 않습니다. 다만 스캔한 문서의 글자는 사진이라 함께 흐려질 수 있습니다.', 'Real text is not touched. Text in scans is part of a photo, so it can get blurrier.') },
      { q: both('줄어들지 않았다고 나와요.', 'It says nothing was reduced.'), a: both('줄일 수 있는 사진이 없는 문서입니다. 이때는 원본을 바꾸지 않습니다.', 'There were no photos that could be reduced. In that case the file is left unchanged.') },
    ],
    features: ['compress-pdf', 'split-pdf', 'images-to-pdf'],
  },
  {
    slug: 'hide-personal-data',
    title: both('PDF 주민등록번호를 안전하게 가리는 방법', 'How to hide ID numbers in a PDF safely'),
    description: both('등본, 신분증, 통장 사본 PDF에서 주민등록번호를 가릴 때 검은 네모만 덮으면 위험한 이유와 완전히 지우는 순서입니다.', 'Why a black box over an ID number is not enough, and how to remove it completely from a PDF.'),
    answer: both('PDF에 검은 도형을 덮기만 하면 아래 글자가 파일에 남아 복사할 수 있습니다. 두잇고의 개인정보 가리기는 표시한 페이지를 이미지로 다시 만들어 원래 글자를 파일에서 없앱니다. 저장한 뒤 가린 번호를 검색해 나오지 않는지 꼭 확인하세요.', 'If you only draw a black shape in a PDF, the text underneath stays in the file and can be copied. DOITGO’s Redact rebuilds the marked page as an image so the original text is gone. After saving, search for the hidden number to make sure it does not appear.'),
    steps: [
      { name: both('가리기 도구 열기', 'Open Redact'), text: both('개인정보 가리기를 열고 PDF를 고릅니다.', 'Open Redact and choose the PDF.'), href: '/editor?tool=redact' },
      { name: both('가릴 부분 표시', 'Mark the areas'), text: both('번호 뒷자리, 주소, 계좌번호처럼 가릴 부분을 끌어서 표시합니다. 뒷면과 다음 쪽도 확인합니다.', 'Drag over the number, address or account number. Check the back and following pages too.') },
      { name: both('저장', 'Save'), text: both('저장하면 가린 새 PDF가 만들어집니다.', 'Saving creates a new, redacted PDF.') },
      { name: both('지워졌는지 확인', 'Confirm it is gone'), text: both('새 파일을 열어 Ctrl+F(맥은 ⌘F)로 번호를 검색하고, 가린 자리를 끌어 복사해 봅니다.', 'Open the new file, search for the number with Ctrl+F (⌘F on Mac), and try copying from the black area.') },
    ],
    notes: [
      { title: both('파일 이름도 확인하세요', 'Check the file name too'), text: both('파일 이름에 이름이나 생년월일이 들어 있으면 가려도 드러납니다.', 'A name or birth date in the file name gives it away even after redaction.') },
      { title: both('어디까지 가려야 하나요?', 'How much should I hide?'), text: both('제출처마다 다릅니다. 뒷자리만 가리는지 전체를 가리는지 제출처 안내를 따르세요.', 'It depends on who asks. Follow their instructions on whether to hide part or all of the number.') },
    ],
    faq: [
      { q: both('사진(JPG)으로 된 신분증도 가릴 수 있나요?', 'Can I redact a photo of an ID?'), a: both('이미지를 PDF로 바꾼 뒤 가리기를 쓰면 됩니다.', 'Convert the image to PDF, then use Redact.') },
      { q: both('이 파일이 서버에 남지 않나요?', 'Does the file stay on a server?'), a: both('두잇고는 파일을 서버로 보내지 않습니다. 다만 연 문서가 이 브라우저의 내 문서에 저장되므로 공용 컴퓨터라면 끝난 뒤 설정에서 지우세요.', 'DOITGO does not send files to a server. Opened documents are kept in this browser’s My documents, so delete them from Settings on a shared computer.') },
    ],
    features: ['redact-pdf', 'images-to-pdf', 'check-before-submit'],
  },
  {
    slug: 'combine-certificates',
    title: both('자격증·증명서를 PDF 하나로 합쳐 제출하기', 'Combine certificates into one PDF'),
    description: both('사진으로 찍은 자격증과 PDF 증명서를 순서대로 묶고, 쪽 번호를 넣고, 용량까지 맞추는 방법입니다.', 'Combine photographed certificates and PDF documents in order, add page numbers and keep the size down.'),
    answer: both('사진은 먼저 이미지 → PDF로 묶고, 나머지 PDF와 함께 PDF 합치기에 넣어 제출 순서대로 정렬한 뒤 병합합니다. 파일당 50MB, 전체 100MB까지 됩니다.', 'First turn photos into a PDF with Images to PDF, then add it with the other PDFs to Merge, set the order and merge. The limit is 50MB per file and 100MB in total.'),
    steps: [
      { name: both('사진을 PDF로', 'Photos to PDF'), text: both('자격증 사진을 추가해 순서와 용지 방향을 정하고 PDF로 만듭니다.', 'Add the photos, set order and orientation, and create a PDF.'), href: '/app/convert?mode=images-to-pdf' },
      { name: both('누운 쪽 바로 세우기', 'Fix sideways pages'), text: both('옆으로 누운 쪽은 PDF 돌리기에서 90°씩 돌립니다.', 'Rotate sideways pages in 90° steps.'), href: '/app/organize?mode=rotate' },
      { name: both('순서대로 합치기', 'Merge in order'), text: both('PDF를 모두 추가하고 제출 목록의 순서와 맞춘 뒤 병합합니다.', 'Add all PDFs, match the order on the submission list, and merge.'), href: '/app/organize?mode=merge' },
      { name: both('쪽 번호 넣기', 'Add page numbers'), text: both('쪽수가 많으면 번호를 넣어 찾기 쉽게 합니다.', 'For long files, add numbers so pages are easy to find.'), href: '/app/batch?job=decor' },
    ],
    notes: [
      { title: both('비밀번호가 걸린 증명서', 'Password-protected certificates'), text: both('발급 기관이 비밀번호를 건 PDF는 합칠 때 비밀번호를 물어봅니다. 편집이 금지된 문서는 합칠 수 없을 수 있습니다.', 'You are asked for the password when merging protected PDFs. Documents that forbid editing may not merge.') },
      { title: both('진위 확인 정보', 'Verification codes'), text: both('온라인 발급 증명서의 문서확인번호나 바코드가 잘리지 않았는지 확인하세요. 제출처가 원본 파일을 요구하면 합치지 말고 그대로 내세요.', 'Make sure verification numbers and barcodes are not cut off. If the original file is required, submit it as is.') },
    ],
    faq: [
      { q: both('HWP 서류도 같이 합칠 수 있나요?', 'Can I include HWP files?'), a: both('HWP를 먼저 PDF로 바꾼 뒤 합치세요.', 'Convert the HWP to PDF first, then merge.') },
      { q: both('합친 뒤 순서를 바꿀 수 있나요?', 'Can I reorder pages afterwards?'), a: both('네. PDF 편집기의 왼쪽 쪽 목록에서 끌어서 옮길 수 있습니다.', 'Yes. Drag pages in the list on the left of the PDF editor.') },
    ],
    features: ['merge-pdf', 'images-to-pdf', 'rotate-pdf', 'pdf-page-numbers'],
  },
  {
    slug: 'sign-contract', shot: 'pdf',
    title: both('PDF 계약서에 서명 이미지 넣기', 'Put your signature on a PDF contract'),
    description: both('계약서나 동의서 PDF에 서명을 그려 넣는 순서와, 이미지 서명으로 충분하지 않은 경우를 설명합니다.', 'How to draw and place a signature on a PDF, and when an image signature is not enough.'),
    answer: both('두잇고에서 서명을 한 번 그려 저장하면 PDF의 서명란에 이미지로 놓을 수 있습니다. 다만 이 방식은 신원 확인이나 위·변조 방지를 해 주지 않습니다. 인증서 전자서명을 요구하는 계약이라면 전용 서비스를 써야 합니다.', 'Draw your signature once in DOITGO and place it on a PDF as an image. This does not verify identity or detect tampering. If a contract requires a certificate-based signature, use a dedicated service.'),
    steps: [
      { name: both('서명 만들기', 'Create a signature'), text: both('마우스나 손가락으로 그리거나, 종이에 쓴 서명 사진을 올려 흰 배경을 투명하게 만듭니다.', 'Draw with a mouse or finger, or upload a photo and make the white background transparent.'), href: '/app/signature' },
      { name: both('PDF 고르기', 'Choose the PDF'), text: both('저장한 서명에서 ‘PDF에 서명’을 누르고 계약서를 고릅니다.', 'Choose Sign a PDF on the saved signature and pick the contract.') },
      { name: both('자리에 놓기', 'Place it'), text: both('서명란을 누른 뒤 끌어서 옮기고 크기를 맞춥니다.', 'Click the signature line, then drag to move and resize.') },
      { name: both('이름과 날짜 쓰기', 'Add name and date'), text: both('‘텍스트’ 도구로 이름과 날짜를 적고 저장합니다.', 'Use the Text tool for your name and date, then save.') },
    ],
    notes: [
      { title: both('서명의 효력', 'Legal effect'), text: both('필요한 서명 방식은 계약 종류와 상대방에 따라 다릅니다. 중요한 계약이라면 상대방에게 이미지 서명을 받는지 먼저 확인하세요. 이 글은 법률 조언이 아닙니다.', 'What counts as a valid signature depends on the contract and the other party. For anything important, ask first whether an image signature is accepted. This is not legal advice.') },
      { title: both('서명 이미지 보관', 'Keeping your signature'), text: both('서명은 이 브라우저에만 저장됩니다. 공용 컴퓨터에서는 쓰고 나서 지우세요.', 'Your signature is stored only in this browser. Delete it after use on a shared computer.') },
    ],
    faq: [
      { q: both('도장 이미지도 넣을 수 있나요?', 'Can I use a stamp image?'), a: both('네. 배경이 투명한 PNG를 쓰면 글자 위에 자연스럽게 놓입니다.', 'Yes. A PNG with a transparent background sits naturally over text.') },
      { q: both('상대방에게 서명을 요청할 수 있나요?', 'Can I request a signature from someone?'), a: both('서명 요청을 보내는 기능은 없습니다. PDF를 보내고 상대방이 직접 서명하게 하세요.', 'There is no signature request feature. Send the PDF and let the other person sign it.') },
    ],
    features: ['sign-pdf', 'edit-pdf', 'protect-pdf'],
  },
  {
    slug: 'searchable-scans',
    title: both('스캔한 강의 자료를 검색되게 만들기', 'Make scanned course material searchable'),
    description: both('스캔한 책이나 유인물 PDF에서 낱말을 찾고 복사할 수 있게 문자 인식을 실행하는 방법과, 정확도를 높이는 요령입니다.', 'Run OCR on scanned handouts so you can search and copy text, with tips for better accuracy.'),
    answer: both('스캔한 PDF는 글자가 사진이라 검색되지 않습니다. 두잇고의 스캔 문서 글자 인식을 실행하면 쪽의 모양은 그대로 두고 보이지 않는 글자를 얹어 검색과 복사가 됩니다. 한국어와 영어를 인식하며 손글씨는 잘 읽지 못합니다.', 'Text in a scanned PDF is a picture, so search does not find it. Recognize scanned text keeps the page as it looks and adds an invisible text layer you can search and copy. It reads Korean and English; handwriting is not read well.'),
    steps: [
      { name: both('방향 맞추기', 'Fix the orientation'), text: both('누운 쪽이 있으면 먼저 PDF 돌리기로 바로 세웁니다. 기울거나 누운 쪽은 거의 읽지 못합니다.', 'Rotate sideways pages first; they are barely readable otherwise.'), href: '/app/organize?mode=rotate' },
      { name: both('문자 인식 실행', 'Run OCR'), text: both('PDF를 추가하고 실행합니다. 쪽마다 몇 초씩 걸리므로 쪽이 많으면 나눠서 합니다.', 'Add the PDF and run it. Each page takes seconds, so split long documents.'), href: '/app/batch?job=ocr' },
      { name: both('검색해 보기', 'Test a search'), text: both('결과를 열어 아는 낱말을 검색합니다. 못 찾으면 스캔이 흐린 것일 수 있습니다.', 'Open the result and search for a word you know. If it is not found, the scan may be too blurry.') },
      { name: both('글만 뽑기', 'Extract the text'), text: both('정리용으로 글만 필요하면 파일 변환에서 TXT나 DOCX로 바꿉니다.', 'If you only need the text for notes, convert to TXT or DOCX.'), href: '/app/convert?to=docx' },
    ],
    notes: [
      { title: both('잘 읽히는 스캔', 'Scans that read well'), text: both('그림자 없이 정면에서 찍고, 휴대전화 스캔 기능으로 배경을 희게 만든 문서가 잘 읽힙니다.', 'Shoot straight on without shadows, and use your phone’s scan mode for a white background.') },
      { title: both('저작권', 'Copyright'), text: both('교재를 스캔해 나누거나 공개하는 것은 저작권 문제가 될 수 있습니다. 개인 학습용으로만 쓰세요.', 'Sharing scans of textbooks can infringe copyright. Keep them for personal study.') },
    ],
    faq: [
      { q: both('수식도 인식되나요?', 'Does it read formulas?'), a: both('수식은 제대로 인식하지 못합니다. 본문을 찾는 용도로 쓰세요.', 'Not reliably. Use it to find body text.') },
      { q: both('인터넷에 자료가 올라가나요?', 'Is my material uploaded?'), a: both('아니요. 인식 엔진을 브라우저로 내려받아 이 기기에서 처리합니다.', 'No. The engine is downloaded to your browser and runs on your device.') },
    ],
    features: ['ocr-pdf', 'rotate-pdf', 'pdf-to-text'],
  },
  {
    slug: 'expense-sheet', shot: 'sheet',
    title: both('Excel 없이 정산표 고쳐서 PDF로 보내기', 'Edit an expense sheet without Excel and send it as PDF'),
    description: both('받은 XLSX 정산표의 금액을 고치고 합계를 확인한 뒤, 인쇄 영역에 맞춰 PDF로 만드는 순서입니다.', 'Correct amounts in an XLSX sheet, check the totals and export a PDF that follows the print area.'),
    answer: both('두잇고의 Excel 편집에서 XLSX를 열어 셀을 고치면 연결된 합계가 다시 계산됩니다. 고친 셀 외의 색, 테두리, 숫자 형식은 원본 그대로 저장되고, PDF로 내보내면 인쇄 영역과 용지 방향을 따릅니다.', 'Open the XLSX in DOITGO’s Excel editor. When you change a cell, dependent totals recalculate. Colors, borders and number formats of other cells are saved as they were, and PDF export follows the print area and orientation.'),
    steps: [
      { name: both('정산표 열기', 'Open the sheet'), text: both('Excel 편집에 XLSX를 놓습니다.', 'Drop the XLSX into Excel editor.'), href: '/app/sheet' },
      { name: both('금액 고치기', 'Correct the amounts'), text: both('셀을 눌러 새 값을 쓰고 Enter를 누릅니다. 합계 칸이 바뀌는지 봅니다.', 'Click a cell, enter the new value and press Enter. Watch the total change.') },
      { name: both('줄 추가와 정리', 'Add rows and tidy up'), text: both('항목이 늘면 줄을 넣고, ‘자료 정리’에서 정렬하거나 중복을 지웁니다.', 'Insert rows for new items; sort or remove duplicates if needed.') },
      { name: both('인쇄 설정 확인', 'Check print settings'), text: both('‘인쇄 설정’에서 인쇄 영역과 용지 방향을 정합니다.', 'Set the print area and orientation.') },
      { name: both('저장하고 내보내기', 'Save and export'), text: both('수정본은 XLSX로 저장하고, 결재나 메일용은 PDF로 내보냅니다.', 'Save the edited XLSX, and export a PDF for approval or email.') },
    ],
    notes: [
      { title: both('이런 파일은 Excel에서', 'When to use Excel itself'), text: both('차트나 피벗을 고쳐야 하거나 매크로가 든 파일이라면 Excel이 필요합니다. 두잇고에서는 차트와 피벗이 보이지 않지만 파일 안에는 그대로 남습니다.', 'You need Excel to change charts or pivots, or for macro files. DOITGO does not show charts and pivots, but keeps them in the file.') },
      { title: both('금액 확인', 'Check the numbers'), text: both('결재 전에는 합계를 한 번 더 검산하세요. 드물게 지원하지 않는 함수가 있을 수 있습니다.', 'Verify totals before approval. A few functions may not be supported.') },
    ],
    faq: [
      { q: both('CSV도 열리나요?', 'Can I open CSV?'), a: both('네. CSV를 열어 고친 뒤 XLSX나 CSV로 저장할 수 있습니다.', 'Yes. Open a CSV, edit it and save as XLSX or CSV.') },
      { q: both('여러 파일의 자료를 합칠 수 있나요?', 'Can I combine data from several files?'), a: both('‘자료 정리’의 ‘자료 합치기’에서 기준 열을 맞춰 다른 파일의 값을 가져올 수 있습니다.', 'Yes. The data tools bring in values from another file by matching a key column.') },
    ],
    features: ['edit-excel', 'office-to-pdf'],
  },
]

export type Audience = { slug: string; name: Text; title: Text; description: Text; answer: Text; tasks: { title: Text; text: Text; guide?: string; feature?: string }[]; faq: { q: Text; a: Text }[] }

export const AUDIENCES: Audience[] = [
  {
    slug: 'job-seekers', name: both('취업 준비생', 'Job seekers'),
    title: both('취업 준비생을 위한 무료 문서 도구', 'Free document tools for job seekers'),
    description: both('입사지원서 작성, 증명서 합치기, 용량 맞추기, 제출 전 점검까지 지원 서류에 필요한 일을 순서대로 정리했습니다.', 'Write an application, combine certificates, meet size limits and check everything before you send it.'),
    answer: both('두잇고는 지원 서류를 준비할 때 필요한 일을 한곳에서 무료로 처리하는 브라우저 문서 도구입니다. 지원서를 새로 쓰거나 회사 양식을 채우고, 증명서를 합치고, 용량을 맞춘 뒤 빠진 곳을 점검할 수 있습니다.', 'DOITGO is a free browser tool that covers the paperwork of applying for jobs: write an application or fill in the employer’s form, combine certificates, reduce the size and check for gaps.'),
    tasks: [
      { title: both('정해진 양식이 없을 때', 'No set form'), text: both('입력만 하면 표가 정리된 지원서 PDF가 만들어집니다.', 'Enter your details and get a neatly laid out PDF.'), feature: 'job-application' },
      { title: both('회사 양식이 HWP일 때', 'The form is HWP'), text: both('표의 칸을 눌러 채우고 HWP나 PDF로 저장합니다.', 'Click the cells, fill them in and save as HWP or PDF.'), guide: 'public-job-application' },
      { title: both('자격증과 증명서를 묶을 때', 'Bundling certificates'), text: both('사진과 PDF를 순서대로 하나로 합칩니다.', 'Combine photos and PDFs in order.'), guide: 'combine-certificates' },
      { title: both('첨부 용량에 걸릴 때', 'Over the size limit'), text: both('사진을 다시 압축하거나 필요한 쪽만 남깁니다.', 'Recompress photos or keep only the pages you need.'), guide: 'pdf-size-limit' },
      { title: both('내기 전 마지막으로', 'Before you send it'), text: both('빈칸, 서명, 개인정보를 점검합니다.', 'Check gaps, signature and personal data.'), feature: 'check-before-submit' },
    ],
    faq: [
      { q: both('자기소개서도 써 주나요?', 'Will it write my cover letter?'), a: both('아니요. 두잇고는 문서의 모양과 파일을 다루는 도구이며 내용을 대신 써 주지 않습니다.', 'No. DOITGO handles the document and file, not the writing.') },
      { q: both('PC방이나 학교 컴퓨터에서 써도 되나요?', 'Can I use it on a shared computer?'), a: both('설치 없이 쓸 수 있지만 문서가 그 브라우저에 저장됩니다. 끝나면 설정에서 모든 데이터를 삭제하세요.', 'Yes, nothing is installed, but documents are stored in that browser. Delete all data from Settings when you finish.') },
    ],
  },
  {
    slug: 'public-sector-applicants', name: both('공공기관 지원자', 'Public-sector applicants'),
    title: both('공공기관 지원 서류, 한글 프로그램 없이 준비하기', 'Prepare Korean public-sector applications without Hancom Office'),
    description: both('응시원서 HWP 작성, 개인정보 동의서 체크와 서명, 블라인드 항목 확인, PDF 제출까지 공공기관 지원에 필요한 작업을 정리했습니다.', 'Fill in HWP forms, tick consent boxes, sign, check anonymous-hiring items and submit as PDF.'),
    answer: both('공공기관 채용 양식은 HWP인 경우가 많습니다. 두잇고에서는 한글 프로그램 없이 HWP·HWPX의 표를 채우고, 동의란에 체크하고, 서명 이미지를 넣어 HWP나 PDF로 저장할 수 있습니다. 제출 기준은 기관마다 다르니 공고문이 우선입니다.', 'Korean public-sector forms are often HWP files. In DOITGO you can fill in HWP and HWPX tables, tick consent boxes, place a signature image and save as HWP or PDF without Hancom Office. Requirements differ, so the official notice comes first.'),
    tasks: [
      { title: both('응시원서와 자기소개서 채우기', 'Fill in the form'), text: both('칸 채우기부터 제출 전 점검까지의 전체 순서입니다.', 'The full order, from filling cells to the final check.'), guide: 'public-job-application' },
      { title: both('HWP가 열리지 않을 때', 'HWP will not open'), text: both('열리지 않는 파일의 종류와 대신할 방법입니다.', 'Which files do not open, and what to do.'), guide: 'open-hwp-without-hancom' },
      { title: both('증빙 서류의 번호 가리기', 'Hide numbers in evidence documents'), text: both('주민등록번호를 파일에서 완전히 없앱니다.', 'Remove ID numbers from the file completely.'), guide: 'hide-personal-data' },
      { title: both('증빙 서류 한 파일로 묶기', 'Bundle evidence documents'), text: both('목록 순서대로 합치고 쪽 번호를 넣습니다.', 'Merge in list order and add page numbers.'), guide: 'combine-certificates' },
    ],
    faq: [
      { q: both('블라인드 위반 항목을 자동으로 찾아 주나요?', 'Does it find anonymous-hiring violations?'), a: both('모두 찾지는 못합니다. 개인정보로 보이는 표기는 알려 주지만 기관별 금지 항목은 공고문과 직접 대조해야 합니다.', 'Not all of them. It flags likely personal data, but compare each notice’s banned items yourself.') },
      { q: both('접수까지 해 주나요?', 'Does it submit for me?'), a: both('아니요. 파일을 만드는 데까지만 도와주며, 접수는 기관의 채용 사이트에서 직접 해야 합니다.', 'No. It helps you make the files; you submit them on the institution’s site.') },
    ],
  },
  {
    slug: 'students', name: both('대학생', 'Students'),
    title: both('대학생을 위한 무료 PDF·과제 문서 도구', 'Free PDF and assignment tools for students'),
    description: both('과제 서식 맞추기, 스캔 자료 검색, 강의 자료 정리, 제출 용량 맞추기까지 학교 문서 작업에 쓰는 방법입니다.', 'Format assignments, search scanned handouts, organize lecture files and meet upload limits.'),
    answer: both('두잇고는 과제와 강의 자료를 다룰 때 쓰는 무료 브라우저 문서 도구입니다. 글을 보고서 서식 PDF로 만들고, 스캔한 자료를 검색되게 바꾸고, 필요한 쪽만 뽑아 합칠 수 있습니다. 가입이 필요 없습니다.', 'DOITGO is a free browser tool for assignments and course files. Turn text into a report PDF, make scans searchable, and extract or merge the pages you need. No account needed.'),
    tasks: [
      { title: both('보고서 모양 맞추기', 'Format a report'), text: both('글을 붙여 넣으면 제목 번호와 여백을 맞춘 PDF가 됩니다.', 'Paste text to get a PDF with numbered headings.'), feature: 'format-document' },
      { title: both('스캔한 자료에서 낱말 찾기', 'Search scanned handouts'), text: both('문자 인식으로 검색과 복사가 되게 합니다.', 'OCR makes them searchable.'), guide: 'searchable-scans' },
      { title: both('교수님이 준 HWP 열기', 'Open an HWP from class'), text: both('한글 프로그램 없이 읽고 고칩니다.', 'Read and edit it without Hancom Office.'), guide: 'open-hwp-without-hancom' },
      { title: both('필요한 쪽만 모으기', 'Keep only the pages you need'), text: both('여러 자료에서 쪽을 뽑아 하나로 합칩니다.', 'Extract pages and merge them.'), feature: 'split-pdf' },
      { title: both('제출 용량 맞추기', 'Meet the upload limit'), text: both('사진이 많은 과제의 용량을 줄입니다.', 'Shrink assignments full of photos.'), guide: 'pdf-size-limit' },
    ],
    faq: [
      { q: both('조별 과제를 같이 편집할 수 있나요?', 'Can a group edit together?'), a: both('동시에 함께 편집하는 기능은 없습니다. 각자 만든 PDF를 합치는 데 쓰세요.', 'No real-time collaboration. Use it to merge the PDFs each person made.') },
      { q: both('참고문헌이나 표절 검사도 되나요?', 'Does it do citations or plagiarism checks?'), a: both('지원하지 않습니다.', 'No.') },
    ],
  },
  {
    slug: 'office-admin', name: both('사무·행정 담당자', 'Office and admin staff'),
    title: both('사무·행정 업무를 위한 무료 문서 도구', 'Free document tools for office and admin work'),
    description: both('공문 수정, 정산표 편집, 계약서 서명, 공개 문서의 개인정보 처리, 여러 PDF 일괄 처리까지 사무 업무에 쓰는 방법입니다.', 'Edit official letters and expense sheets, sign contracts, redact documents for publication and process PDFs in bulk.'),
    answer: both('두잇고는 HWP, Excel, PDF를 오가는 사무 업무를 브라우저에서 처리하는 무료 도구입니다. 공문과 정산표를 고치고, 개인정보를 지우고, PDF를 최대 50개까지 한 번에 처리합니다. 파일을 외부 서버로 보내지 않지만, 기관의 보안 지침이 먼저입니다.', 'DOITGO is a free browser tool for office work across HWP, Excel and PDF. Edit letters and expense sheets, remove personal data and process up to 50 PDFs at once. Files are not sent to a server, but your organization’s security policy comes first.'),
    tasks: [
      { title: both('정산표 고쳐서 PDF로', 'Correct an expense sheet'), text: both('원본 서식을 지키며 금액을 고치고 내보냅니다.', 'Edit amounts, keep the formatting and export.'), guide: 'expense-sheet' },
      { title: both('공문과 양식 고치기', 'Edit letters and forms'), text: both('HWP의 문단과 표를 고칩니다.', 'Edit paragraphs and tables in HWP.'), feature: 'edit-hwp' },
      { title: both('공개할 문서의 개인정보 지우기', 'Redact before publishing'), text: both('복원할 수 없게 가립니다.', 'Hide data so it cannot be recovered.'), guide: 'hide-personal-data' },
      { title: both('계약서와 동의서에 서명하기', 'Sign contracts and consent forms'), text: both('서명 이미지를 놓는 방법과 한계입니다.', 'How to place a signature image, and its limits.'), guide: 'sign-contract' },
      { title: both('여러 PDF에 쪽 번호 넣기', 'Number several PDFs'), text: both('회의 자료에 쪽 번호와 머리말을 한 번에 넣습니다.', 'Add page numbers and headers to meeting files at once.'), feature: 'pdf-page-numbers' },
    ],
    faq: [
      { q: both('업무 문서를 넣어도 안전한가요?', 'Is it safe for work documents?'), a: both('파일은 서버로 전송되지 않고 이 브라우저에만 저장됩니다. 그래도 외부 웹사이트 사용을 제한하는 기관이 있으니 보안 지침을 먼저 확인하세요.', 'Files are not sent to a server and stay in this browser. Some organizations restrict outside websites, so check your policy first.') },
      { q: both('동료와 문서를 공유할 수 있나요?', 'Can I share documents with colleagues?'), a: both('공유 기능은 없습니다. 내려받은 파일을 평소 쓰는 메신저나 결재 시스템으로 보내세요.', 'There is no sharing feature. Download the file and send it as you normally would.') },
    ],
  },
]
