"""/chiaki-chimera-vocal-generator/: how the two singers of the Vocal button make a voice, what each is good at, and the
same lines of four anthems sung by both, to switch between while they play (docs/assets/js/voices.js).

    $PY build/voices.py            # the page and its share image, from docs/ and build/samples.json (no anthem-orchestra)
    $PY build/voices.py --no-render      # keep the share image

The sound files are rendered once by build/voice-samples.mjs. sitefiles.py puts the page in the sitemap and in llms.txt.
"""
from __future__ import annotations

import gzip
import html as H
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from pages import (BRAND, DOCS, ICO_PAUSE, ICO_PLAY, LIBRARY_URL, MANIFEST, PERSON, SITE, SLOT_MULTI2, SLOT_TOP, TODAY, VOICES_URL as URL, ad, chiaki_info,  # noqa: E402
                   country_title, crumbs, crumbs_ld, e, flag, footer, head, header, v)
import voice_art as art  # noqa: E402
from rights import CR, RIGHTS  # noqa: E402

SLUG = URL.strip('/')
IMAGE = f'{URL}img/{SLUG}.png'
TITLE = 'CHIMERA vs CHiAKi: Two Browser Vocal Generators Compared'
DESC = ('Hear CHIMERA and CHiAKi sing the same lines of four national anthems in English, Chinese, Malay and Japanese, '
        'and see how a simulated mouth and a neural network each make a singing voice.')

# the lines of build/samples.json as the page shows them: `own` is the anthem's own script, a character per syllable of
# the score (the count is checked) with "|" between the lines, `lang` its language tag, `note` what to listen for
SONGS = {
    'australia': dict(lang='en', name='English', note='Listen to “strains” and “sing”. An <i>s</i> is pure hiss with no pitch in it, '
                      'and <i>str</i> packs three consonants in before the vowel can start. CHiAKi’s makers list English as one of its '
                      'three native languages.'),
    'china': dict(lang='zh-Hans', name='Mandarin', own='起来！起来！起来！|我们万众一心，|冒着敌人的炮火，前进！|冒着敌人的炮火，前进！|前进！前进！进！',
                  note='This is the fast one. “Maozhe diren de” puts five syllables into about a second, so each voice has '
                       'very little time to get from one sound to the next. Mandarin is one of the three languages native to CHiAKi.'),
    'singapore': dict(lang='ms', name='Malay', note='CHiAKi uses its experimental Malay setting. Listen to how each singer releases '
                      'the last vowel of “bersatu”. Then try the '
                      '<i>ng</i> that opens “ngan”, a sound English never puts at the start of a word.'),
    'japan': dict(lang='ja', name='Japanese', own='いわおとなりて|こけのむすまで',
                  note='The slow one, where a voice has nowhere to hide. Follow “mu” and “su”, each stretched over two notes, then the '
                       'long last “de”. Japanese is native to CHiAKi.'),
}


def seconds(tempo, b):
    i = len(tempo) - 1
    while i > 0 and tempo[i][0] > b:
        i -= 1
    return tempo[i][1] + (b - tempo[i][0]) * 60 / tempo[i][2]


def lines_of(s: dict, lead: float) -> tuple[list, dict]:
    """The sample's lines, each a list of words of [second in the file, syllable], from the voice's own notes."""
    h = (DOCS / s['slug'] / 'index.html').read_text()
    d = json.loads(re.search(r'id="amPlayer">(.*?)</script>', h, re.S).group(1))
    notes = [n for n in json.loads((DOCS / d['vocal'].lstrip('/')).read_text())['notes'] if s['beats'][0] <= n[0] < s['beats'][1]]
    t0 = seconds(d['tempo'], notes[0][0]) - lead
    lines, word = [[]], []
    for n in notes:
        if not n[3].get('melisma'):
            word.append([round(seconds(d['tempo'], n[0]) - t0, 2), n[3]['text']])
        if n[3].get('wordEnd') and word:
            lines[-1].append(word)
            word = []
        if n[3].get('phraseEnd'):
            lines.append([])
    return [x for x in lines if x], d


