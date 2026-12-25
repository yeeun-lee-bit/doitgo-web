"""비식별 합성 테스트 문서를 만듭니다. 이름·번호·금액은 모두 지어낸 값입니다.
실행: python3 tests/make_fixtures.py   (reportlab, pikepdf, pillow, numpy, python-docx, openpyxl, python-pptx, LibreOffice, poppler 필요)"""
import io, os, random, subprocess, sys
import numpy as np, pikepdf
from PIL import Image
from pikepdf import Name, Dictionary, Array, String
from reportlab.pdfgen import canvas
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader

ROOT = os.path.dirname(os.path.abspath(__file__)); OUT = f'{ROOT}/fixtures'; FONT = f'{ROOT}/../public/fonts'
random.seed(7); np.random.seed(7)
for name, file in [('M', 'NanumMyeongjo-Regular'), ('MB', 'NanumMyeongjo-Bold'), ('P', 'Pretendard-Regular'), ('PB', 'Pretendard-Bold'), ('C', 'NotoSansSC-Fallback')]:
    pdfmetrics.registerFont(TTFont(name, f'{FONT}/{file}.ttf'))
W, H = A4

def application(path):
    c = canvas.Canvas(path, pagesize=A4); c.setTitle('입사지원서'); c.setAuthor('합성기관 인사팀')
    c.setFont('MB', 22); c.drawCentredString(W/2, H-60, '입 사 지 원 서')
    data = [['사진', '성명', '(한글)', '', '생년월일', ''], ['', '', '(영문)', '', '성별', '□ 남  □ 여'],
            ['', '주소', '', '', '', ''], ['', '연락처', '휴대전화', '', '이메일', ''],
            ['학력', '기간', '학교명', '전공', '학점', '비고'], ['', '2018.03 ~ 2022.02', '합성대학교', '문서공학', '3.8 / 4.5', '졸업'], ['', '', '', '', '', ''],
            ['경력', '기간', '근무처', '직위', '담당업무', '퇴사사유'], ['', '2022.03 ~ 2024.12', '합성복지센터', '사원', '행정 보조', '계약만료'], ['', '', '', '', '', ''],
            ['자격', '취득일', '자격증명', '', '발급기관', ''], ['', '2021.06.15', '컴퓨터활용능력 1급', '', '대한상공회의소', '']]
    t = Table(data, colWidths=[62, 92, 92, 82, 82, 82], rowHeights=[30]*12)
    t.setStyle(TableStyle([('FONT', (0,0), (-1,-1), 'M', 9.5), ('GRID', (0,0), (-1,-1), .6, colors.black), ('ALIGN', (0,0), (-1,-1), 'CENTER'), ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('SPAN', (0,0), (0,3)), ('SPAN', (1,0), (1,1)), ('SPAN', (2,2), (5,2)), ('SPAN', (0,4), (0,6)), ('SPAN', (0,7), (0,9)), ('SPAN', (0,10), (0,11)), ('SPAN', (2,10), (3,10)), ('SPAN', (4,10), (5,10)), ('SPAN', (2,11), (3,11)), ('SPAN', (4,11), (5,11)),
        ('BACKGROUND', (0,4), (-1,4), colors.HexColor('#ececec')), ('BACKGROUND', (0,7), (-1,7), colors.HexColor('#ececec')), ('BACKGROUND', (0,10), (-1,10), colors.HexColor('#ececec'))]))
    t.wrapOn(c, W, H); t.drawOn(c, (W-492)/2, H-90-360)
    c.setFont('M', 11); c.drawCentredString(W/2, 250, '위 기재 내용은 사실과 다름이 없음을 확인합니다.'); c.drawCentredString(W/2, 222, '2026년    월    일')
    c.drawRightString(W-90, 190, '지원자 :                         (서명)')
    c.setFont('M', 9)
    for i, s in enumerate(['개인정보 수집·이용에 동의합니다.  □ 동의  □ 미동의', '제3자 제공에 동의합니다.  □ 동의  □ 미동의']): c.drawString(62, 140-i*18, s)
    c.showPage(); c.setFont('MB', 16); c.drawString(52, H-70, '자기소개서'); c.setFont('M', 10.5)
    for i in range(22): c.drawString(52, H-104-i*20, f'{i+1}. 문서의 여백과 줄 간격, 글자 모양이 그대로 유지되는지 확인하는 합성 문장입니다.')
    c.save()

