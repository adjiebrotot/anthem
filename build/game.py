"""/national-anthem-guessing-game/: hear a national anthem, pick its country from four flags, ten anthems a game
(docs/assets/js/game.js, docs/assets/css/game.css).

    $PY build/game.py                  # the page and its share image, from docs/ and the manifest (no anthem-orchestra)
    $PY build/game.py --no-render      # keep the share image

Every national anthem of the site is in it (not the songs, nor the anthems of organisations), so a new one joins by itself:
sitefiles.py writes the page, and puts it in the sitemap and in llms.txt.
"""
from __future__ import annotations

import json
import re
import sys
from difflib import SequenceMatcher
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from pages import (DOCS, FLAGS, ICO_PAUSE, ICO_PLAY, MANIFEST, PERSON, SITE, SLOT_MULTI2, TODAY, ad, country_title, crumbs, crumbs_ld,  # noqa: E402
                   footer, head, header, kind, v)
from voices import seconds  # noqa: E402

URL = '/national-anthem-guessing-game/'
SLUG = URL.strip('/')
IMAGE = f'{URL}img/{SLUG}.png'
TITLE = 'National Anthem Guessing Game: Name the Country by Ear'
ROUNDS = 10
SAME = 0.7     # tunes this alike are one tune: South Africa, Tanzania and Zambia are 0.78 and up, the next pair 0.65


def anthems() -> list[dict]:
    """What the game plays, by country: c country, s its page, f flag, t title, m MIDI, sf the MIDI's SoundFont files,
    g gain (dB), at the second the singing starts, len the length, same a number shared by countries with one tune."""
    out, tunes = [], []
    for k, m in sorted(json.loads(MANIFEST.read_text()).items(), key=lambda kv: country_title(kv[1]['country']).lower()):
        if kind(k) != 'National Anthem':
            continue
        slug = m['country_slug']
        d = json.loads(re.search(r'id="amPlayer">(.*?)</script>', (DOCS / slug / 'index.html').read_text(), re.S).group(1))
        # an anthem with no words (Spain) starts at its beginning
        notes = json.loads((DOCS / d['vocal'].lstrip('/')).read_text())['notes'] if d.get('vocal') else []
        steps = [b[2] - a[2] for a, b in zip(notes, notes[1:])][:40]
        out.append(dict(c=m['country'], s=slug, f=FLAGS[slug], t=m['title'], m=d['midi'], sf=d['sf'], g=d['gain'],
                        at=round(seconds(d['tempo'], notes[0][0]), 2) if notes else 0, len=d['length']))
        for i, other in enumerate(tunes):     # never both in one question: the sound fits both
            if steps and other and SequenceMatcher(None, steps, other, autojunk=False).ratio() > SAME:
                out[-1]['same'] = out[i].setdefault('same', i + 1)
                break
        tunes.append(steps)
    return out