def lyrics(s: dict, lead: float) -> str:
    """The words, a span per syllable that lights up as it is sung; a click on one plays from there."""
    info = SONGS[s['slug']]
    lines, _ = lines_of(s, lead)
    if info.get('own'):          # short shouts share a line, as the own script groups them
        want, flat, out = [len(re.sub(r'\W', '', x)) for x in info['own'].split('|')], [w for x in lines for w in x], []
        for n in want:
            row, got = [], 0
            while got < n:
                row.append(flat.pop(0))
                got += len(row[-1])
            assert got == n, (s['slug'], n, row)
            out.append(row)
        assert not flat, s['slug']
        lines = out
    rows = []
    for i, line in enumerate(lines):
        times = [t for w in line for t, _x in w]
        own = ''
        if info.get('own'):
            it, bits = iter(times), []
            for c in info['own'].split('|')[i]:
                bits.append(f'<span data-t="{next(it)}">{c}</span>' if re.match(r'\w', c) else c)
            own = f'<span class="vg-own" lang="{info["lang"]}">{"".join(bits)}</span>'
        lat = ' '.join(''.join(f'<span data-t="{t}">{e(x)}</span>' for t, x in w) for w in line)
        rows.append(f'<p class="vg-line">{own}<span class="vg-lat"{"" if own else f" lang=\"{info['lang']}\""}>{lat}</span></p>')
    return ''.join(rows)


def player(samples: dict, man: dict) -> str:
    by = {x['country_slug']: (k, x) for k, x in man.items()}
    tabs, panels = [], []
    for i, s in enumerate(samples['samples']):
        slug, info = s['slug'], SONGS[s['slug']]
        _k, m = by[slug]
        files = {w: v(f'{URL}audio/{slug}-{w}.mp3') for w in ('chimera', 'chiaki', 'orchestra')}
        tabs.append(f'<button type="button" class="vg-song" data-song="{slug}" aria-pressed="{"true" if not i else "false"}">'
                    f'{flag(slug)}<span><b>{e(country_title(m["country"]))}</b><small>{e(info["name"])}</small></span></button>')
        panels.append(
            f'<div class="vg-panel" data-song="{slug}" data-seconds="{s["seconds"]}" data-files="{e(json.dumps(files, separators=(",", ":")))}" data-mouth="{v(f'{URL}mouth/{slug}.json')}"{" hidden" if i else ""}>'
            f'<h3><a href="/{slug}/">{e(m["title"])}</a></h3>'
            f'<div class="vg-lyrics">{lyrics(s, samples["lead"])}</div>'
            f'<p class="vg-note">{info["note"]}</p>'
            f'<noscript><p>CHIMERA</p><audio controls preload="none" src="{files["chimera"]}"></audio><p>CHiAKi</p>'
            f'<audio controls preload="none" src="{files["chiaki"]}"></audio></noscript></div>')
    owned = [f'“{e(by[s["slug"]][1]["title"])}”: melody and words © {e(RIGHTS[by[s["slug"]][0]][1])}.' for s in samples['samples']
             if RIGHTS[by[s['slug']][0]][0] == CR]
    return f'''<section class="card vg-card" id="listen" aria-labelledby="listenTitle">
  <h2 id="listenTitle">Same lines, two singers</h2>
  <p>Pick an anthem, press play, then switch singers while it plays. The song carries on from the same spot, so you
  compare the same syllable and not your memory of it. While CHIMERA sings, its mouth moves with the words. CHIMERA sings in two voices an octave apart, CHiAKi in one. Both singers are set to the same loudness, because the louder one
  tends to win for no good reason.</p>
  <div class="vg-songs" role="group" aria-label="Anthem">{"".join(tabs)}</div>
  <div class="vg-player" id="vgPlayer" hidden>
    <button type="button" class="pl-play" aria-label="Play">{ICO_PLAY}{ICO_PAUSE}</button>
    <div class="vg-singers" role="group" aria-label="Who sings">
      <button type="button" class="vg-singer" data-who="chimera" aria-pressed="true"><b>CHIMERA</b><small>simulated mouth</small></button>
      <button type="button" class="vg-singer" data-who="chiaki" aria-pressed="false"><b>CHiAKi</b><small>neural network</small></button>
    </div>
    <div class="vg-line2"><span class="pl-time"><span class="pl-cur">0:00</span> / <span class="pl-dur">0:00</span></span>
      <input type="range" class="pl-seek" min="0" max="1000" value="0" step="1" aria-label="Position in the sample"/>
      <button type="button" class="vg-band" aria-pressed="false">With orchestra</button></div>
    <p class="vg-say" role="status"></p>
  </div>
  <div class="vg-stage">{art.singing(art.data(), lambda f: v(f"{URL}mouth/{f}"))}<div>{"".join(panels)}</div></div>
  <p class="vg-credit">Vocal: <a href="https://chiaki.ch/en/character/chiaki" rel="noopener">CHiAKi (DiffSinger)</a> by Chiaki.C, voicebank version
  {chiaki_info()["v"]}, <a href="https://chiaki.ch/en/character/chiaki#chiaki-terms" rel="noopener">terms of use</a>, and
  <a href="https://github.com/jamesondh/chimera-vocal-synth" rel="noopener">CHIMERA</a> by Jameson Hodge (MIT licence). Orchestra arranged by
  adjiebrotot. {" ".join(owned)}</p>
</section>'''


