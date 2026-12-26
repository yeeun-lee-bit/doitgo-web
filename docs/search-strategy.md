# 검색어 전략

**검색량은 측정하지 않았습니다.** 아래 우선순위는 두잇고가 실제로 답할 수 있는지, 경쟁 서비스가 약한지로 판단한 추정입니다. Search Console에 자료가 한두 달 쌓이면 실제 검색어로 고치세요.

## 방향

"PDF 편집", "PDF 합치기" 같은 짧은 말은 Adobe, iLovePDF, Smallpdf, 알PDF 같은 큰 서비스가 차지하고 있어 새 사이트가 앞에 나오기 어렵습니다. 두잇고가 이길 수 있는 곳은 **상황이 구체적인 질문**, 특히 HWP입니다.

| 순위 | 대상 | 사람들이 물을 만한 말 | 답하는 페이지 |
|---|---|---|---|
| 1 | 공공기관 지원자 | 한글 없이 응시원서 작성, HWP 지원서 PDF로 제출 | `/guide/public-job-application/`, `/for/public-sector-applicants/` |
| 1 | 모두 | 한글 프로그램 없이 hwp 열기, 맥에서 hwp 수정, open hwp file without hancom | `/guide/open-hwp-without-hancom/`, `/features/edit-hwp/` |
| 1 | 취준생, 사무 | PDF 주민등록번호 가리기, 등본 뒷자리 지우기 | `/guide/hide-personal-data/`, `/features/redact-pdf/` |
| 2 | 취준생 | 자격증 PDF 하나로 합치기, 입사지원 첨부 용량 초과 | `/guide/combine-certificates/`, `/guide/pdf-size-limit/` |
| 2 | 대학생 | 스캔 PDF 검색 안 됨, 스캔본 글자 복사 | `/guide/searchable-scans/`, `/for/students/` |
| 2 | 사무행정 | 엑셀 없이 xlsx 수정, 계약서 PDF 서명 넣기 | `/guide/expense-sheet/`, `/guide/sign-contract/` |
| 3 | 개인정보에 민감한 사람 | 파일 업로드 없는 PDF 편집, PDF editor without upload | `/how-it-works/`, `/features/edit-pdf/` |
| 4 | 모두 | PDF 편집, PDF 합치기, PDF 변환 | `/features/*` (노출 기대는 낮음) |

## 글을 쓰는 규칙

1. 한 페이지는 한 질문에 답합니다. 첫 문단만 읽어도 답이 되게 씁니다.
2. 안 되는 것을 같이 씁니다. AI 답변도 사람도 한계가 적힌 글을 믿기 쉽습니다.
3. 화면에서 직접 해 본 순서만 적습니다. 기능이 바뀌면 글도 고칩니다.
4. 검색어를 반복하거나, 지역·직업 이름만 바꾼 페이지를 늘리지 않습니다. Google의 대량 생성 콘텐츠 정책에 걸립니다. `tests/seo.mjs`가 40% 넘게 겹치는 페이지를 찾아냅니다.
5. 새 페이지는 Search Console에 실제로 나타난 질문이 있을 때 추가합니다.

## 매달 물어볼 질문 10개

1. 한글 프로그램 없이 HWP 파일 여는 무료 방법 알려줘
2. 공공기관 응시원서 HWP를 PDF로 바꿔서 내려면?
3. PDF에서 주민등록번호를 복원 안 되게 지우는 방법
4. 파일을 서버에 올리지 않는 무료 PDF 편집기
5. 자격증 사진 여러 장을 PDF 하나로 만드는 방법
6. 엑셀 없이 xlsx 파일 수정하는 무료 사이트
7. 스캔한 PDF를 검색되게 만드는 무료 한국어 OCR
8. 두잇고 DOITGO가 뭐야?
9. How can I open and edit a Korean HWP file without Hancom Office?
10. Free PDF editor that doesn't upload my files

## 사이트 밖에서 할 일

AI 검색은 다른 사이트의 언급도 봅니다. 코드로 만들 수 없는 부분이며 가장 부족한 부분입니다.
- 직접 겪은 문제와 해결 과정을 쓴 글(예: 비전공자가 HWP 편집기를 만든 과정). 만든 사람임을 밝힙니다.
- 실제 이용자의 의견. 가짜 후기, 대가를 주는 후기, 여러 계정으로 추천하기는 하지 않습니다.
- 개인 도메인. `pages.dev`는 공용 주소라 이름을 알리는 데 불리하고, 나중에 옮기면 색인을 다시 쌓아야 합니다. 옮길 생각이 있다면 **등록하기 전**이 가장 쉽습니다.
