/** 기능 소개 페이지(2). 문구는 화면 문구와 처리 코드에서 확인한 동작만 적습니다. */
import type { Feature } from '@/lib/site/content'

const both = (ko: string, en: string) => ({ ko, en })
const local = {
  q: both('파일이 서버로 업로드되나요?', 'Are my files uploaded to a server?'),
  a: both('아니요. 문서 처리는 브라우저 안에서 실행되며 DOITGO 서버로 파일을 보내지 않습니다.', 'No. Documents are processed in your browser and are not sent to a DOITGO server.'),
}

export const MORE_FEATURES: Feature[] = [
  {
    slug: 'edit-pdf-text', app: '/editor?tool=edit-text',
    name: both('PDF 글자 수정', 'Edit PDF text'),
    title: both('PDF에 이미 있는 글자 수정하기', 'Change text that is already in a PDF'),
    description: both('PDF 원본에 있던 글자를 눌러 고치거나 지웁니다. 같은 낱말은 찾아 바꾸기로 한 번에 바꿉니다. 원본 프로그램이 없어도 오타와 날짜를 고칠 수 있습니다.', 'Click existing text in a PDF to change or delete it, or replace a word everywhere at once. Fix a typo or a date without the original document.'),
    steps: { ko: ['‘PDF 글자 수정’을 열고 PDF를 고릅니다.', '점선으로 표시된 줄을 누릅니다.', '오른쪽 속성에서 내용을 고칩니다. 크기, 굵기, 색도 바꿀 수 있습니다.', '여러 곳을 바꿀 때는 도구 모음의 ‘찾아 바꾸기’를 씁니다.', '‘최종 미리보기’로 원본과 비교한 뒤 저장합니다.'], en: ['Open Edit PDF text and choose a PDF.', 'Click a line marked with a dotted outline.', 'Change it in the properties panel; size, weight and color can be changed too.', 'Use Find & replace in the toolbar to change several places.', 'Compare with the original in Preview, then save.'] },
    limits: { ko: ['줄 단위로 고치며 문단 전체가 다시 흐르지는 않습니다.', '원본과 같은 글꼴이 없으면 비슷한 무료 글꼴로 바뀝니다.', '스캔한 PDF는 글자가 그림이라 이 방법으로 고칠 수 없습니다.', '두 줄에 걸친 낱말은 찾아 바꾸기로 찾지 못합니다.'], en: ['Text is edited line by line; paragraphs do not reflow.', 'If the original font is unavailable, a similar free font is used.', 'Scanned PDFs contain pictures of text and cannot be edited this way.', 'Find & replace does not find words split across two lines.'] },
    faq: [
      { q: both('지운 글자가 파일 안에 남나요?', 'Does the old text stay in the file?'), a: both('본문 수정 도구는 원래 글자를 지우고 새 글자를 넣습니다. 개인정보처럼 확실히 없애야 하는 내용은 페이지를 통째로 다시 만드는 ‘개인정보 가리기’를 쓰세요.', 'The tool removes the original text and writes the new text. For personal data that must be gone for certain, use Redact, which rebuilds the page.') },
      local,
    ],
  },
  {
    slug: 'fill-pdf-form', app: '/editor?tool=field-text',
    name: both('PDF 양식 입력', 'Fill PDF forms'),
    title: both('PDF 양식에 입력하고, 입력 칸 만들기', 'Fill in a PDF form or add fields to one'),
    description: both('입력 칸이 있는 PDF는 화면에서 바로 채웁니다. 입력 칸이 없는 양식에는 글자와 체크 표시를 올리거나, 받는 사람이 채울 입력 칸과 체크 칸을 새로 만듭니다.', 'Fill in PDFs that already have form fields. For flat forms, place text and check marks, or add text fields and checkboxes for someone else to complete.'),
    steps: { ko: ['PDF 편집기에서 양식을 엽니다.', '입력 칸이 있으면 눌러서 바로 씁니다.', '입력 칸이 없으면 ‘텍스트’나 ‘체크 표시’를 골라 자리에 놓습니다.', '다른 사람이 채울 양식이라면 ‘입력 칸’이나 ‘체크 칸’을 끌어서 만듭니다.', '저장하면 새 PDF가 만들어집니다.'], en: ['Open the form in the PDF editor.', 'If it has fields, click and type.', 'If not, choose Text or Check mark and place it.', 'To make a form for others, drag out an Input field or Checkbox.', 'Save to create a new PDF.'] },
    limits: { ko: ['입력 칸에 계산식이나 자동 검증을 넣는 기능은 없습니다.', '인증서 전자서명 칸은 채울 수 없습니다.'], en: ['No calculated fields or validation rules.', 'Certificate signature fields cannot be signed.'] },
    faq: [
      { q: both('한글(HWP) 양식도 채울 수 있나요?', 'Can I fill in an HWP form?'), a: both('네. 한글 문서 화면에서 표의 칸을 눌러 입력하고 HWP나 HWPX로 저장합니다.', 'Yes. Open it in Hangul documents, click a table cell, type, and save as HWP or HWPX.') },
      local,
    ],
  },
  {
    slug: 'redact-pdf', app: '/editor?tool=redact',
    name: both('PDF 개인정보 가리기', 'Redact PDF'),
    title: both('PDF 개인정보를 복원할 수 없게 가리기', 'Permanently redact personal data in a PDF'),
    description: both('주민등록번호, 전화번호, 주소처럼 가릴 부분을 끌어서 표시하면 저장할 때 그 페이지를 이미지로 다시 만들어 원래 글자를 파일에서 없앱니다. 검은 네모만 덮는 방식이 아닙니다.', 'Drag over ID numbers, phone numbers or addresses. On saving, the page is rebuilt as an image so the original text is no longer in the file. It does not just draw a black box on top.'),
    steps: { ko: ['‘개인정보 가리기’를 열고 PDF를 고릅니다.', '가릴 부분을 끌어서 표시합니다. 여러 곳을 표시할 수 있습니다.', '저장합니다. 원본은 그대로 남고 가린 새 PDF가 만들어집니다.', '저장한 파일에서 가린 글자를 검색하거나 복사해 보고, 나오지 않는지 확인합니다.'], en: ['Open Redact and choose a PDF.', 'Drag over each part to hide.', 'Save. The original stays; a redacted copy is created.', 'Search or copy the hidden text in the new file to confirm it is gone.'] },
    limits: { ko: ['가린 페이지는 이미지가 되므로 그 페이지의 다른 글자도 검색하거나 복사할 수 없습니다. 필요하면 문자 인식을 실행하세요.', '개인정보를 자동으로 찾아 가리지는 않습니다.', '원본 파일에는 개인정보가 그대로 있으니 가린 파일을 보냈는지 확인하세요.'], en: ['A redacted page becomes an image, so the rest of its text is no longer searchable. Run OCR if you need that.', 'It does not find personal data for you.', 'Your original still contains the data; check that you send the redacted copy.'] },
    faq: [
      { q: both('검은 네모를 덮는 것과 무엇이 다른가요?', 'How is this different from drawing a black box?'), a: both('도형만 덮으면 아래 글자가 파일에 남아 복사하거나 검색할 수 있습니다. 두잇고는 그 페이지의 글자 정보를 지우고 검은 칸이 그려진 이미지로 바꿉니다.', 'A shape on top leaves the text in the file, where it can be copied or searched. DOITGO deletes the page’s text data and replaces the page with an image that includes the black areas.') },
      local,
    ],
  },
  {
    slug: 'compress-pdf', app: '/app/batch?job=compress',
    name: both('PDF 용량 줄이기', 'Compress PDF'),
    title: both('PDF 용량 줄이기 (최대 50개 한 번에)', 'Compress PDFs, up to 50 at once'),
    description: both('PDF 안의 사진을 다시 압축해 용량을 줄입니다. 글자와 선은 그대로 둡니다. 화질은 세 단계에서 고르고, 줄어들지 않으면 원본을 바꾸지 않습니다.', 'Reduce PDF size by recompressing the photos inside. Text and lines are left alone. Pick one of three quality levels; if nothing gets smaller, the file is not changed.'),
    steps: { ko: ['‘PDF 용량 줄이기’를 엽니다.', 'PDF를 한 개 또는 여러 개 추가합니다.', '화질 우선, 보통, 용량 우선 중에서 고릅니다.', '실행한 뒤 파일마다 줄어든 용량을 확인하고 내려받습니다.'], en: ['Open Compress PDFs.', 'Add one or more PDFs.', 'Choose Quality first, Normal or Size first.', 'Run it, check how much each file shrank, and download.'] },
    limits: { ko: ['글자로만 된 PDF는 거의 줄지 않습니다.', '목표 용량(예: 5MB)을 지정해 맞추는 기능은 없습니다.', '사진 화질은 낮아지며 되돌릴 수 없습니다. 원본은 따로 남습니다.'], en: ['PDFs with only text hardly shrink.', 'You cannot set a target size such as 5MB.', 'Photo quality drops and cannot be restored, but your original is kept.'] },
    faq: [
      { q: both('얼마나 줄어드나요?', 'How much smaller will it get?'), a: both('문서마다 다릅니다. 사진이나 스캔이 큰 문서는 많이 줄고, 글자 위주 문서는 거의 그대로입니다. 실행하면 전후 용량을 보여 드립니다.', 'It depends on the file. Large photos and scans shrink a lot; text documents barely change. You see the before and after sizes.') },
      local,
    ],
  },
  {
    slug: 'ocr-pdf', app: '/app/batch?job=ocr',
    name: both('PDF 문자 인식(OCR)', 'OCR PDF'),
    title: both('스캔한 PDF를 검색되는 PDF로 (한국어·영어 OCR)', 'Make scanned PDFs searchable (Korean and English OCR)'),
    description: both('스캔한 페이지의 모양은 그대로 두고 보이지 않는 글자를 얹어 검색하고 복사할 수 있게 합니다. 한국어와 영어를 인식하며, 인식도 브라우저 안에서 실행합니다.', 'Keeps the look of scanned pages and adds an invisible text layer so you can search and copy. Recognizes Korean and English, and runs inside your browser.'),
    steps: { ko: ['‘스캔 문서 글자 인식’을 엽니다.', '스캔한 PDF를 추가합니다.', '실행합니다. 처음 한 번 인식 엔진(약 9MB)을 내려받고, 쪽마다 몇 초씩 걸립니다.', '결과 PDF에서 낱말을 검색해 잘 읽었는지 확인합니다.'], en: ['Open Recognize scanned text.', 'Add a scanned PDF.', 'Run it. The engine (about 9MB) downloads once, then each page takes a few seconds.', 'Search for a word in the result to check it.'] },
    limits: { ko: ['손글씨, 흐린 스캔, 기울어진 문서는 정확도가 크게 떨어집니다.', '이미 글자가 있는 쪽은 건너뜁니다.', '표 모양을 엑셀 표로 바꿔 주지는 않습니다.'], en: ['Handwriting, blurry scans and tilted pages are recognized poorly.', 'Pages that already contain text are skipped.', 'It does not turn scanned tables into spreadsheets.'] },
    faq: [
      { q: both('인식 결과를 믿어도 되나요?', 'Can I trust the result?'), a: both('틀린 글자가 섞일 수 있습니다. 엔진 확신도를 함께 보여 드리지만, 숫자와 이름은 직접 확인하세요.', 'Mistakes happen. You see the engine’s confidence score, but check numbers and names yourself.') },
      local,
    ],
  },
  {
    slug: 'pdf-page-numbers', app: '/app/batch?job=decor',
    name: both('PDF 쪽 번호·워터마크', 'PDF page numbers and watermark'),
    title: both('PDF에 쪽 번호, 머리말, 워터마크 넣기', 'Add page numbers, headers and watermarks to PDFs'),
    description: both('PDF 한 개 또는 여러 개에 쪽 번호, 머리말, 꼬리말, 워터마크를 한 번에 넣습니다.', 'Add page numbers, a header, a footer or a watermark to one PDF or several at once.'),
    steps: { ko: ['‘쪽 번호·워터마크’를 열고 PDF를 추가합니다.', '넣을 항목을 입력합니다.', '실행하고 결과를 열어 위치를 확인합니다.'], en: ['Open Page numbers · watermark and add PDFs.', 'Enter what to add.', 'Run it, then open the result and check the position.'] },
    limits: { ko: ['모든 쪽에 같은 모양으로 들어갑니다.', '이미 있는 쪽 번호를 찾아 지우지는 않습니다.'], en: ['The same style is applied to every page.', 'Existing page numbers are not removed.'] },
    faq: [
      { q: both('문서 하나에만 넣을 때는요?', 'What if I have a single document?'), a: both('PDF 편집기의 ‘머리말·쪽 번호’에서도 넣을 수 있습니다.', 'You can also use Header, numbers in the PDF editor.') },
      local,
    ],
  },
  {
    slug: 'protect-pdf', app: '/editor',
    name: both('PDF 비밀번호 설정', 'Password-protect PDF'),
    title: both('PDF에 열기 비밀번호 걸기 (AES-256)', 'Add an open password to a PDF (AES-256)'),
    description: both('열 때 비밀번호를 묻는 PDF로 내려받습니다. AES-256 방식으로 암호화하며 비밀번호는 저장하거나 전송하지 않습니다.', 'Download a PDF that asks for a password when opened. It is encrypted with AES-256, and the password is never stored or sent.'),
    steps: { ko: ['PDF 편집기에서 문서를 엽니다.', '도구 모음의 ‘비밀번호’를 누릅니다.', '영문, 숫자, 기호로 6자 이상을 두 번 입력합니다.', '잠긴 PDF를 내려받아 비밀번호로 열리는지 확인합니다.'], en: ['Open the document in the PDF editor.', 'Choose Password in the toolbar.', 'Enter at least 6 letters, digits or symbols twice.', 'Download the locked PDF and check that it opens with the password.'] },
    limits: { ko: ['비밀번호를 잊으면 두잇고도 열 수 없습니다.', '모르는 비밀번호를 풀거나 우회하지 않습니다.', '잠긴 파일은 내려받기만 하고 내 문서에는 저장하지 않습니다.'], en: ['If you forget the password, DOITGO cannot open the file either.', 'It does not crack or bypass unknown passwords.', 'The locked file is downloaded only, not saved to My documents.'] },
    faq: [
      { q: both('비밀번호가 걸린 PDF를 편집할 수 있나요?', 'Can I edit a password-protected PDF?'), a: both('비밀번호를 알고 있으면 입력해서 열고 편집할 수 있습니다. 편집을 금지한 문서는 소유자 비밀번호가 필요합니다.', 'Yes, if you know the password. Documents that forbid editing need the owner password.') },
      local,
    ],
  },
  {
    slug: 'edit-hwp', app: '/app/hwp',
    name: both('한글(HWP) 문서 편집', 'Edit HWP documents'),
    title: both('한글 프로그램 없이 HWP·HWPX 편집하기', 'Edit Korean HWP and HWPX files without Hancom Office'),
    description: both('HWP와 HWPX를 브라우저에서 열어 문단과 표 칸의 글자를 고치고 HWP, HWPX, PDF로 저장합니다. 체크박스 표시, 표의 줄과 칸 추가, 서명과 도장 이미지 넣기도 됩니다.', 'Open HWP and HWPX, the Korean word processor formats, in your browser. Edit text in paragraphs and table cells, tick checkboxes, add table rows and columns, place a signature or stamp image, and save as HWP, HWPX or PDF.'),
    steps: { ko: ['‘한글 문서’를 열고 HWP나 HWPX를 고릅니다. 처음 한 번 문서 엔진(약 11MB)을 내려받습니다.', '고칠 문단이나 표의 칸을 누릅니다.', '내용을 쓰고 Enter를 누르거나 ‘적용’을 누릅니다. 줄을 바꿀 때는 Shift+Enter입니다.', '서명이나 도장은 오른쪽 ‘서명·도장’에서 이미지를 골라 놓습니다.', '원래 형식으로 저장하거나 PDF로 내보냅니다.'], en: ['Open Hangul documents and choose an HWP or HWPX file. The engine (about 11MB) downloads once.', 'Click a paragraph or table cell.', 'Type and press Enter or Apply. Use Shift+Enter for a line break.', 'Place a signature or stamp from the panel on the right.', 'Save in the original format or export a PDF.'] },
    limits: { ko: ['글꼴과 테두리를 바꾸거나 머리말, 각주, 도형 안의 글자를 고칠 수 없습니다.', '한컴 글꼴이 기기에 없으면 비슷한 글꼴로 표시합니다. 사용권이 있는 글꼴 파일은 직접 불러올 수 있습니다.', '암호 문서, 배포용 문서, DRM 문서는 열 수 없습니다.', '한컴의 공식 제품이 아닙니다. 제출 전에 한컴오피스나 한컴독스에서 확인하세요.'], en: ['Fonts, borders, headers, footnotes and text inside shapes cannot be changed.', 'Hancom fonts missing on your device are shown with similar ones. You can load font files you are licensed to use.', 'Password-protected, distribution-locked and DRM files cannot be opened.', 'Not an official Hancom product. Check the result in Hancom Office or Hancom Docs before submitting.'] },
    faq: [
      { q: both('표 모양이 깨지지 않나요?', 'Will tables stay intact?'), a: both('HWPX는 고친 문단만 바꿔 저장해 나머지 구조를 그대로 둡니다. 다만 글이 길어지면 쪽수가 늘 수 있고, 그때는 화면에서 알려 드립니다.', 'For HWPX, only edited paragraphs are replaced and the rest of the structure is kept. Longer text can add a page; you are told when that happens.') },
      { q: both('맥이나 크롬북에서도 되나요?', 'Does it work on a Mac or Chromebook?'), a: both('브라우저에서 실행되므로 운영체제와 관계없이 최신 Chrome, Edge, Safari, Firefox에서 쓸 수 있습니다. 화면이 넓은 기기에서 편집하기 쉽습니다.', 'It runs in the browser, so a recent Chrome, Edge, Safari or Firefox is enough on any system. Editing is easier on a wide screen.') },
      local,
    ],
  },
  {
    slug: 'edit-excel', app: '/app/sheet',
    name: both('Excel(XLSX) 편집', 'Edit Excel files'),
    title: both('Excel 없이 XLSX 편집하기', 'Edit XLSX files without Excel'),
    description: both('XLSX를 브라우저에서 열어 셀과 수식, 병합, 테두리, 숫자 형식, 시트를 고칩니다. 고친 셀만 바꾸고 나머지 서식은 원본 그대로 저장합니다. CSV와 PDF로도 내보냅니다.', 'Open XLSX in your browser and edit cells, formulas, merges, borders, number formats and sheets. Only the cells you change are rewritten; other formatting stays as it was. Export to CSV or PDF too.'),
    steps: { ko: ['‘Excel 편집’을 열고 XLSX나 CSV를 고릅니다.', '셀을 눌러 값이나 수식을 입력합니다.', '필요하면 ‘자료 정리’에서 정렬, 필터, 중복 제거, 자료 합치기를 합니다.', 'XLSX로 저장하거나 PDF, CSV로 내보냅니다.'], en: ['Open Excel editor and choose an XLSX or CSV file.', 'Click a cell and enter a value or formula.', 'Sort, filter, remove duplicates or combine data if needed.', 'Save as XLSX, or export to PDF or CSV.'] },
    limits: { ko: ['차트, 그림, 피벗, 조건부 서식은 파일 안에 그대로 남지만 화면에는 보이지 않고 고칠 수 없습니다.', '매크로 문서(XLSM), 예전 형식(XLS), 암호가 걸린 문서는 열 수 없습니다.', '여러 사람이 함께 편집하는 기능은 없습니다.'], en: ['Charts, pictures, pivots and conditional formatting are kept in the file but not shown or editable.', 'XLSM, XLS and password-protected files cannot be opened.', 'No real-time collaboration.'] },
    faq: [
      { q: both('수식 결과가 바로 바뀌나요?', 'Do formulas recalculate?'), a: both('네. 값을 고치면 연결된 수식을 다시 계산해 보여 줍니다. 지원하지 않는 함수가 있을 수 있으니 중요한 금액은 Excel에서 한 번 더 확인하세요.', 'Yes, dependent formulas recalculate when you change a value. Some functions may be unsupported, so double-check important totals in Excel.') },
      local,
    ],
  },
  {
    slug: 'office-to-pdf', app: '/app/convert?to=pdf',
    name: both('Word·Excel·PPT → PDF', 'Word, Excel, PowerPoint to PDF'),
    title: both('Word·Excel·PowerPoint를 PDF로 변환', 'Convert Word, Excel and PowerPoint to PDF'),
    description: both('DOCX, XLSX, PPTX, TXT, CSV를 PDF로 바꿉니다. 형식마다 무엇이 유지되는지 변환 전에 보여 주고, 변환 뒤에는 원본 글자가 얼마나 들어갔는지 알려 줍니다.', 'Turn DOCX, XLSX, PPTX, TXT and CSV into PDF. You see what is kept for each format before converting, and how much of the original text made it into the result.'),
    steps: { ko: ['‘파일 변환’에 문서를 추가합니다. 여러 개도 됩니다.', '바꿀 형식이 PDF인지 확인합니다.', '‘배치 유지’, ‘내용·표 유지’, ‘글 위주’ 표시를 읽습니다.', '변환한 뒤 결과를 열어 줄바꿈과 쪽수를 확인합니다.'], en: ['Add documents in Convert.', 'Check that the target is PDF.', 'Read the label: layout kept, content and tables kept, or text only.', 'Convert, then open the result and check line breaks and page count.'] },
    limits: { ko: ['Excel은 배치를 원본에 가깝게 옮깁니다. Word는 글과 표 구조를 옮기며 줄바꿈과 쪽수가 달라집니다.', 'PowerPoint는 글과 표의 값만 옮기므로 슬라이드 디자인은 사라집니다.', '예전 형식(DOC, XLS, PPT)은 지원하지 않습니다.'], en: ['Excel keeps a layout close to the original. Word keeps text and tables, but line breaks and page count change.', 'PowerPoint keeps text and table values only; slide design is lost.', 'Older DOC, XLS and PPT files are not supported.'] },
    faq: [
      { q: both('원본과 똑같이 나와야 하는 문서는 어떻게 하나요?', 'What if it must look identical?'), a: both('Word나 PowerPoint가 있다면 그 프로그램의 PDF 저장 기능이 더 정확합니다. 두잇고는 프로그램이 없을 때 내용을 전달하는 용도로 쓰세요.', 'If you have Word or PowerPoint, their own Save as PDF is more accurate. Use DOITGO when you do not have them and need to pass on the content.') },
      local,
    ],
  },
  {
    slug: 'pdf-to-word', app: '/app/convert?to=docx',
    name: both('PDF → Word·Excel·한글', 'PDF to Word, Excel or HWP'),
    title: both('PDF를 Word·Excel·한글 문서로 변환', 'Convert PDF to Word, Excel or HWP'),
    description: both('PDF의 글과 표를 DOCX로, 표의 값을 XLSX로 옮기거나 HWPX·HWP로 바꿉니다. 옮긴 뒤 원본 글자가 얼마나 들어갔는지 비율로 보여 줍니다.', 'Move text and tables from a PDF to DOCX, table values to XLSX, or convert to HWPX or HWP. The result shows what share of the original text was carried over.'),
    steps: { ko: ['‘파일 변환’에 PDF를 추가합니다.', '바꿀 형식을 고릅니다: DOCX, XLSX, HWPX, HWP, TXT.', '변환하고 안내를 읽습니다.', '결과를 해당 프로그램에서 열어 표와 줄바꿈을 다듬습니다.'], en: ['Add a PDF in Convert.', 'Choose DOCX, XLSX, HWPX, HWP or TXT.', 'Convert and read the notes.', 'Open the result and tidy up tables and line breaks.'] },
    limits: { ko: ['Word로는 글과 표 구조를 옮기며 원본과 같은 디자인은 아닙니다.', 'Excel로는 글과 표의 값만 옮깁니다.', '스캔한 PDF는 먼저 문자 인식을 실행하세요.'], en: ['Word output keeps text and table structure, not the exact design.', 'Excel output keeps text and table values only.', 'Run OCR first for scanned PDFs.'] },
    faq: [
      { q: both('오타 하나만 고치면 되는데 변환해야 하나요?', 'I only need to fix one typo. Do I need to convert?'), a: both('아니요. PDF 글자 수정에서 그 줄만 고치는 편이 배치가 덜 바뀝니다.', 'No. Edit PDF text changes just that line and disturbs the layout less.') },
      local,
    ],
  },
  {
    slug: 'job-application', app: '/app/apply',
    name: both('입사지원서 만들기', 'Job application builder'),
    title: both('입사지원서 PDF 만들기', 'Build a job application PDF'),
    description: both('인적 사항, 학력, 경력, 자격, 자기소개를 입력하면 표가 정리된 입사지원서 PDF를 만듭니다. 저장한 서명을 넣고 제출 전 점검까지 이어서 합니다.', 'Enter personal details, education, work history, certificates and a cover letter to get a neatly laid out application PDF. Add a saved signature and run a check before you send it.'),
    steps: { ko: ['‘입사지원서’를 열고 지원 회사와 직무를 적습니다.', '학력, 경력, 자격과 자기소개를 단계별로 입력합니다. 오른쪽에 실제 PDF가 보입니다.', '날짜와 서명을 넣고 확인란에 표시합니다.', 'PDF를 만든 뒤 ‘제출 전 검증’으로 빠진 항목을 확인합니다.'], en: ['Open Job application and enter the company and role.', 'Fill in education, experience, certificates and the cover letter step by step; the real PDF shows beside it.', 'Add the date, signature and confirmation.', 'Create the PDF and run Pre-submit check.'] },
    limits: { ko: ['두잇고의 표준 양식 한 가지입니다. 회사나 기관이 정한 양식이 있으면 그 파일을 직접 채우세요.', '자기소개서를 대신 써 주는 기능은 없습니다.'], en: ['There is one standard layout. If the employer provides a form, fill in that file instead.', 'It does not write your cover letter for you.'] },
    faq: [
      { q: both('쓰던 내용이 사라지지 않나요?', 'Will I lose what I typed?'), a: both('입력 내용은 이 브라우저에 임시 저장됩니다. 공용 컴퓨터라면 다 쓴 뒤 설정에서 지우세요.', 'It is autosaved in this browser. On a shared computer, delete it from Settings when you finish.') },
      local,
    ],
  },
  {
    slug: 'format-document', app: '/app/format',
    name: both('공문서·보고서 서식', 'Letter and report formatting'),
    title: both('글을 붙여 넣어 공문서·보고서 서식 PDF 만들기', 'Turn plain text into a formatted letter or report PDF'),
    description: both('제목과 본문을 간단한 기호로 적으면 공문서, 보고서, 일반 문서 서식에 맞춰 번호와 여백을 정리한 새 PDF를 만듭니다.', 'Write headings and text with simple marks and get a new PDF with numbering and spacing set for an official letter, report or plain document.'),
    steps: { ko: ['‘문서 서식’에 글을 붙여 넣습니다.', '제목 앞에 #, 소제목 앞에 ##을 붙입니다.', '공문서, 보고서, 일반 문서 중에서 고릅니다.', '오른쪽 미리보기를 보며 글자 크기를 정하고 저장합니다.'], en: ['Paste your text into Formatter.', 'Put # before the title and ## before headings.', 'Choose Official letter, Report or Plain.', 'Adjust the size while watching the preview, then save.'] },
    limits: { ko: ['기존 파일을 고치는 도구가 아니라 새 PDF를 만드는 도구입니다.', '기관마다 다른 세부 작성 기준까지 맞춰 주지는 않습니다.'], en: ['It creates a new PDF; it does not edit existing files.', 'It does not cover every organization’s own style rules.'] },
    faq: [
      { q: both('번호는 어떻게 붙나요?', 'How is numbering applied?'), a: both('공문서는 1., 가. 순서로, 보고서는 I., 1. 순서로 붙습니다. 일반 문서는 번호 없이 정리합니다.', 'Official letters use 1. then 가.; reports use I. then 1.; plain documents have no numbers.') },
      local,
    ],
  },
  {
    slug: 'check-before-submit', app: '/app/validate',
    name: both('제출 전 점검', 'Pre-submit check'),
    title: both('PDF 제출 전 점검: 빠진 항목, 서명, 개인정보', 'Check a PDF before submitting: gaps, signature, personal data'),
    description: both('PDF에서 빈 항목, 미완성 표시, 개인정보 노출, 서명 여부를 자동으로 살펴보고, 사람이 봐야 하는 항목은 확인 목록으로 나눠 보여 줍니다.', 'Looks for missing items, unfinished placeholders, exposed personal data and a signature in a PDF, and lists what a person still needs to check.'),
    steps: { ko: ['‘제출 전 검증’을 열고 PDF를 고릅니다.', '자동 검사 결과에서 수정할 항목을 확인합니다.', '직접 확인 목록을 하나씩 표시합니다.', '필요하면 검증 리포트를 PDF로 저장합니다.'], en: ['Open Pre-submit check and choose a PDF.', 'Review the items it flags.', 'Tick off the manual checklist.', 'Save the report as a PDF if you need it.'] },
    limits: { ko: ['내용이 맞는지, 자격 요건을 채웠는지는 판단하지 않습니다.', '실제 접수나 법적 검토를 대신하지 않습니다.'], en: ['It does not judge whether the content is correct or you meet the requirements.', 'It does not replace the actual submission or legal review.'] },
    faq: [
      { q: both('블라인드 채용 서류도 확인할 수 있나요?', 'Can it help with anonymous hiring rules?'), a: both('개인정보로 보이는 표기를 찾아 주지만, 학교명이나 출신지처럼 공고마다 다른 금지 항목은 공고문을 보고 직접 확인해야 합니다.', 'It points out likely personal data, but items banned by a specific notice, such as school names, must be checked against that notice yourself.') },
      local,
    ],
  },
]