def step(name: str, text: str, picture: str) -> str:
    return f'<li><b>{name}</b><p>{text}</p>{picture}</li>'


def copy(samples: dict) -> str:
    ci, songs = chiaki_info(), samples['samples']
    pace = {w: sum(s['pace'][w] for s in songs) / len(songs) for w in ('chimera', 'chiaki')}
    engine = len(gzip.compress((DOCS / 'assets/js/vendor/chimera/chimera.wasm').read_bytes(), 9)) / 1024
    work = {w: f'{p:.1f} s' for w, p in pace.items()}
    fig = art.data()
    chimera = ''.join([
        step('Each sound becomes a movement', 'CHIMERA writes every sound as moves of the jaw, tongue, lips, soft palate and vocal folds.', art.moves(fig)),
        step('The movements overlap', 'Your tongue sets off for the next vowel while you are still busy with the consonant. So does CHIMERA’s, and that is '
             'what glues separate sounds into a word. Here it sings the “-nce Austra-” of “Advance Australia”: the blocks are the moves it plans, the lines are '
             'what its mouth does.', art.overlap(fig)),
        step('Air goes through', 'To the program the airway is a row of short tubes. The model lungs push, the vocal folds open and close at the pitch '
             'of the note, and it works out the pressure in every tube tens of thousands of times a second. This is an <i>ah</i>.', art.tube(fig)),
        step('Whatever leaves the lips is the voice', 'Nobody recorded the hiss of an <i>s</i>. It appears because the air turns '
             'turbulent in a narrow gap. A quieter second voice sings an octave away. Both voices share the same room echo.', art.sound(fig))])
    chiaki = ''.join([
        step('How long is each sound?', 'The first network shares out the time of every note. The vowel lands on the beat, so the consonants borrow their '
             'time from the note before.', art.lengths(fig)),
        step('Where does the pitch go?', 'The second one draws the pitch as a curve, with the slides and the vibrato a singer would add. '
             'The player here keeps that curve close to the written notes, the blocks behind it.', art.pitch(fig)),
        step('How tense, how breathy?', 'Two more curves say how hard the voice pushes and how much air escapes with it. '
             'The player reduces air on breathy vowels. It leaves the hiss of an <i>s</i> alone and controls how long it lasts.', art.air(fig)),
        step('Noise becomes a picture', 'Now the part that gives DiffSinger, the system CHiAKi is built on, its name: diffusion. The network buries a rough sketch in random noise '
             'and cleans it up in a few steps. What is left is a picture of the sound, time from left to right, low to high from the bottom up.',
             art.spectrum(fig, lambda f: v(f'{URL}img/{f}'))),
        step('The picture becomes a voice', 'The last network, the vocoder, turns that picture and the pitch curve into sound you can hear.', art.wave(fig))])
    rows = [
        ('Method', 'Physical model of the airway', 'Neural network (DiffSinger)'),
        ('First download', f'{engine:.0f} KB', f'{ci["mb"]} MB, then kept in your browser'),
        ('Work for 1 second of singing', f'{work["chimera"]} per voice', f'{work["chiaki"]}'),
        ('Voices', 'Two together, female and male, an octave apart', 'One, built from the voice of Suzukaze Chiaki'),
        ('Languages', 'Any it has the sounds for, all made the same way', '28: 3 native, 10 practising, 15 experimental'),
        ('Vibrato and swells', 'Written as rules', 'Drawn by the network'),
        ('Licence', 'Open source (MIT)', 'Free, commercial use included, with credit')]
    table = ''.join(f'<tr><th scope="row">{a}</th><td data-who="CHIMERA">{b}</td><td data-who="CHiAKi">{c}</td></tr>' for a, b, c in rows)
    return f'''<section class="card prose vg-how" aria-labelledby="howTitle"><h2 id="howTitle">How does each one make a voice?</h2>
<p>Both start from the same sheet: how high each note is, how long it lasts, and which syllable sits on it, already spelled out as
sounds. After that they have almost nothing in common. One builds the instrument. The other learned the singer.</p>
<div class="vg-two">
<div id="chimera"><h3>CHIMERA builds a mouth and blows</h3>
<p>There is no recording inside CHIMERA. It is a physical model: a wind instrument shaped like a head, made of numbers. Try a few sounds.</p>
{art.mouth(fig)}
<ol class="vg-steps">{chimera}</ol></div>
<div id="chiaki"><h3>CHiAKi learned from recordings</h3>
<p>CHiAKi is a set of neural networks trained on recordings, with synthetic speech filling some gaps, and built around the voice of one person, Suzukaze Chiaki. It has no idea
that a tongue exists. It works through five steps, each one feeding the next.</p>
{art.networks(fig)}
<ol class="vg-steps">{chiaki}</ol></div>
</div>
</section>
<section class="card prose" aria-labelledby="prosTitle"><h2 id="prosTitle">What is each one good and bad at?</h2>
<div class="vg-two">
<div><h3>CHIMERA</h3>
<h4 class="vg-pro">Pros</h4><ul>
<li><b>It is ready almost at once.</b> The whole engine is smaller than many photos.</li>
<li><b>It keeps up on an ordinary computer,</b> with no graphics card, while the orchestra plays.</li>
<li><b>It needs no recordings of a language.</b> Give it the sounds of a word and it moves its mouth to match, Malay included.</li>
<li><b>It can change body.</b> A longer throat gives a male voice, a shorter one a female voice.</li></ul>
<h4 class="vg-con">Cons</h4><ul>
<li><b>It still sounds like a machine.</b> Everything a singer does by instinct has to be written down as a rule first.</li>
<li><b>Short notes are hard.</b> The consonants take most of the time and leave the vowel very little.</li>
<li><b>Similar vowels can blur.</b> A held “ay” drifts towards “ee” unless its mouth is opened by hand, which this site does for English.</li></ul></div>
<div><h3>CHiAKi</h3>
<h4 class="vg-pro">Pros</h4><ul>
<li><b>It phrases like a person.</b> The network suggests slides, breaths and vibrato. The player softens large scoops and tapers held vowels at the ends of lines.</li>
<li><b>It is at home in three languages:</b> Japanese, English and Mandarin.</li>
<li><b>It only has to sing a line once.</b> The player keeps what it sang, so an anthem you heard recently starts straight away at the same speed.</li></ul>
<h4 class="vg-con">Cons</h4><ul>
<li><b>You wait the first time.</b> It is a {ci["mb"]} MB download, so the orchestra plays without a voice until CHiAKi can keep ahead. On a slow computer that is the next time around.</li>
<li><b>It is slow without a graphics card.</b> On a four-core machine without one, a second of singing took {work["chiaki"].replace(" s", " seconds")} of work, too slow to
sing live.</li>
<li><b>It improvises.</b> Left alone, it sang some notes a semitone or more flat. That is why the player here holds it close to the tune.</li>
<li><b>Its accent depends on the language.</b> Its makers call 15 of its 28 languages experimental, and Malay is one of them.</li></ul></div>
</div></section>
<section class="card prose" aria-labelledby="tableTitle"><h2 id="tableTitle">CHIMERA and CHiAKi side by side</h2>
<table class="vg-table"><thead><tr><td></td><th scope="col">CHIMERA</th><th scope="col">CHiAKi</th></tr></thead><tbody>{table}</tbody></table>
<p class="vg-small">These timings come from an earlier run of the four examples on a four-core computer without a graphics card, before the latest changes to phrasing.
Under 1 second, a voice keeps up with the music. Over 1 second, it falls behind. CHIMERA’s two voices run side by side.</p></section>
<section class="card prose" aria-labelledby="pickTitle"><h2 id="pickTitle">So which one should sing for you?</h2>
<p>If you want to learn the tune now, or you are on a phone with a data limit, stay with CHIMERA. It is the default for that reason: you press
Vocal and it sings. If {ci["mb"]} MB is no problem and you will play the same anthem more than once, let CHiAKi have a go,
above all in Japanese, English or Mandarin.</p>
<p>Both voices are made on your own device. To switch, open any anthem with words, turn on Vocal in the player and pick the singer
in the menu beside it.</p></section>
<section class="card prose vg-sources" aria-labelledby="srcTitle"><h2 id="srcTitle">Sources</h2><ul>
<li><a href="https://github.com/jamesondh/chimera-vocal-synth" rel="noopener">CHIMERA</a> by Jameson Hodge, and its
<a href="https://github.com/jamesondh/chimera-vocal-synth/blob/main/docs/architecture.md" rel="noopener">description of the acoustic model</a></li>
<li><a href="https://chiaki.ch/en/character/chiaki" rel="noopener">CHiAKi</a> by Chiaki.C: languages, specification and terms</li>
<li>Liu et al., <a href="https://arxiv.org/abs/2105.02446" rel="noopener">DiffSinger: Singing Voice Synthesis via Shallow Diffusion Mechanism</a></li>
<li>Pronunciation of “Majulah Singapura”: <a href="https://en.wikipedia.org/wiki/Majulah_Singapura" rel="noopener">Wikipedia</a> (CC BY-SA 4.0)</li></ul></section>'''