def statement(path, title, head, rows, widths):
    st = ParagraphStyle('t', fontName='PB', fontSize=16, leading=22)
    small = ParagraphStyle('s', fontName='P', fontSize=9, leading=14)
    t = Table([head]+rows, colWidths=widths, repeatRows=1)
    t.setStyle(TableStyle([('FONT', (0,0), (-1,-1), 'P', 8.2), ('FONT', (0,0), (-1,0), 'PB', 8.4), ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#e6ebf2')), ('LINEBELOW', (0,0), (-1,-1), .35, colors.HexColor('#b9c0ca')), ('ALIGN', (2,1), (-2,-1), 'RIGHT')]))
    SimpleDocTemplate(path, pagesize=A4, leftMargin=40, rightMargin=40, topMargin=46, bottomMargin=46, title=title).build([Paragraph(title, st), Paragraph('예금주: 홍길동(가명)   계좌: 000-0000-0000-00   조회기간: 2026.09.01 ~ 2026.11.30', small), Spacer(1, 10), t])

def money(n): return f'{n:,}'
bank = []; bal = 3_250_000
for i in range(96):
    out = random.choice([0, 4500, 12800, 55000, 330000]); inn = 0 if out else random.choice([1_900_000, 25000]); bal += inn-out
    bank.append([f'2026-{9+i//34:02d}-{i%28+1:02d} {i%24:02d}:{i%60:02d}', random.choice(['체크카드', '자동이체', '인터넷뱅킹', 'ATM출금']), money(out), money(inn), money(bal), random.choice(['합성마트', '가상카페', '급여', '통신요금'])])
card = [[f'2026.11.{i%30+1:02d}', random.choice(['합성서점 본점', '가상편의점', '예시주유소']), money(random.randint(12, 900)*100), random.choice(['일시불', '3개월']), money(random.randint(0, 90)*100), '국내'] for i in range(44)]

def multilingual(path):
    c = canvas.Canvas(path, pagesize=A4); y = H-80
    for font, text in [('P', '한국어: 다람쥐 헌 쳇바퀴에 타고파. 뷁 쀍 믜'), ('P', 'English: The quick brown fox jumps over the lazy dog. fi fl'), ('C', '中文文字測試简体'), ('C', '日本語漢字'), ('P', 'ひらがな カタカナ'), ('P', '특수문자: ※ ★ ○ ● □ ■ → ← ㎡ ㎏ ℃ ① ② ⑩ € ₩ £'), ('P', 'Español: ¿Qué? ñ á é · Français: œuvre ç')]:
        c.setFont(font, 14); c.drawString(60, y, text); y -= 34
    c.save()

def rotated(path):
    b = io.BytesIO(); c = canvas.Canvas(b, pagesize=A4)
    for r in ['회전 0', '회전 90', '회전 180', '회전 270', '자르기 영역', '큰 단위', '뒤집힌 상자']:
        c.setFont('PB', 26); c.drawString(120, 600, r); c.rect(100, 200, 200, 120); c.setFont('P', 12); c.drawString(120, 260, '기준 상자 ABC 123'); c.showPage()
    c.save(); pdf = pikepdf.open(io.BytesIO(b.getvalue()))
    for i, r in enumerate([0, 90, 180, 270]): pdf.pages[i].Rotate = r
    pdf.pages[4].CropBox = Array([80, 150, 480, 700]); pdf.pages[4].Rotate = 90
    pdf.pages[5].obj.UserUnit = 2
    pdf.pages[6].obj.MediaBox = Array([595, 842, 0, 0]); pdf.pages[6].CropBox = Array([-20, -30, 640, 900])
    pdf.save(path)

def form(path):
    c = canvas.Canvas(path, pagesize=A4); c.setFont('PB', 18); c.drawString(60, H-70, '지원 신청서 (입력 가능한 양식)'); f = c.acroForm; c.setFont('P', 11)
    for i, (label, key) in enumerate([('성명', 'name'), ('주소', 'address'), ('메모', 'memo')]):
        y = H-130-i*50; c.drawString(60, y, label); f.textfield(name=key, x=140, y=y-8, width=320, height=24, borderWidth=1, fontSize=11, fontName='Helvetica', value='')
    c.drawString(60, 540, '동의'); f.checkbox(name='agree', x=140, y=534, size=18)
    c.drawString(60, 500, '구분')
    for i, v in enumerate(['new', 'career']): f.radio(name='kind', value=v, x=140+i*90, y=494, size=18, selected=False); c.drawString(164+i*90, 498, ['신입', '경력'][i])
    c.drawString(60, 460, '지역'); f.choice(name='region', value='Seoul', options=['Seoul', 'Gyeonggi', 'Busan'], x=140, y=450, width=140, height=22, fontSize=11)
    c.showPage(); c.setFont('P', 12); c.drawString(60, 700, '둘째 쪽 양식'); f.textfield(name='extra', x=60, y=640, width=300, height=24, fontSize=11, value='keep'); c.save()

def scan(src, path, noise=6):
    subprocess.run(['pdftoppm', '-r', '200', '-png', '-f', '1', '-l', '1', src, '/tmp/scan'], check=True)
    img = Image.open([f'/tmp/{x}' for x in sorted(os.listdir('/tmp')) if x.startswith('scan')][0]).convert('L').rotate(0.4, fillcolor=250, resample=Image.BICUBIC)
    a = np.clip(np.asarray(img).astype(np.int16)+np.random.normal(-4, noise, (img.height, img.width)), 0, 255).astype(np.uint8)
    b = io.BytesIO(); Image.fromarray(a).convert('RGB').save(b, 'JPEG', quality=80); c = canvas.Canvas(path, pagesize=A4); c.drawImage(ImageReader(io.BytesIO(b.getvalue())), 0, 0, W, H); c.save()

def unbalanced(path):
    b = io.BytesIO(); c = canvas.Canvas(b, pagesize=A4); c.setFont('P', 14); c.drawString(72, 700, '짝이 맞지 않는 그래픽 상태'); c.save()
    pdf = pikepdf.open(io.BytesIO(b.getvalue())); p = pdf.pages[0]; raw = p.Contents.read_bytes()
    p.Contents = Array([pdf.make_stream(b'q 0.5 0 0 0.5 100 100 cm q 50 50 300 300 re W n\n'), pdf.make_stream(raw)]); pdf.save(path)

def operators(path):
    """글자를 그리는 여러 명령(Tj TJ ' ")과 자간·단어 간격·장평을 섞은 문서"""
    pdf = pikepdf.new(); page = pdf.add_blank_page(page_size=(595, 842))
    page.Resources = Dictionary(Font=Dictionary(F1=Dictionary(Type=Name.Font, Subtype=Name.Type1, BaseFont=Name.Helvetica, Encoding=Name.WinAnsiEncoding)))
    page.Contents = pdf.make_stream(b"BT /F1 14 Tf 16 TL 72 700 Td (Invoice No. 1234) Tj T* [(Total) -300 (USD) -300 (99.50)] TJ (Next line) ' 2 0.5 (Spaced words here) \" 0 Tw 0 Tc 80 Tz 0 -40 Td (Narrow text) Tj 100 Tz ( and tail) Tj ET")
    pdf.save(path)

def signed(src, path):
    pdf = pikepdf.open(src); sig = pdf.make_indirect(Dictionary(Type=Name.Sig, Filter=Name('/Adobe.PPKLite'), SubFilter=Name('/adbe.pkcs7.detached'), ByteRange=Array([0, 10, 20, 30]), Contents=String(b'\0'*64)))
    w = pdf.make_indirect(Dictionary(Type=Name.Annot, Subtype=Name.Widget, FT=Name.Sig, T=String('sig1'), V=sig, Rect=Array([0, 0, 0, 0]), F=132, P=pdf.pages[0].obj))
    pdf.pages[0].Annots = pdf.make_indirect(Array([w])); pdf.Root.AcroForm = pdf.make_indirect(Dictionary(Fields=Array([w]), SigFlags=3)); pdf.save(path)

def office():
    from docx import Document; from docx.shared import Pt; from docx.enum.text import WD_ALIGN_PARAGRAPH
    d = Document(); d.styles['Normal'].font.name = 'NanumMyeongjo'
    p = d.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER; r = p.add_run('사업 계획서'); r.bold = True; r.font.size = Pt(20)
    p = d.add_paragraph('본문 문단입니다. '); p.add_run('굵은 글자').bold = True; p.add_run(' 와 English text, 특수문자 ※ ①.')
    t = d.add_table(4, 4); t.style = 'Table Grid'
    for i in range(4):
        for j in range(4): t.cell(i, j).text = f'{i+1}행 {j+1}열'
    a = t.cell(0, 0).merge(t.cell(0, 1)); a.text = '가로 병합'; a = t.cell(1, 3).merge(t.cell(3, 3)); a.text = '세로 병합'
    b = io.BytesIO(); Image.new('RGB', (120, 60), (40, 90, 160)).save(b, 'PNG'); b.seek(0); d.add_paragraph('그림 앞'); d.add_picture(b); d.add_paragraph('마지막 문단')
    d.save(f'{OUT}/plan.docx')
    from openpyxl import Workbook; from openpyxl.styles import Font
    wb = Workbook(); ws = wb.active; ws.title = '예산'; ws.append(['항목', '수량', '단가', '금액']); ws['A1'].font = Font(bold=True)
    for i, (n, q, u) in enumerate([('책상, 의자', 3, 120000), ('모니터 "27"', 2, 310000), ('0012', 1, 5000)]): ws.append([n, q, u, f'=B{i+2}*C{i+2}'])
    ws.merge_cells('A5:C5'); ws['A5'] = '합계'; ws['D5'] = '=SUM(D2:D4)'; ws2 = wb.create_sheet('둘째'); ws2.append(['날짜', '비고']); import datetime; ws2.append([datetime.date(2026, 12, 25), '성탄절']); wb.save(f'{OUT}/budget.xlsx')
    subprocess.run(['soffice', '--headless', '--convert-to', 'xlsx:Calc MS Excel 2007 XML', '--outdir', '/tmp', f'{OUT}/budget.xlsx'], check=True, capture_output=True); os.replace('/tmp/budget.xlsx', f'{OUT}/budget.xlsx')
    from pptx import Presentation
    pr = Presentation(); s = pr.slides.add_slide(pr.slide_layouts[1]); s.shapes.title.text = '발표 제목'; s.placeholders[1].text = '첫째 항목\n둘째 항목'; s = pr.slides.add_slide(pr.slide_layouts[5]); s.shapes.title.text = '둘째 슬라이드'
    from pptx.util import Inches; tb = s.shapes.add_table(2, 2, Inches(1), Inches(2), Inches(6), Inches(1)).table; tb.cell(0,0).text='구분'; tb.cell(0,1).text='값'; tb.cell(1,0).text='합계'; tb.cell(1,1).text='100'; pr.save(f'{OUT}/slides.pptx')
    subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', '--outdir', OUT, f'{OUT}/plan.docx'], check=True, capture_output=True); os.replace(f'{OUT}/plan.pdf', f'{OUT}/office-export.pdf')

def large(path, pages=300):
    a = [np.kron(np.random.randint(0, 255, (75, 100, 3), dtype=np.uint8), np.ones((16, 16, 1), dtype=np.uint8)) + np.random.randint(0, 12, (1200, 1600, 3), dtype=np.uint8) for _ in range(30)]
    imgs = []
    for x in a: b = io.BytesIO(); Image.fromarray(x).save(b, 'JPEG', quality=88); imgs.append(ImageReader(io.BytesIO(b.getvalue())))
    c = canvas.Canvas(path, pagesize=A4)
    for i in range(pages):
        c.setFont('P', 12); c.drawString(60, 790, f'{i+1}쪽 / 대용량 합성 문서'); c.drawImage(imgs[i % 30], 60, 380, 470, 380)
        for k in range(14): c.drawString(60, 340-k*20, f'{i+1}-{k+1} 줄: 메모리와 처리 시간을 재기 위한 본문')
        c.showPage()
    c.save()

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    application(f'{OUT}/application.pdf'); statement(f'{OUT}/bank-statement.pdf', '거래내역 조회서 (합성)', ['거래일시', '적요', '출금', '입금', '잔액', '내용'], bank, [92, 72, 78, 78, 88, 92])
    statement(f'{OUT}/card-statement.pdf', '카드 이용대금 명세서 (합성)', ['이용일', '가맹점', '이용금액', '구분', '수수료', '지역'], card, [70, 140, 80, 70, 70, 60])
    multilingual(f'{OUT}/multilingual.pdf'); rotated(f'{OUT}/rotated.pdf'); form(f'{OUT}/form.pdf'); scan(f'{OUT}/application.pdf', f'{OUT}/scan.pdf'); unbalanced(f'{OUT}/unbalanced.pdf'); operators(f'{OUT}/operators.pdf'); signed(f'{OUT}/multilingual.pdf', f'{OUT}/signed.pdf')
    with pikepdf.open(f'{OUT}/application.pdf') as p:
        p.save(f'{OUT}/encrypted-open.pdf', encryption=pikepdf.Encryption(user='open1234', owner='owner1234', R=6))
        p.save(f'{OUT}/encrypted-restricted.pdf', encryption=pikepdf.Encryption(user='', owner='owner1234', R=6, allow=pikepdf.Permissions(modify_other=False, modify_form=False, modify_annotation=False, extract=False)))
    raw = open(f'{OUT}/application.pdf', 'rb').read(); i = raw.rfind(b'startxref'); open(f'{OUT}/damaged-xref.pdf', 'wb').write(raw[:raw.rfind(b'xref', 0, i)]+b'xref\n0 1\nbroken\nstartxref\n99999999\n%%EOF')
    open(f'{OUT}/damaged-truncated.pdf', 'wb').write(raw[:700]); open(f'{OUT}/fake.pdf', 'wb').write(b'PK\x03\x04 this is not a pdf'*20); open(f'{OUT}/empty.pdf', 'wb').close()
    office()
    if '--large' in sys.argv: large('/tmp/doitgo-large.pdf')
    for f in sorted(os.listdir(OUT)): print(f, os.path.getsize(f'{OUT}/{f}'))
