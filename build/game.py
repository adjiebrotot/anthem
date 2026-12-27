"""/national-anthem-guessing-game/: hear a national anthem, pick its country from four flags, ten anthems a game, at three
levels (EASY, BIG) and with five options (docs/assets/js/game.js, docs/assets/css/game.css).

    $PY build/game.py                  # the page and its share image, from docs/ and the manifest (no anthem-orchestra)
    $PY build/game.py --no-render      # keep the share image

Every national anthem of the site is in it (not the songs, nor the anthems of organisations), so a new one joins by itself:
sitefiles.py writes the page, and puts it in the sitemap and in llms.txt.
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from difflib import SequenceMatcher
from pathlib import Path

import mido

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from pages import (DOCS, FLAGS, GAME_URL as URL, ICO_PAUSE, ICO_PLAY, LIBRARY_URL, MANIFEST, PERSON, SITE, SLOT_MULTI2, TODAY, ad, country_title, crumbs, crumbs_ld,  # noqa: E402
                   footer, head, header, kind, v)
from voices import seconds  # noqa: E402

SLUG = URL.strip('/')
IMAGE = f'{URL}img/{SLUG}.png'
TITLE = 'National Anthem Guessing Game: Name the Country by Ear'
ROUNDS = 10
# The levels, by country page. Easy: the countries most people know. Medium: also the big ones people hear about less (25
# million people or a million km2, and up). Hard: all, so an anthem named in neither list is in Hard alone.
EASY = set('''argentina australia belgium brazil canada china finland france germany greece india indonesia iran ireland israel
italy japan malaysia mexico mongolia netherlands new-zealand north-korea norway philippines poland portugal russia saudi-arabia
singapore south-africa south-korea spain sweden thailand turkiye uae ukraine united-kingdom united-states vietnam'''.split())
BIG = set('''afghanistan algeria angola bangladesh bolivia cameroon colombia dr-congo egypt ethiopia ghana iraq ivory-coast kazakhstan
kenya madagascar mali morocco mozambique myanmar nepal niger nigeria pakistan peru sudan tanzania uganda uzbekistan venezuela
yemen'''.split())
SAME = 0.7     # tunes this alike are one tune: South Africa, Tanzania and Zambia are 0.78 and up, the next pair 0.65


def struck(midi: Path) -> list[tuple]:
    """The notes of a MIDI file: (beat, pitch)."""
    f, out = mido.MidiFile(midi), []
    for track in f.tracks:
        tick = 0
        for e in track:
            tick += e.time
            if e.type == 'note_on' and e.velocity:
                out.append((tick / f.ticks_per_beat, e.note))
    return out


def chorus_at(midi: str) -> list[float]:
    """Where the chorus is in the anthem, for the voice: its MIDI starts at this beat of the full one, and its last note starts
    at that one. It is a slice of the full MIDI, so nearly all of its notes are there at one distance."""
    full, by = struck(DOCS / midi.lstrip('/')), {}
    chorus = struck(DOCS / midi.lstrip('/').replace('-orchestra.mid', '-orchestra-chorus.mid'))
    for b, n in full:
        by.setdefault(n, []).append(b)
    at = Counter(round(x - b, 2) for b, n in chorus for x in by.get(n, ())).most_common(1)[0][0]
    found = sum(any(abs(x - b - at) < 0.06 for x in by.get(n, ())) for b, n in chorus)
    assert found > 0.9 * len(chorus), f'{midi}: its chorus is not a part of it ({found} of {len(chorus)} notes)'
    return [at, round(at + max(b for b, _ in chorus), 2)]


def anthems() -> list[dict]:
    """What the game plays, by country: c country, s its page, f flag, t title, m MIDI, sf the MIDI's SoundFont files,
    ch the MIDI of its chorus, cb the beats it starts and ends at, v the voice's notes and words, g gain (dB), at the second the
    singing starts, lv its level (1 easy, 2 medium, 3 hard), same a number shared by countries with one tune."""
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
                        at=round(seconds(d['tempo'], notes[0][0]), 2) if notes else 0, lv=1 if slug in EASY else 2 if slug in BIG else 3))
        if notes:
            out[-1]['v'] = d['vocal']
        chorus = d['midi'].replace('-orchestra.mid', '-orchestra-chorus.mid')
        if chorus != d['midi'] and (DOCS / chorus.lstrip('/')).exists():
            out[-1]['ch'] = chorus
        for i, other in enumerate(tunes):     # never both in one question: the sound fits both
            if steps and other and SequenceMatcher(None, steps, other, autojunk=False).ratio() > SAME:
                out[-1]['same'] = out[i].setdefault('same', i + 1)
                break
        tunes.append(steps)
    with ProcessPoolExecutor() as pool:     # 3 s, 14 on one core
        cut = [x for x in out if 'ch' in x and 'v' in x]
        for x, beats in zip(cut, pool.map(chorus_at, [x['m'] for x in cut])):
            x['cb'] = beats
    lost = (EASY | BIG) - {x['s'] for x in out}
    assert not lost and not EASY & BIG, f'EASY and BIG in game.py: {lost or EASY & BIG}'
    return out


def setup(songs: list[dict]) -> str:
    """The form a game starts from: the level and the options, each with what it does."""
    levels = ''.join(
        f'<label class="ag-level"><input type="radio" name="level" value="{n}"{" checked" if n == 1 else ""}/>'
        f'<span><b>{name}</b><small>{what}</small><small>{sum(x["lv"] <= n for x in songs)} anthems</small></span></label>'
        for n, name, what in ((1, 'Easy', 'Well-known countries only'), (2, 'Medium', 'Adds big countries that are less known'),
                              (3, 'Hard', 'Every country here, small ones too')))
    options = ''.join(
        f'<label class="ag-check"><input type="checkbox" name="{key}"{" checked" if on else ""}/><span><b>{name}</b><small>{what}</small></span></label>'
        for key, on, name, what in (
            ('chorus', False, 'Chorus only', 'Hear just the chorus, on repeat.'),
            ('flags', False, 'Show flag only', 'The country names stay hidden until you answer.'),
            ('vocal', False, 'Play with vocal', 'CHIMERA, a synthesized voice, sings the words with the orchestra. They can give the country away.'),
            ('pause', False, 'Allow pause and rewind', 'Stop the music and go back as you like. Turns off Score by speed.'),
            ('speed', True, 'Score by speed', 'A right answer is worth 100 points in the first 3 seconds and falls to 20 at 30 seconds. '
                                              'The length of the anthem makes no difference.')))
    return f'''<form class="ag-setup" autocomplete="off" hidden>
    <fieldset><legend>Difficulty</legend><div class="ag-levels">{levels}</div></fieldset>
    <fieldset><legend>Options</legend>{options}</fieldset>
    <button type="submit" class="btn btn-primary">Start game</button>
  </form>'''


def page() -> str:
    songs = anthems()
    items = [('Anthems', LIBRARY_URL), ('Guessing game', URL)]
    desc = (f'Listen to a national anthem played by an orchestra and pick its country from four flags. Easy, medium or hard, {ROUNDS} anthems a game, '
            f'out of {len(songs)}, free in your browser.')
    ld = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'WebPage', '@id': SITE + URL, 'url': SITE + URL, 'name': TITLE, 'description': desc, 'inLanguage': 'en',
         'isPartOf': {'@id': SITE + '/#website'}, 'primaryImageOfPage': SITE + IMAGE, 'dateModified': TODAY.isoformat(),
         'author': {'@id': PERSON},
         'mainEntity': {'@type': 'Game', 'name': 'National anthem guessing game', 'description': desc, 'url': SITE + URL,
                        'isAccessibleForFree': True, 'creator': {'@id': PERSON}}}, crumbs_ld(items)]}
    js = json.dumps(dict(rounds=ROUNDS, vocal=dict(js=v('/assets/js/vocal.js'), worklet=v('/assets/js/voice-worklet.js'),
                                                  wasm=v('/assets/js/vendor/chimera/chimera.wasm')), anthems=songs),
                    ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    # the only ad is far below the buttons: a game is clicked fast, and a stray click on an ad gets the account flagged
    body = f'''<main class="container">
{crumbs(items)}
<div class="page-title">
  <h1>National anthem guessing game</h1>
  <p class="geo">Listen to the orchestra and pick the country whose national anthem it is playing. {ROUNDS} anthems a game, drawn from the {len(songs)} on this site.</p>
</div>
<section class="card ag-card" id="agGame" aria-label="The game">
  <noscript><p>The game plays its music in your browser and needs JavaScript.</p></noscript>
  {setup(songs)}
  <div class="ag-play" hidden>
    <div class="ag-top"><span class="ag-count"></span><button type="button" class="link-btn ag-quit">Quit</button><span class="ag-score"></span></div>
    <div class="ag-steps" aria-hidden="true">{'<i></i>' * ROUNDS}</div>
    <h2 id="agTitle" tabindex="-1">Which country’s national anthem is this?</h2>
    <div class="ag-clock" aria-hidden="true"><span class="ag-left"><i></i></span><b></b></div>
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
    <p class="ag-sum"></p>
    <ol class="ag-list"></ol>
    <button type="button" class="btn btn-primary ag-again">Play again</button>
    <button type="button" class="btn btn-ghost ag-change">Change options</button>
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