def page() -> str:
    samples, man = json.loads((HERE / 'samples.json').read_text()), json.loads(MANIFEST.read_text())
    items = [('Anthems', LIBRARY_URL), ('CHIMERA and CHiAKi', URL)]
    audio = [{'@type': 'AudioObject', 'name': f'{next(x["title"] for x in man.values() if x["country_slug"] == s["slug"])}, sung by {n}',
              'contentUrl': f'{SITE}{URL}audio/{s["slug"]}-{w}.mp3', 'encodingFormat': 'audio/mpeg', 'inLanguage': SONGS[s['slug']]['lang'],
              'duration': f'PT{round(s["seconds"])}S'} for s in samples['samples'] for w, n in (('chimera', 'CHIMERA'), ('chiaki', 'CHiAKi (DiffSinger)'))]
    ld = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'WebPage', '@id': SITE + URL, 'url': SITE + URL, 'name': TITLE, 'description': DESC, 'inLanguage': 'en',
         'isPartOf': {'@id': SITE + '/#website'}, 'primaryImageOfPage': SITE + IMAGE, 'dateModified': TODAY.isoformat(),
         'author': {'@id': PERSON}, 'hasPart': audio}, crumbs_ld(items)]}
    body = f'''<main class="container vg">
{crumbs(items)}
<div class="page-title">
  <h1>CHIMERA and CHiAKi: two ways to make a browser sing</h1>
  <p class="geo">Turn on Vocal beside an anthem here and one of two singers joins the orchestra. CHIMERA simulates a human mouth and blows air through it.
  CHiAKi is a neural network that learned from recordings. They get the same notes and the same words, and what comes out is very different.</p>
</div>
{ad(SLOT_TOP, fmt='horizontal', cls='ad-top')}
{player(samples, man)}
{copy(samples)}
{ad(SLOT_MULTI2, fmt='autorelaxed', cls='ad-multi')}
</main>
'''
    return (head(title=TITLE, desc=DESC, url=URL, image=IMAGE, jsonld=ld,
                 keywords='vocal generator, singing voice synthesis, CHIMERA vocal synth, CHiAKi DiffSinger, AI singing voice, browser vocal synthesizer')
            .replace('<script async src="https://www.googletagmanager.com/gtag', f'<link rel="stylesheet" href="{v("/assets/css/voices.css")}"/>\n<script async src="https://www.googletagmanager.com/gtag', 1)
            + header() + body + footer().replace('</body>', f'<script src="{v("/assets/js/voices.js")}"></script>\n</body>'))


