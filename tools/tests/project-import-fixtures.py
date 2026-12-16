"""Generate synthetic CSV/XLSX files; no real project data or external packages."""
import csv
import sys
from pathlib import Path
from xml.sax.saxutils import escape
from zipfile import ZipFile, ZIP_DEFLATED

target = Path(sys.argv[1])
target.mkdir(parents=True, exist_ok=True)
columns = list('BCDEFGHIJKLMNO')
suffix = sys.argv[2] if len(sys.argv) > 2 else ''
with (target / 'projects.csv').open('w', encoding='utf-8-sig', newline='') as f:
    writer = csv.writer(f)
    writer.writerow(columns)
    for i in range(100):
        writer.writerow([f'CSV-{i:03}{suffix}', f'โครงการทดสอบ, {i}', '', 'ชมรม', 'กีฬา', '', 'อนุมัติโครงการ', 'สามัญ', '1', '2', '16/12/2569', '31/12/2569', 'กองทุน', '1,250.50'])

ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
def cell(ref, text):
    return f'<c r="{ref}" t="inlineStr"><is><t>{escape(text)}</t></is></c>'
headers = ''.join(cell(f'{c}1', c) for c in 'ABCDEFGHIJKLMNO')
data = ''.join(cell(f'{c}2', v) for c, v in {
    'A': '1', 'C': 'โครงการ Excel', 'D': 'เอกสาร', 'E': 'ชมรม', 'F': 'กีฬา', 'G': '',
    'H': 'อนุมัติโครงการ', 'I': 'สามัญ', 'J': '1', 'K': '1', 'M': '31/12/2569', 'N': 'กองทุน'
}.items())
data += '<c r="B2" t="s"><v>0</v></c><c r="L2"><v>46372</v></c><c r="O2"><f>625*2</f><v>1250</v></c>'
files = {
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/></Types>',
    '_rels/.rels': f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': f'<workbook xmlns="{ns}" xmlns:r="{rel}"><sheets><sheet name="คำแนะนำ" sheetId="1" r:id="rId1"/><sheet name="โครงการ" sheetId="2" r:id="rId2"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="{rel}/worksheet" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
    'xl/sharedStrings.xml': f'<sst xmlns="{ns}"><si><t>0001-XLSX{escape(suffix)}</t></si></sst>',
    'xl/worksheets/sheet1.xml': f'<worksheet xmlns="{ns}"><sheetData><row r="1">{cell("A1", "เลือกชีตโครงการ")}</row></sheetData></worksheet>',
    'xl/worksheets/sheet2.xml': f'<worksheet xmlns="{ns}" xmlns:r="{rel}"><sheetData><row r="1">{headers}</row><row r="2">{data}</row></sheetData><hyperlinks><hyperlink ref="D2" r:id="link"/></hyperlinks></worksheet>',
    'xl/worksheets/_rels/sheet2.xml.rels': f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="link" Type="{rel}/hyperlink" Target="https://example.com/project" TargetMode="External"/></Relationships>'
}
with ZipFile(target / 'projects.xlsx', 'w', ZIP_DEFLATED) as archive:
    for name, content in files.items():
        archive.writestr(name, content)
