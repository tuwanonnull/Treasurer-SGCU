"""Rebuild the layered reveal from the original extracted Illustrator paths."""
from pathlib import Path
import re
import xml.etree.ElementTree as ET

out = Path(__file__).resolve().parent
original = (out / 'logo-reveal.svg').read_text()
href = re.search(r'href="([^"]+)"', original)[1]
paths = list(ET.fromstring(original).iter('{http://www.w3.org/2000/svg}path'))
# Clip only the external silhouette, never holes reserved for future strokes.
outer_contour = 'M' + paths[0].attrib['d'].rsplit('M', 1)[1]

def shape(index, color):
    p = paths[index]
    return f'<g transform="translate(0 1080) scale(1 -1)"><path fill="{color}" transform="{p.attrib["transform"]}" d="{p.attrib["d"]}"/></g>'

def pen(d, width, delay, duration):
    return f'<path class="pen" pathLength="1" stroke-width="{width}" style="--delay:{delay}s;--duration:{duration}s" d="{d}"/>'

star = ''.join([
    pen('M539.117 74 L539.117 140 L438 535', 46, .15, .95),
    pen('M539.117 74 L539.117 140 L640 535', 46, .42, .95),
    pen('M539.117 155 L539.117 748', 37, .82, .95),
    pen('M539 518 C444 512 344 547 277 594 C340 650 432 680 539 680', 49, 1.18, 1.1),
    pen('M539 518 C634 512 734 547 801 594 C738 650 646 680 539 680', 49, 1.4, 1.1),
    pen('M281 596 L797 596', 40, 1.75, .75),
    pen('M539 617 C488 641 448 663 428 688 C394 734 385 775 389 808 L539.117 742', 66, 2.05, .9),
    pen('M539 617 C590 641 630 663 650 688 C684 734 693 775 689 808 L539.117 742', 66, 2.3, .9),
])
s_mark = pen('M579 578 C572 540 494 542 494 584 C494 613 583 606 583 648 C583 693 505 700 494 662', 60, 3.85, .9)
bar = pen('M539.117 535 L539.117 720.3', 23, 4.4, .5)
word = pen('M270 890 L810 890', 100, 4.85, .95)
ink = re.sub(r'stroke-width="[^"]+"', 'stroke-width="34.845"', star).replace('class="pen"', 'class="ink"')
ink_paths = re.findall(r'<path\b[^>]+/>', ink)
# Constrain the finished spire tip, while leaving moving stroke ends unclipped.
ink = '<g clip-path="url(#outer-silhouette)">' + ''.join(ink_paths[:2]) + '</g>' + ''.join(ink_paths[2:])
css = '''
svg { shape-rendering:geometricPrecision; }
.pen,.ink { fill:none; stroke:white; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:1; stroke-dashoffset:1; animation:write var(--duration) cubic-bezier(.35,0,.3,1) var(--delay) both; }
.ink { stroke:#ff94b5; stroke-linecap:butt; stroke-linejoin:miter; stroke-miterlimit:4; }
.exact-emblem { opacity:0; animation:paper .35s ease 3.18s both; }
.drawn-emblem { animation:retire .35s ease 3.18s both; }
@keyframes retire { to { opacity:0; } }
.ring { fill:none; stroke:#ff82a9; stroke-width:17.236; stroke-linecap:butt; stroke-dasharray:1; stroke-dashoffset:1; animation:write 1.05s cubic-bezier(.35,0,.3,1) 3.05s both; }
.coin-paper { opacity:0; animation:paper .65s ease 3s both; }
@keyframes write { to { stroke-dashoffset:0; } }
@keyframes paper { to { opacity:1; } }
@media(prefers-reduced-motion:reduce) { .pen,.ink,.ring,.coin-paper,.exact-emblem,.drawn-emblem { animation:none; } .pen,.ink,.ring { stroke-dashoffset:0; } .coin-paper,.exact-emblem { opacity:1; } .drawn-emblem { opacity:0; } }
'''
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="220 40 640 930" role="img" aria-labelledby="smooth-title">
<title id="smooth-title">Treasurer SGCU — เส้นต่อเนื่อง</title>
<style>{css}</style>
<defs>
<image id="art" width="1080" height="1080" href="{href}"/>
<clipPath id="outer-silhouette"><path transform="translate(0 1080) scale(1 -1) {paths[0].attrib['transform']}" d="{outer_contour}"/></clipPath>
<mask id="s-write" maskUnits="userSpaceOnUse" x="415" y="500" width="250" height="250">{s_mark}</mask>
<mask id="bar-write" maskUnits="userSpaceOnUse" x="415" y="500" width="250" height="250">{bar}</mask>
<mask id="word-write" maskUnits="userSpaceOnUse" x="220" y="840" width="640" height="130">{word}</mask>
<clipPath id="word-region"><rect x="220" y="840" width="640" height="130"/></clipPath>
</defs>
<!-- Complete vector layers; no future-stroke cutouts in the underlying artwork. -->
<g id="emblem-layer"><g class="drawn-emblem">{ink}</g><g class="exact-emblem">{shape(0, "#ff94b5")}</g></g>
<circle class="coin-paper" cx="539.117" cy="623.5197" r="130.475" fill="white"/>
<path class="ring" pathLength="1" d="M539.117 493.0447 A130.475 130.475 0 1 1 539.116 493.0447"/>
<g id="currency-layer" mask="url(#s-write)">{shape(2, '#ff94b5')}</g>
<g id="bar-layer" mask="url(#bar-write)">{shape(3, '#ff82a9')}</g>
<g clip-path="url(#word-region)"><use href="#art" mask="url(#word-write)"/></g>
</svg>'''
(out / 'logo-centerline.svg').write_text(svg)
html = (out / 'index.html').read_text()
html = re.sub(r'<svg\b.*?</svg>', lambda _: svg, html, flags=re.S)
html = html.replace('Logo Reveal', 'Smooth Stroke Reveal').replace('MOTION STUDY', 'MOTION STUDY 04 · SHARP CONTOURS')
html = html.replace('จากเส้น สู่โลโก้', 'วาดต่อเนื่อง เส้นต่อเส้น').replace('ค่อย ๆ วาดรูปทรง แล้วเผยสีชมพูของ Treasurer SGCU', 'แต่ละเส้นวาดได้เต็ม ก่อนเส้นถัดไปค่อย ๆ ซ้อนเข้ามา')
html = html.replace('<p class="note">', '<p><a href="centerline-v4.html" style="color:#8b7380">เทียบกับเวอร์ชันก่อนหน้า</a> · <a href="index.html" style="color:#8b7380">แบบวาดกรอบ</a></p><p class="note">')
(out / 'centerline.html').write_text(html)
print('Rebuilt layered animation; earlier versions preserved.')

# The startup screen already has its own title: ship only the vector emblem,
# avoiding the large embedded raster wordmark in the standalone study.
loader_svg = svg.replace('viewBox="220 40 640 930"', 'viewBox="220 40 640 810"')
loader_svg = re.sub(r'<image\b[^>]+/>', '', loader_svg)
loader_svg = re.sub(r'<mask id="word-write".*?</mask>', '', loader_svg, flags=re.S)
loader_svg = re.sub(r'<clipPath id="word-region".*?</clipPath>', '', loader_svg, flags=re.S)
loader_svg = re.sub(r'<g clip-path="url\(#word-region\)">.*?</g>', '', loader_svg, flags=re.S)
# A quiet highlight after the one-shot reveal, without restarting any strokes.
waiting_css = '''
.waiting-light { opacity:0; animation:waiting-light-pass 6s linear 8s infinite both; }
@keyframes waiting-light-pass {
  0% { transform:translateX(40px); opacity:0; }
  4% { opacity:.42; }
  26% { transform:translateX(1000px); opacity:.42; }
  27%,100% { transform:translateX(1000px); opacity:0; }
}
@media(prefers-reduced-motion:reduce) { .waiting-light { animation:none; opacity:0; } }
'''
waiting_defs = f'''
<linearGradient id="waiting-light-gradient">
  <stop offset="0" stop-color="white" stop-opacity="0"/>
  <stop offset=".5" stop-color="white" stop-opacity="1"/>
  <stop offset="1" stop-color="white" stop-opacity="0"/>