def card() -> str:
    """The share image: the two names, and what each voice is made of."""
    a = (DOCS / 'assets').as_uri()
    return f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="{a}/css/fonts.css"><style>
  html, body {{ margin: 0; width: 1200px; height: 630px; overflow: hidden; }}
  body {{ font-family: 'DM Sans', sans-serif; color: #EAF1FF; background: radial-gradient(circle at 50% 0, #22335A 0, #0F1728 65%); }}
  p {{ position: absolute; margin: 0; left: 60px; right: 60px; text-align: center; font-weight: 700; color: #A8B6CF; }}
  .top {{ top: 52px; font-size: 40px; }} .foot {{ bottom: 48px; font-size: 36px; }} .foot b {{ color: #FFD28C; }}
  div {{ position: absolute; top: 146px; width: 515px; height: 330px; box-sizing: border-box; border-radius: 22px; border: 4px solid #EAF1FF;
        box-shadow: 9px 9px 0 #000; display: flex; flex-direction: column; align-items: center; justify-content: center; }}
  .a {{ left: 60px; background: #18233A; }} .b {{ right: 60px; background: #FFD28C; color: #14203A; border-color: #14203A; }}
  h1 {{ margin: 0; font-size: 98px; line-height: 1; letter-spacing: -.035em; font-weight: 800; }}
  span {{ margin-top: 20px; font-size: 40px; font-weight: 700; }} .a span {{ color: #8DBBFF; }}
</style></head><body><p class="top">Same anthem, two computer singers</p>
<div class="a"><h1>CHIMERA</h1><span>a simulated mouth</span></div><div class="b"><h1>CHiAKi</h1><span>a neural network</span></div>
<p class="foot">Switch between them <b>while they sing</b></p></body></html>'''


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
