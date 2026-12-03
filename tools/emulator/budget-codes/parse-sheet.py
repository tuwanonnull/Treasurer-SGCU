import sys, json
from html.parser import HTMLParser
class Table(HTMLParser):
    def __init__(self):
        super().__init__(); self.rows=[]; self.row=None; self.cell=None; self.depth=0; self.done=False; self.span=1
    def handle_starttag(self, tag, attrs):
        if tag=='table' and not self.done: self.depth+=1
        if not self.depth: return
        if tag=='tr': self.row=[]
        if tag=='td' and self.row is not None:
            self.cell=[]; self.span=max(1,int(dict(attrs).get('colspan','1')))
    def handle_data(self, value):
        if self.cell is not None: self.cell.append(value)
    def handle_endtag(self, tag):
        if not self.depth: return
        if tag=='td' and self.cell is not None:
            self.row.extend([''.join(self.cell).replace('\u200b','').strip()]*self.span); self.cell=None
        if tag=='tr' and self.row is not None:
            if self.row: self.rows.append(self.row)
            self.row=None
        if tag=='table':
            self.depth-=1
            if not self.depth: self.done=True
parser=Table(); parser.feed(sys.stdin.read()); print(json.dumps(parser.rows,ensure_ascii=False))
