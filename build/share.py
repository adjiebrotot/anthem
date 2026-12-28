"""The share image (og:image, sitemap) of each anthem: 1200 x 630, drawn from what the site already ships.

The flag, the country, the anthem's name and the opening of its sung melody with the words, big enough to read in a
chat app's link preview (about 400 px wide). Everything comes from docs/ (the melody page's MEI, the flag) and
build/manifest.json, so the images can be redrawn without an anthem-orchestra checkout:

    $PY build/share.py                  # every anthem in the manifest
    $PY build/share.py brunei-anthem    # some (manifest keys)

build.py calls job() and finish() for the anthems it builds. The file name and URL of each image never change
(`/<country>/img/<title>-orchestra-score.png`): they are in the sitemap and in every page's og:image.
"""
from __future__ import annotations

import html
import json
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import verovio  # noqa: E402
from PIL import Image  # noqa: E402

from pages import FLAGS, country_title, kind  # noqa: E402
from songs import SONGS  # noqa: E402

ROOT = HERE.parent
DOCS = ROOT / 'docs'
CACHE = HERE / '.cache' / 'share'
MANIFEST = HERE / 'manifest.json'

BAND_H = 205     # the melody's height on the card (px)
MIN_W = 1000     # draw bars until the melody is at least this wide at that height (it fades out at the right)


def _measures(mei: str) -> list[str]:
    return re.findall(r'<measure\b.*?</measure>', mei, flags=re.S)


