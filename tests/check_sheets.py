"""Excel 엔진이 만든 파일을 다른 프로그램(openpyxl, LibreOffice)으로 다시 확인합니다. 먼저 node tests/sheet.mjs"""
import csv, glob, os, re, shutil, subprocess, sys, zipfile
from openpyxl import load_workbook
D = 'tests/output/sheet'; T = '/tmp/sheetcheck'; shutil.rmtree(T, ignore_errors=True); os.makedirs(T)
bad = 0
def ok(name, value, extra=''):
    global bad; bad += not value; print('통과' if value else '실패', '', name, extra)
files = sorted(glob.glob(f'{D}/*.xlsx'))
for f in files:
    load_workbook(f)
    z = zipfile.ZipFile(f); names = set(z.namelist()); types = z.read('[Content_Types].xml').decode()
    dead = [p for p in re.findall(r'PartName="/([^"]+)"', types) if p not in names]
    links = [(r, t) for r in names if r.endswith('.rels') for t, m in re.findall(r'Target="([^"]+)"(?: TargetMode="(External)")?', z.read(r).decode()) if not m and not t.startswith('#') and os.path.normpath(os.path.join(os.path.dirname(r).replace('_rels', ''), t) if not t.startswith('/') else t[1:]) not in names]
    ok(f'{os.path.basename(f)} 묶음 연결', not dead and not [l for l in links if 'External' not in str(l)], f'{dead} {links}' if dead or links else '')
subprocess.run(['soffice', '--headless', '--convert-to', 'xlsx:Calc MS Excel 2007 XML', '--outdir', T, *files], capture_output=True, timeout=300)
for f in files: ok(f'{os.path.basename(f)} LibreOffice에서 열림', os.path.exists(f'{T}/{os.path.basename(f)}'))
for k in ['settlement.xlsx', 'settlement-calc.xlsx']:
    # LibreOffice가 처음부터 다시 계산한 값과 우리가 적은 값을 견줍니다.
    for kind in ['edit', 'sort', 'structure', 'sheets', 'combine']:
        a = load_workbook(f'{D}/{kind}-{k}', data_only=True); b = load_workbook(f'{T}/{kind}-{k}', data_only=True); fm = load_workbook(f'{D}/{kind}-{k}'); diff = []
        n = 0
        for s in a.sheetnames:
            for row in fm[s].iter_rows():
                for c in row:
                    if isinstance(c.value, str) and c.value.startswith('='):
                        n += 1; x, y = a[s][c.coordinate].value, b[s][c.coordinate].value
                        if x is not None and not (x == y or (isinstance(x, (int, float)) and isinstance(y, (int, float)) and abs(x - y) < 1e-6)): diff.append((s, c.coordinate, c.value, x, y))
        ok(f'{kind}-{k} 계산값이 LibreOffice와 같음', not diff, f'수식 {n}개 {diff[:3] if diff else ""}')
    w = load_workbook(f'{D}/structure-{k}'); s = w['정산서']
    ok(f'structure-{k} 서식·조건·유효성·차트', [str(r.sqref) for r in s.conditional_formatting] and 'G4:G13' in [str(r.sqref) for r in s.conditional_formatting] and str(s.data_validations.dataValidation[0].sqref) == 'C4:C13' and len(s._charts) == 1 and s.freeze_panes == 'A4' and s.print_title_rows in ('3:3', '$3:$3'), f'{[str(r.sqref) for r in s.conditional_formatting]} 차트 {s._charts[0].series[0].val.numRef.f}')
    ok(f'structure-{k} 차트 범위', s._charts[0].series[0].val.numRef.f.replace("'", '').replace('$', '') == '정산서!G4:G13')
    s = load_workbook(f'{D}/filter-{k}')['정산서']; ok(f'filter-{k}', s.auto_filter.ref == 'A3:F11' and sum(bool(s.row_dimensions[r].hidden) for r in range(4, 12)) == 6)
    s = load_workbook(f'{D}/setup-{k}')['정산서']; ok(f'setup-{k} 인쇄 설정', s.print_area.replace("'정산서'!", '').replace('정산서!', '') == '$A$1:$F$12' and s.page_setup.orientation == 'portrait' and s.print_title_rows in ('1:3', '$1:$3'), s.print_area)
    rows = list(csv.reader(open(f'{D}/csv-{k}.csv', encoding='utf-8-sig'))); ok(f'csv-{k}', rows[3][0] == '001' and rows[11][5] == '₩1,265,800', rows[3])
a, b = load_workbook(f'{D}/functions.xlsx', data_only=True).active, load_workbook(f'{T}/functions.xlsx', data_only=True).active
fm = load_workbook(f'{D}/functions.xlsx').active
diff = [(fm.cell(r, 6).value, a.cell(r, 6).value, b.cell(r, 6).value) for r in range(21, 70) if a.cell(r, 6).value is not None and not ('XLOOKUP' in str(fm.cell(r, 6).value) and b.cell(r, 6).value == '#NAME?') and not (a.cell(r, 6).value == b.cell(r, 6).value or (isinstance(b.cell(r, 6).value, (int, float)) and abs(a.cell(r, 6).value - b.cell(r, 6).value) < 1e-9))]
# XLOOKUP은 LibreOffice 24.8부터 있어, 그보다 오래된 판에서는 견줄 수 없습니다.
ok('functions.xlsx 함수 결과가 LibreOffice와 같음', not diff, diff)
print('\n모두 통과' if not bad else f'\n실패 {bad}건'); sys.exit(bool(bad))