def page() -> str:
    songs = anthems()
    items = [('Anthems', '/'), ('Guessing game', URL)]
    desc = (f'Listen to a national anthem played by an orchestra and pick its country from four flags. {ROUNDS} anthems a game, '
            f'out of {len(songs)}, free in your browser.')
    ld = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'WebPage', '@id': SITE + URL, 'url': SITE + URL, 'name': TITLE, 'description': desc, 'inLanguage': 'en',
         'isPartOf': {'@id': SITE + '/#website'}, 'primaryImageOfPage': SITE + IMAGE, 'dateModified': TODAY.isoformat(),
         'author': {'@id': PERSON},
         'mainEntity': {'@type': 'Game', 'name': 'National anthem guessing game', 'description': desc, 'url': SITE + URL,
                        'isAccessibleForFree': True, 'creator': {'@id': PERSON}}}, crumbs_ld(items)]}
    js = json.dumps(dict(rounds=ROUNDS, anthems=songs), ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    # the only ad is far below the buttons: a game is clicked fast, and a stray click on an ad gets the account flagged
    body = f'''<main class="container">
{crumbs(items)}
<div class="page-title">
  <h1>National anthem guessing game</h1>
  <p class="geo">Listen to the orchestra and pick the country whose national anthem it is playing. {ROUNDS} anthems a game, drawn from the {len(songs)} on this site.</p>
</div>
<section class="card ag-card" id="agGame" aria-labelledby="agTitle">
  <noscript><p>The game plays its music in your browser and needs JavaScript.</p></noscript>
  <div class="ag-play" hidden>
    <div class="ag-top"><span class="ag-count"></span><span class="ag-score"></span></div>
    <div class="ag-steps" aria-hidden="true">{'<i></i>' * ROUNDS}</div>
    <h2 id="agTitle" tabindex="-1">Which country’s national anthem is this?</h2>
    <div class="ag-player">
      <button type="button" class="pl-play" aria-label="Play">{ICO_PLAY}{ICO_PAUSE}</button>
      <input type="range" class="pl-seek" min="0" max="1000" value="0" step="1" aria-label="Position in the music"/>
      <span class="pl-time"><span class="pl-cur">0:00</span> / <span class="pl-dur">0:00</span></span>
    </div>
    <div class="ag-options" role="group" aria-label="Countries"></div>
    <div class="ag-foot"><p class="ag-say" role="status"></p><button type="button" class="btn btn-primary ag-next" hidden>Next anthem</button></div>
  </div>
  <div class="ag-end" hidden>
    <h2 tabindex="-1"></h2>
    <ol class="ag-list"></ol>
    <button type="button" class="btn btn-primary ag-again">Play again</button>
  </div>
</section>
{ad(SLOT_MULTI2, fmt='autorelaxed', cls='ad-multi ag-ad')}
</main>
<script type="application/json" id="agData">{js}</script>
'''
    gtag = '<script async src="https://www.googletagmanager.com/gtag'
    return (head(title=TITLE, desc=desc, url=URL, image=IMAGE, jsonld=ld,
                 keywords='national anthem guessing game, national anthem quiz, guess the national anthem, guess the country by anthem, flag quiz')
            .replace(gtag, f'<link rel="stylesheet" href="{v("/assets/css/game.css")}"/>\n{gtag}', 1)
            + header() + body + footer().replace('</body>', f'<script src="{v("/assets/js/game.js")}"></script>\n</body>'))


def card() -> str:
    """The share image: the question and four flags to choose from."""
    a = (DOCS / 'assets').as_uri()
    flags = ''.join(f'<img src="{a}/img/flags/{f}.svg" alt="">' for f in ('jp', 'br', 'ke', 'fr'))
    return f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="{a}/css/fonts.css"><style>
  html, body {{ margin: 0; width: 1200px; height: 630px; overflow: hidden; }}
  body {{ font-family: 'DM Sans', sans-serif; color: #EAF1FF; background: radial-gradient(circle at 50% 0, #22335A 0, #0F1728 65%); text-align: center; }}
  p {{ margin: 0; padding-top: 58px; font-size: 38px; font-weight: 700; color: #FFD28C; }}
  h1 {{ margin: 14px 60px 0; font-size: 104px; line-height: 1; letter-spacing: -.035em; font-weight: 800; }}
  div {{ display: flex; justify-content: center; gap: 30px; margin-top: 58px; }}
  img {{ width: 240px; height: 180px; object-fit: cover; box-sizing: border-box; border: 4px solid #EAF1FF; border-radius: 16px; box-shadow: 9px 9px 0 #000; }}
</style></head><body><p>National anthem guessing game</p><h1>Whose anthem is&nbsp;this?</h1><div>{flags}</div></body></html>'''


def write():
    (DOCS / SLUG).mkdir(exist_ok=True)
    (DOCS / SLUG / 'index.html').write_text(page())


def main():
    write()
    if '--no-render' not in sys.argv:
        import share
        share.CACHE.mkdir(parents=True, exist_ok=True)
        f = share.CACHE / f'{SLUG}.html'
        f.write_text(card())
        share.finish([dict(html=str(f), png=str(share.CACHE / f'{SLUG}.png'), out=str(DOCS / IMAGE.lstrip('/')))])
    print(f'{URL}: {(DOCS / SLUG / "index.html").stat().st_size / 1024:.0f} KB')


if __name__ == '__main__':
    main()