def melody_svg(mei_path: Path) -> str:
    """The first sung bars of the melody page (with their words), as one line of SVG. Pieces without words (the
    EU, Spain) start at their first bar that is not a rest."""
    mei = mei_path.read_text()
    ms = _measures(mei)
    start = next((i for i, m in enumerate(ms) if '<syl' in m), None)
    if start is None:
        start = next((i for i, m in enumerate(ms) if '<note' in m), 0)
    tk = verovio.toolkit()
    tk.setOptions({'breaks': 'none', 'header': 'none', 'footer': 'none', 'scale': 100, 'svgViewBox': True,
                   'pageMarginLeft': 0, 'pageMarginRight': 0, 'pageMarginTop': 0, 'pageMarginBottom': 0,
                   'adjustPageHeight': True, 'adjustPageWidth': True, 'lyricSize': 4.2, 'lyricWordSpace': 2.6,
                   'spacingLinear': 0.5, 'spacingNonLinear': 0.6,
                   'lyricHeightFactor': 1.2})     # room between two lines of words
    tk.loadData(mei)
    svg = ''
    # Verovio selects bars by their place in the file (1-based), not by their number
    for n in range(3, 9):
        end = min(start + n, len(ms))
        tk.select({'measureRange': f'{start + 1}-{end}'})
        tk.redoLayout()
        svg = tk.renderToSVG(1)
        w, h = map(float, re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', svg).groups())
        if BAND_H * w / h >= MIN_W or end >= len(ms):
            break
    return svg


def card_html(country: str, label: str, title: str, flag: str, svg: str) -> str:
    a = (DOCS / 'assets').as_uri()
    flag_img = f'<div class="flag"><img src="{a}/img/flags/{flag}.svg" alt=""></div>' if flag else ''
    svg = svg.replace('<svg', '<svg class="mel"', 1)
    return f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<link rel="stylesheet" href="{a}/css/fonts.css">
<style>
  html, body {{ margin: 0; width: 1200px; height: 630px; overflow: hidden; }}
  body {{ font-family: 'DM Sans', 'Noto Sans', system-ui, sans-serif; position: relative; color: #EAF1FF;
         background: radial-gradient(circle at 18% 20%, #22335A 0, #0F1728 60%); }}
  .top {{ position: absolute; left: 60px; top: 54px; display: flex; align-items: center; gap: 26px; }}
  .flag {{ width: 150px; height: 112px; border: 3px solid #EAF1FF; border-radius: 12px; box-shadow: 8px 8px 0 #000;
          overflow: hidden; flex: none; }}
  .flag img {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
  .kick {{ font-size: 32px; font-weight: 700; line-height: 1.15; color: #A8B6CF; }}
  .kick b {{ display: block; color: #FFD28C; font-size: 36px; }}
  .chip {{ position: absolute; right: 60px; top: 70px; background: #FFD28C; color: #14203A; font-weight: 800;
          font-size: 26px; padding: 10px 18px; border-radius: 999px; transform: rotate(3deg); }}
  h1 {{ position: absolute; left: 60px; top: 196px; width: 1080px; height: 176px; margin: 0; display: flex;
       align-items: center; font-size: 92px; line-height: .98; letter-spacing: -.035em; font-weight: 800; }}
  .score {{ position: absolute; left: 0; right: 0; bottom: 0; height: 250px; background: #18233A;
           border-top: 3px solid #2C3A52; overflow: hidden; }}
  .mel {{ position: absolute; left: 60px; top: 18px; height: {BAND_H}px; width: auto; max-width: none; }}
  .score::after {{ content: ''; position: absolute; top: 0; right: 0; bottom: 0; width: 200px;
                  background: linear-gradient(90deg, rgba(24, 35, 58, 0), #18233A 85%); }}
  .mel, .mel svg, .mel g {{ color: #E3EAF7 !important; }}
  .mel path, .mel use, .mel rect, .mel ellipse, .mel polygon {{ fill: #E3EAF7 !important; }}
  .mel path, .mel line {{ stroke: #E3EAF7 !important; }}
  .mel .staff > path {{ stroke: #B9C7E2 !important; }}
  .mel text, .mel tspan {{ fill: #FFD28C !important; font-family: 'DM Sans', 'Noto Sans', sans-serif !important;
                           font-weight: 600; letter-spacing: -.01em; }}
  .mel .mNum, .mel .reh, .mel .tempo {{ display: none; }}
</style></head><body>
  <div class="top">{flag_img}<div class="kick"><b>{html.escape(country)}</b>{html.escape(label)}</div></div>
  <div class="chip">Full orchestra · free</div>
  <h1><span>{html.escape(title)}</span></h1>
  <div class="score">{svg}</div>
<script>
  // the name on at most two lines, as big as it fits
  const h = document.querySelector('h1'), s = h.querySelector('span');
  let size = 92;
  while (size > 48 && (s.offsetHeight > h.clientHeight || s.offsetWidth > h.clientWidth)) h.style.fontSize = (size -= 2) + 'px';
</script>
</body></html>'''


def job(slug: str, country_slug: str, country: str, title: str, melody_mei: Path, out: Path) -> dict:
    """Write the card's page into the cache; finish() turns it into out (a PNG)."""
    CACHE.mkdir(parents=True, exist_ok=True)
    k = kind(slug)
    label = 'Song' if k == 'Song' else k[0] + k[1:].lower()   # 'National anthem', 'Anthem', 'Song'
    if SONGS.get(slug, {}).get('zh'):
        label += ' · ' + SONGS[slug]['native'][0]              # who knows a song by its Chinese title sees it in the preview
    page = CACHE / f'{slug}.html'
    page.write_text(card_html(country_title(country), label, title, FLAGS.get(country_slug, ''),
                              melody_svg(melody_mei)))
    return dict(html=str(page), png=str(CACHE / f'{slug}.png'), out=str(out))


def finish(jobs: list):
    if not jobs:
        return
    jf = CACHE / 'jobs.json'
    jf.write_text(json.dumps(jobs))
    subprocess.run(['node', str(HERE / 'render.cjs'), str(jf)], check=True)
    for j in jobs:
        Path(j['out']).parent.mkdir(parents=True, exist_ok=True)
        # 256 colours with dithering: half the bytes, no visible banding in the gradient
        im = Image.open(j['png']).convert('RGB')
        im.quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save(j['out'], 'PNG', optimize=True)
        Path(j['png']).unlink()
        Path(j['html']).unlink()


def main():
    man = json.loads(MANIFEST.read_text())
    want = sys.argv[1:] or list(man)
    jobs = []
    for slug in want:
        m = man[slug]
        out = DOCS / m['image'].lstrip('/')
        mel = next((DOCS / m['country_slug'] / 'melody').glob('*-melody.mei.xml'))
        jobs.append(job(slug, m['country_slug'], m['country'], m['title'], mel, out))
    finish(jobs)
    print(f'{len(jobs)} share images')


if __name__ == '__main__':
    main()
