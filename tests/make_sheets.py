"""Excel 시험 문서(합성). 실행: python3 tests/make_sheets.py"""
import datetime, io, os
from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.comments import Comment
from openpyxl.formatting.rule import CellIsRule, ColorScaleRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.workbook.defined_name import DefinedName
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.worksheet.pagebreak import Break
OUT = 'tests/fixtures'
thin, medium = Side(style='thin'), Side(style='medium')
wb = Workbook(); ws = wb.active; ws.title = '정산서'
ws['A1'] = '2026년 사업비 정산서 (합성)'; ws.merge_cells('A1:F1'); ws['A1'].font = Font(name='맑은 고딕', size=16, bold=True); ws['A1'].alignment = Alignment(horizontal='center', vertical='center'); ws.row_dimensions[1].height = 34
for c, h in enumerate(['번호', '집행일', '항목', '수량', '단가', '금액'], 1):
    x = ws.cell(3, c, h); x.font = Font(bold=True, color='FFFFFF'); x.fill = PatternFill('solid', fgColor='1F4E78'); x.alignment = Alignment(horizontal='center'); x.border = Border(thin, thin, medium, medium)
items = [('사무용품', 3, 12000), ('강사료', 1, 300000), ('다과비', 20, 1500), ('사무용품', 3, 12000), ('인쇄비', 100, 80), ('임차료', 1, 250000), ('교통비', 4, 1450), ('강사료', 2, 300000)]
for i, (n, q, p) in enumerate(items):
    r = 4 + i
    for c, v in enumerate([f'{i+1:03d}', datetime.date(2026, 3, 2 + i * 3), n, q, p, f'=D{r}*E{r}'], 1):
        x = ws.cell(r, c, v); x.border = Border(thin, thin, thin, thin)
    ws.cell(r, 2).number_format = 'yyyy-mm-dd'; ws.cell(r, 5).number_format = '#,##0'; ws.cell(r, 6).number_format = '#,##0"원"'
ws['A12'] = '합계'; ws.merge_cells('A12:E12'); ws['F12'] = '=SUM(F4:F11)'; ws['F12'].number_format = '₩#,##0;[Red]-₩#,##0'; ws['F12'].font = Font(bold=True)
ws['A13'] = '평균 단가'; ws['F13'] = '=ROUND(AVERAGE(E4:E11),1)'; ws['A14'] = '강사료 합'; ws['F14'] = '=SUMIF(C4:C11,"강사료",F4:F11)'; ws['A15'] = '가장 큰 항목'; ws['F15'] = '=INDEX(C4:C11,MATCH(MAX(F4:F11),F4:F11,0))'; ws['A16'] = '부가세'; ws['F16'] = '=F12*세율'; ws['A17'] = '비고: 여러 줄\n내용입니다'; ws['A17'].alignment = Alignment(wrap_text=True, vertical='top'); ws.merge_cells('A17:F18')
ws['A20'] = '상세 보기'; ws['A20'].hyperlink = '#요약!A1'
wb.defined_names['세율'] = DefinedName('세율', attr_text="요약!$B$1")
for c, w in zip('ABCDEF', [8, 13, 22, 8, 12, 16]): ws.column_dimensions[c].width = w
ws.conditional_formatting.add('F4:F11', CellIsRule(operator='greaterThan', formula=['200000'], fill=PatternFill('solid', bgColor='FFC7CE'))); ws.conditional_formatting.add('D4:D11', ColorScaleRule(start_type='min', start_color='FFFFFF', end_type='max', end_color='63BE7B'))
dv = DataValidation(type='list', formula1='"사무용품,강사료,다과비,인쇄비,임차료,교통비"', allow_blank=True); dv.add('C4:C11'); ws.add_data_validation(dv)
ws.freeze_panes = 'A4'; ws.print_area = 'A1:F18'; ws.print_title_rows = '3:3'; ws.page_setup.orientation = 'landscape'; ws.page_setup.paperSize = 9; ws.page_setup.fitToWidth = 1; ws.page_setup.fitToHeight = 0; ws.sheet_properties.pageSetUpPr.fitToPage = True
ws.page_margins.left = 0.5; ws.page_margins.right = 0.5; ws.oddHeader.center.text = '정산서'; ws.oddFooter.center.text = '&P / &N'; ws.row_breaks.append(Break(id=12)); ws.print_options.horizontalCentered = True
ch = BarChart(); ch.add_data(Reference(ws, min_col=6, min_row=3, max_row=11), titles_from_data=True); ch.set_categories(Reference(ws, min_col=3, min_row=4, max_row=11)); ws.add_chart(ch, 'H3')
s2 = wb.create_sheet('요약'); s2['A1'] = '세율'; s2['B1'] = 0.1; s2['B1'].number_format = '0%'; s2['A2'] = '총액'; s2['B2'] = "=정산서!F12"; s2['A3'] = '세 번째 항목'; s2['B3'] = "=정산서!$C$6"; s2['A4'] = '건수'; s2['B4'] = "=COUNTA(정산서!A4:A11)"; s2['A5'] = '메모'; s2['A5'].comment = Comment('확인 필요', '작성자')
s3 = wb.create_sheet('명단')
for row in [['사번', '이름', '부서'], ['0012', '김하나', '총무'], ['0007', '이두리', '기획'], ['0031', '박세찬', '총무'], ['0012', '김하나', '총무'], ['0100', '최넷별', '회계']]: s3.append(row)
wb.save('/tmp/settlement.xlsx')
os.system('cd /tmp && rm -rf lo && soffice --headless --convert-to xlsx:"Calc MS Excel 2007 XML" --outdir lo settlement.xlsx >/dev/null 2>&1')
os.replace('/tmp/settlement.xlsx', f'{OUT}/settlement.xlsx'); os.replace('/tmp/lo/settlement.xlsx', f'{OUT}/settlement-calc.xlsx')
wb = Workbook(); w = wb.active; w.title = '추가'; [w.append(r) for r in [['사번', '연락처', '이름', '입사일'], ['0007', '010-1234-5678', '이두리', datetime.date(2024, 5, 1)], ['0031', '010-2222-3333', '박세찬', datetime.date(2023, 1, 15)], ['0999', '010-9999-0000', '없는이', datetime.date(2022, 2, 2)]]]; wb.save(f'{OUT}/contacts.xlsx')
