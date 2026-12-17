"""Generate the production loader and matching preview from the legacy drawing."""
from pathlib import Path
import re
import xml.etree.ElementTree as ET
out = Path(__file__).resolve().parent
root = out.parents[2]
svg = re.search(r'<svg id="appLoaderLogo".*?</svg>', (out / 'loading.html').read_text(), re.S).group()
source = ET.fromstring((out / 'logo-reveal.svg').read_text())
paths = list(source.iter('{http://www.w3.org/2000/svg}path'))
def shape(i, color):
    p = paths[i]
    return f'<g transform="translate(0 1080) scale(1 -1)"><path fill="{color}" transform="{p.attrib["transform"]}" d="{p.attrib["d"]}"/></g>'
outer = 'M' + paths[0].attrib['d'].rsplit('M', 1)[1]
art = f'<g id="trial-final-art"><path fill="var(--trial-paper, transparent)" transform="translate(0 1080) scale(1 -1) {paths[0].attrib["transform"]}" d="{outer}"/>'
art += shape(0, '#ff94b5') + '<circle cx="539.117" cy="623.5197" r="130.475" fill="white" stroke="#ff82a9" stroke-width="17.236"/>' + shape(2, '#ff94b5') + shape(3, '#ff82a9') + '</g>'
outline = '<g class="trial-outlines" transform="translate(0 1080) scale(1 -1)">'
for i, p in enumerate(paths):
    outline += f'<path class="trial-outline" pathLength="1" style="--trial-delay:{i*.22}s" transform="{p.attrib["transform"]}" d="{p.attrib["d"]}"/>'
outline += '</g>'
styles = '''
#appLoaderLogo { --trial-paper:transparent; }
html[data-theme="dark"] #appLoaderLogo { --trial-paper:white; }
.trial-dark { display:none; }
html[data-theme="dark"] .trial-light { display:none; }
html[data-theme="dark"] .trial-dark { display:inline; }
.trial-outline { fill:none; stroke:#ff82a9; stroke-width:3.5; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:1; stroke-dashoffset:1; animation:trial-draw 2.4s cubic-bezier(.45,0,.25,1) var(--trial-delay) both; }
.trial-outlines { animation:trial-outline-hide .65s ease 3.15s both; }
.trial-dark-finished { opacity:0; animation:trial-fill 1s ease 2.85s both; }
#trial-settled { opacity:0; }
@keyframes trial-draw { to { stroke-dashoffset:0; } }
@keyframes trial-outline-hide { to { opacity:0; } }
@keyframes trial-fill { to { opacity:1; } }
@media(prefers-reduced-motion:reduce) {
  .trial-outline,.trial-outlines,.trial-dark-finished { animation:none; }
  .trial-outlines { opacity:0; }
  .trial-dark-finished { opacity:1; }
}
'''
svg = svg.replace('stroke-linecap:butt', 'stroke-linecap:round')
# End the two spire strokes inside the horizontal rim; a round cap extends
# half a stroke width beyond its endpoint. Keep the moving tip round.
svg = svg.replace('L438 535', 'L443 520').replace('L640 535', 'L635 520')
# Constrain the exterior only, retaining continuous drawing across future joins.
svg = svg.replace('<g class="loader-mark-drawn-emblem">', '<g class="loader-mark-drawn-emblem" clip-path="url(#outer-silhouette)">')
# A zero-length dashed stroke with round caps can otherwise show a dot before
# its delay has elapsed, especially at the top of the coin ring.
svg = svg.replace('@keyframes loader-mark-write { to { stroke-dashoffset:0; } }',
    '@keyframes loader-mark-write { 0% { stroke-dashoffset:1; opacity:0; } 3% { opacity:1; } 100% { stroke-dashoffset:0; opacity:1; } }')
svg = svg.replace('</style>', styles + '</style>', 1).replace('</defs>', art + '</defs>', 1)
head, drawing = svg.split('</defs>', 1)
drawing = drawing.rsplit('</svg>', 1)[0]
# Keep the long-wait shimmer above either theme's artwork until startup finishes.
drawing, waiting_light = drawing.split('<g mask="url(#finished-ink)">')
waiting_light = '<g mask="url(#finished-ink)">' + waiting_light
svg = head + '</defs><g id="trial-running"><g class="trial-light">' + drawing + '</g><g class="trial-dark">' + outline + '<g class="trial-dark-finished"><use href="#trial-final-art"/></g></g>' + waiting_light + '</g><g id="trial-settled"><use href="#trial-final-art"/></g></svg>'
html = (out / 'loading.html').read_text()
html = re.sub(r'<svg id="appLoaderLogo".*?</svg>', lambda _: svg, html, count=1, flags=re.S)
(root / 'web/partials/app-loader-logo.html').write_text(svg + '\n')
html = html.replace('<title>พรีวิวหน้าโหลด — Treasurer SGCU</title>', '<title>ทดลอง: ปลายมน / ดาร์กวาดกรอบ / จบแบบนุ่มนวล</title>')
html = html.replace('syncPauseButton();\n  loader.querySelector', '''syncPauseButton();
  loader.querySelectorAll('#trial-running,#trial-settled,.app-loader-title,.app-loader-version').forEach(el=>el.style.removeProperty('opacity'));
  loader.querySelector''')
html = html.replace('พรีวิวหน้าโหลด · จำลองข้อมูลพร้อมใน', 'ทดลองปลายมน / ดาร์กวาดกรอบ · ข้อมูลพร้อมใน')
(out / 'theme-trial.html').write_text(html)
print('Updated production loader and matching theme-trial.html preview.')