</linearGradient>
<mask id="finished-ink" maskUnits="userSpaceOnUse" x="220" y="40" width="640" height="810">
{shape(0, 'white')}
<circle cx="539.117" cy="623.5197" r="130.475" fill="black" stroke="white" stroke-width="17.236"/>
{shape(2, 'white')}{shape(3, 'white')}
</mask>
'''
loader_svg = loader_svg.replace('</style>', waiting_css + '</style>')
loader_svg = loader_svg.replace('</defs>', waiting_defs + '</defs>')
loader_svg = loader_svg.replace('</svg>', '<g mask="url(#finished-ink)"><rect class="waiting-light" x="0" y="40" width="160" height="810" fill="url(#waiting-light-gradient)"/></g></svg>')
loader_path = out.parents[2] / 'web/img/treasurer-loader.svg'
loader_path.write_text(loader_svg)
# Inline on the startup screen so its running timeline can be accelerated.
# Namespace selectors and keyframes to avoid affecting the rest of the page.
inline_svg = loader_svg.replace('<svg xmlns=', '<svg id="appLoaderLogo" xmlns=', 1)
inline_svg = inline_svg.replace('svg { shape-rendering:', '#appLoaderLogo { shape-rendering:')
# One opaque white reveal expands from the coin center. Both the backing
# and coin share this mask, so there are no independently timed fill patches.
white_mask = '''<mask id="loader-center-white" maskUnits="userSpaceOnUse" x="220" y="40" width="640" height="810">
<circle class="loader-mark-white-spread" cx="539.117" cy="623.5197" r="580" fill="white"/>
</mask>'''
white_backing = f'<g mask="url(#loader-center-white)"><path class="loader-mark-white-backing" transform="translate(0 1080) scale(1 -1) {paths[0].attrib["transform"]}" d="{outer_contour}"/></g>'
white_css = '''
.loader-mark-white-backing { fill:transparent; }
html[data-theme="dark"] #appLoaderLogo .loader-mark-white-backing { fill:white; }
.loader-mark-white-spread { r:0px; animation:loader-mark-white-outward 1.65s linear 3s both; }
@keyframes loader-mark-white-outward { to { r:580px; } }
.coin-paper { opacity:1; animation:none; }
@media(prefers-reduced-motion:reduce) {
  .loader-mark-white-spread { animation:none; r:580px; }
}
'''
inline_svg = inline_svg.replace('</style>', white_css + '</style>')
inline_svg = inline_svg.replace('</defs>', white_mask + '</defs>')
inline_svg = inline_svg.replace('<g id="emblem-layer">', white_backing + '<g id="emblem-layer">')
inline_svg = inline_svg.replace('<circle class="coin-paper"', '<circle mask="url(#loader-center-white)" class="coin-paper"')
for name in ['pen', 'ink', 'exact-emblem', 'drawn-emblem', 'ring', 'coin-paper', 'waiting-light']:
    inline_svg = inline_svg.replace(f'.{name} ', f'.loader-mark-{name} ').replace(f'.{name},', f'.loader-mark-{name},')
    inline_svg = inline_svg.replace(f'class="{name}"', f'class="loader-mark-{name}"')
for name in ['write', 'paper', 'retire', 'waiting-light-pass']:
    inline_svg = inline_svg.replace(f'@keyframes {name} ', f'@keyframes loader-mark-{name} ')
    inline_svg = inline_svg.replace(f'animation:{name} ', f'animation:loader-mark-{name} ')
# Production markup is generated by build-theme-trial.py from this legacy preview.
loading_preview = out / 'loading.html'
if loading_preview.exists():
    preview_html = loading_preview.read_text()
    preview_html = re.sub(r'<svg id="appLoaderLogo".*?</svg>|<picture>.*?</picture>', lambda _: inline_svg, preview_html, count=1, flags=re.S)
    loading_preview.write_text(preview_html)
print(f'Built vector-only startup logo ({loader_path.stat().st_size:,} bytes).')
static_svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="220 40 640 810" shape-rendering="geometricPrecision">
{shape(0, '#ff94b5')}
<circle cx="539.117" cy="623.5197" r="130.475" fill="white" stroke="#ff82a9" stroke-width="17.236"/>
{shape(2, '#ff94b5')}{shape(3, '#ff82a9')}
</svg>'''
loader_path.with_name('treasurer-loader-static.svg').write_text(static_svg)
