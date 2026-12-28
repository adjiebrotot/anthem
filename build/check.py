"""Checks the engraving and the site.

    ~/.anthem-venv/bin/python build/check.py notes [--only argentina-anthem ...]   every engraved note vs song.json
    ~/.anthem-venv/bin/python build/check.py site                                 links, assets, JSON-LD, sitemap, PDFs
    ~/.anthem-venv/bin/python build/check.py sync [--only pla-march ...]          the scores against the MIDI they light up with

`notes` engraves each part as the build does, converts it to the MEI the site ships (build.to_mei), lets Verovio play
it back (renderToMIDI, which undoes the written transposition) and compares onset and pitch of every note with the arrangement's quantised notes. Tied continuations
are one note; a roll is one note. Any mismatch is listed.

`sync` reads docs/ alone (page folders, not slugs): the player lights a note at its beat in the shipped score while the
shipped MIDI sounds, so every written note has to begin where the MIDI has it. How well the page keeps up while it plays is
the browser's half of the question: node build/check-sync.cjs.
"""
from __future__ import annotations

import base64
import hashlib
import io
import json
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import mido  # noqa: E402
import verovio  # noqa: E402

from build import SKIP, to_mei  # noqa: E402
from data import guide_spec, load, load_anthems, load_descriptions, part_dynamics, part_spec  # noqa: E402
from engrave import DIV, build_score  # noqa: E402
import letters  # noqa: E402

DOCS = HERE.parent / 'docs'


def played(xml: str) -> set[tuple[int, int]]:
    tk = verovio.toolkit()
    tk.setOptions({'font': 'Leland'})
    tk.loadData(xml)
    mf = mido.MidiFile(file=io.BytesIO(base64.b64decode(tk.renderToMIDI())))
    out = set()
    for tr in mf.tracks:
        t = 0
        for msg in tr:
            t += msg.time
            if msg.type == 'note_on' and msg.velocity > 0:
                out.add((round(t * DIV / mf.ticks_per_beat), msg.note))
    return out


def expected(spec) -> set[tuple[int, int]]:
    out = set()
    for staff in spec.events_by_staff:
        for v in staff:
            for ev in v:
                for p in ev.pitches:
                    out.add((ev.start, p))
    return out


def check_notes(orch: Path, only: list[str] | None):
    anthems, descs = load_anthems(orch), load_descriptions(orch)
    bad = 0
    total = 0
    for slug in anthems:
        if slug in SKIP or (only and slug not in only) or not (orch / 'work' / slug / 'song.json').exists():
            continue
        arr = load(orch, slug, anthems, descs)
        common = dict(title='t', subtitle='', composer='', lyricist='', arranger='', bars=arr.bars, meters=arr.meters,
                      concert_fifths=arr.fifths, mode=arr.mode, tempo=[[0, 60]], rehearsal={}, keys=arr.keys)
        specs = [('melody', guide_spec(arr), {})] + [(p.track['name'], part_spec(arr, p, 'P1', p.track['name']),
                                                     part_dynamics(p)) for p in arr.parts]
        miss = []
        for name, spec, dyn in specs:
            xml = build_score(parts=[spec], dynamics={'P1': dyn}, multirest=True, **common)
            got, want = played(to_mei(xml, 't', 's', 'l', 'r')), expected(spec)
            # a tremolo (roll) note is played as repeated strokes: strokes inside it are not extra notes
            rolls = [(ev.start, ev.end, set(ev.pitches)) for st in spec.events_by_staff for v in st for ev in v
                     if ev.trem or spec.tremolo]
            if spec.drums:  # Verovio plays unpitched notes at their display position: compare onsets only
                got, want = {t for t, _ in got}, {t for t, _ in want}
                got = {t for t in got if t in want or not any(a < t < b for a, b, _ in rolls)}
            else:
                got = {(t, p) for t, p in got if (t, p) in want or not any(a < t < b and p in ps for a, b, ps in rolls)}
            total += len(want)
            if got != want:
                miss.append(f'  {name}: {len(want - got)} missing, {len(got - want)} extra, e.g. '
                            f'{sorted(want - got)[:3]} / {sorted(got - want)[:3]}')
        print(f'{slug}: {len(specs)} parts', 'ok' if not miss else 'MISMATCH')
        for m in miss:
            print(m)
        bad += len(miss)
    print(f'{total} notes checked, {bad} parts with mismatches')
    return bad == 0


NEAR = 0.3            # beats: the MIDI is played by people, a slow attack starts up to 0.2 early


def score_onsets(src: str, pitches: bool = False) -> tuple[list[tuple[float, int | None]], set[float]]:
    """(beat, pitch) of every note that starts in a score file, by the timemap the page follows (a note tied to the one
    before does not start), and the beats of its barlines."""
    mei = (DOCS / src.lstrip('/')).read_text(encoding='utf-8')
    tk = verovio.toolkit()
    tk.setOptions({'font': 'Leland', 'breaks': 'none'})
    tk.loadData(mei)
    tied = set(re.findall(r'<tie\b[^>]*\bendid="#([^"]+)"', mei))
    events = tk.renderToTimemap({'includeMeasures': True, 'includeRests': False})
    return ([(e['qstamp'], tk.getMIDIValuesForElement(i)['pitch'] if pitches else None)
             for e in events for i in e.get('on', []) if i not in tied],
            {round(e['qstamp'], 3) for e in events if e.get('measureOn')})


def sync_page(page: Path) -> list[str]:
    """What is out of step on one piece: its tempo map, its melody and each of its parts, against its orchestra MIDI."""
    from bisect import bisect
    from build import tempo_map
    country = page.parent.name
    h = page.read_text(encoding='utf-8')
    d = json.loads(re.search(r'id="amPlayer">(.*?)</script>', h, re.S).group(1))
    mid = DOCS / d['midi'].lstrip('/')
    errs = []
    if d['tempo'] != tempo_map(mid):
        errs.append(f'{country}: the tempo map in the page is not the one of {mid.name}: build it again')
    mf = mido.MidiFile(mid)
    channels: dict[int, list] = {}
    for tr in mf.tracks:
        t = port = 0
        for msg in tr:
            t += msg.time
            if msg.type == 'midi_port':
                port = msg.port
            elif msg.type == 'note_on' and msg.velocity:
                channels.setdefault(port * 16 + msg.channel, []).append((t / mf.ticks_per_beat, msg.note))

    def out_of_step(want: list, have: dict, name: str):
        """`have`: {pitch class or None: the beats where the MIDI starts it}"""
        lost = []
        for beat, pitch in want:
            beats = have.get(None if pitch is None else pitch % 12, [])
            k = bisect(beats, beat)
            if not any(abs(b - beat) <= NEAR for b in beats[max(0, k - 1):k + 1]):
                lost.append(beat)
        if len(lost) > max(1, 0.05 * len(want)):
            errs.append(f'{country}: {name}: {len(lost)} of {len(want)} notes light up where the MIDI has none, the first at beat {lost[0]:g}')

    # the tune by its pitches (any octave, any instrument): a score that has slipped by a beat or a bar shows here
    tune: dict = {}
    for ch, notes in channels.items():
        if ch % 16 != 9:
            for b, p in notes:
                tune.setdefault(p % 12, []).append(b)
    melody = d.get('voice') or next(iter(re.findall(r'data-src="([^"]+)"', (page.parent / 'melody' / 'index.html').read_text(encoding='utf-8'))), None)
    # every part on its own channel, and the full score on all of them. No part has a barline that the full score has not (it
    # has fewer: several bars of rest are one measure): so many notes sound at once in a full score that a lost bar shows only here
    full = re.search(r'data-src="([^"]+)"', h).group(1)
    files = {full: None}
    bars = score_onsets(full)[1]
    if melody:
        notes, own = score_onsets(melody, pitches=True)
        out_of_step(notes, {k: sorted(v) for k, v in tune.items()}, 'melody')
        if own - bars:
            errs.append(f'{country}: melody: a barline at beat {min(own - bars):g}, where the full score has none')
    for sub in sorted(page.parent.glob('*/index.html')):
        for tag in re.findall(r'<[^>]*\bdata-channel="[^>]*>', sub.read_text(encoding='utf-8')):
            src = re.search(r'\bdata-src="([^"]+)"', tag)
            if src:
                files[src.group(1)] = int(re.search(r'data-channel="(\d+)"', tag).group(1))
    for src, ch in files.items():
        beats = sorted({b for c, notes in channels.items() if ch in (None, c) for b, _p in notes})
        name = src.rsplit('/', 1)[-1].replace('.mei.xml', '')
        notes, own = score_onsets(src)
        out_of_step(notes, {None: beats}, name)
        if own - bars:
            errs.append(f'{country}: {name}: a barline at beat {min(own - bars):g}, where the full score has none')
    return errs


def check_sync(only: list[str] | None) -> bool:
    from multiprocessing import Pool
    pages = [p for p in sorted(DOCS.glob('*/index.html')) if (not only or p.parent.name in only) and 'id="scoreView"' in p.read_text(encoding='utf-8')]
    if only and len(pages) != len(set(only)):
        raise SystemExit(f'no score page for {", ".join(sorted(set(only) - {p.parent.name for p in pages}))} (page folders, not slugs)')
    with Pool() as pool:
        errs = [e for one in pool.imap(sync_page, pages) for e in one]
    for e in errs:
        print(' ', e)
    print(f'{len(pages)} pieces, ' + ('scores and MIDI in step' if not errs else f'{len(errs)} out of step'))
    return not errs


def check_site():
    import pages as pg
    errs = []
    pages = [p for p in sorted(DOCS.rglob('index.html')) if 'privacy' not in p.parts]
    for p in pages:
        h = p.read_text()
        for ref in re.findall(r'(?:href|src|value)="(/[^"#?]*)"', h):
            f = DOCS / ref.lstrip('/')
            if ref.endswith('/'):
                f = f / 'index.html'
            if not f.exists():
                errs.append(f'{p.relative_to(DOCS)}: broken {ref}')
        for js in re.findall(r'<script type="application/ld\+json">(.*?)</script>', h, re.S):
            try:
                json.loads(js)
            except Exception as ex:
                errs.append(f'{p.relative_to(DOCS)}: JSON-LD {ex}')
        if h.count('rel="canonical"') != 1:
            errs.append(f'{p.relative_to(DOCS)}: canonical count')
        if '—' in re.sub(r'<script.*?</script>', '', h, flags=re.S):
            errs.append(f'{p.relative_to(DOCS)}: em-dash in copy')
    sm = (DOCS / 'sitemap.xml').read_text() if (DOCS / 'sitemap.xml').exists() else ''
    locs = re.findall(r'<loc>(.*?)</loc>', sm)
    n_pages = len([p for p in pages if 'name="robots" content="noindex' not in p.read_text()])
    if len(locs) != n_pages:
        errs.append(f'sitemap has {len(locs)} urls, site has {n_pages} pages')
    # the score files each page draws (and each PDF button prints), the MIDI and SoundFont files the players play
    buttons, players = 0, 0
    vocal_seen: dict = {}
    # CHiAKi's files (build/chiaki.py): every part whole, nothing left over from an older version
    here = DOCS / 'assets' / 'chiaki'
    chiaki = json.loads((here / 'manifest.json').read_text())
    parts = [q for f in chiaki['files'].values() for q in f['parts']]
    for name, size, sha in parts:
        f = here / name
        if not f.exists() or f.stat().st_size != size or hashlib.sha256(f.read_bytes()).hexdigest() != sha:
            errs.append(f'assets/chiaki/{name}: missing or damaged (build/chiaki.py)')
    for f in {x.name for x in here.glob('*.bin')} - {q[0] for q in parts}:
        errs.append(f'assets/chiaki/{f}: not in the manifest')
    for p in pages:
        h = p.read_text()
        for src in set(re.findall(r'data-src="([^"]+)"', h)):
            buttons += 1
            f = DOCS / src.lstrip('/')
            if not f.exists():
                errs.append(f'{p.relative_to(DOCS)}: missing score file {src}')
            elif '<mei' not in f.read_text()[:400]:
                errs.append(f'{p.relative_to(DOCS)}: {src} is not MEI')
        m = re.search(r'<script type="application/json" id="amPlayer">(.*?)</script>', h, re.S)
        if 'id="scoreView"' in h:
            if not m:
                errs.append(f'{p.relative_to(DOCS)}: score without player data')
            else:
                d = json.loads(m.group(1))
                players += 1
                for f in [d.get('midi', '')] + d.get('sf', []):
                    if not f or not (DOCS / f.lstrip('/')).exists():
                        errs.append(f'{p.relative_to(DOCS)}: player file missing: {f!r}')
                if not d.get('sf'):
                    errs.append(f'{p.relative_to(DOCS)}: player without SoundFont files')
                if not d.get('tempo') or d['tempo'][0][:2] != [0, 0]:
                    errs.append(f'{p.relative_to(DOCS)}: tempo map does not start at beat 0')
                # the voice (Vocal): its notes and words, the melody it adds to the score, its engine and scripts
                # (a song with no words has none of these, and no Vocal button)
                vf = [d.get(k, '') for k in ('vocal', 'voice', 'vocalJs', 'vocalWorklet', 'vocalWasm')]
                if not any(vf) and 'class="pl-vocal"' in h:
                    errs.append(f'{p.relative_to(DOCS)}: a Vocal button with no voice')
                for f in (vf if any(vf) else []):
                    if not f or not (DOCS / f.split('?')[0].lstrip('/')).exists():
                        errs.append(f'{p.relative_to(DOCS)}: voice file missing: {f!r}')
                # the second singer (chiaki.js): its scripts, the menu, and the credit, version and terms its licence asks for
                ck = d.get('chiaki') or {}
                if bool(ck) != any(vf) or bool(ck) != ('class="pl-singer"' in h):
                    errs.append(f'{p.relative_to(DOCS)}: the singer menu and the player data do not agree')
                if h.count(f'</select>\n    <a class="pl-help" href="{pg.VOICES_URL}"') != h.count('class="pl-singer"'):
                    errs.append(f'{p.relative_to(DOCS)}: no ? button beside the singer menu')
                for f in (ck.get(k, '') for k in (('js', 'words', 'worker', 'manifest') if ck else ())):
                    if not f or not (DOCS / f.split('?')[0].lstrip('/')).exists():
                        errs.append(f'{p.relative_to(DOCS)}: voice file missing: {f!r}')
                if ck and not (f'Vocal: CHiAKi (DiffSinger), voicebank version {chiaki["version"]}' in h
                               and 'chiaki.ch/en/character/chiaki#chiaki-terms' in h):
                    errs.append(f'{p.relative_to(DOCS)}: no credit, version or terms for CHiAKi')
                if vf[0] and (DOCS / vf[0].lstrip('/')).exists():
                    if vf[0] not in vocal_seen:
                        vocal_seen[vf[0]] = json.loads((DOCS / vf[0].lstrip('/')).read_text())
                    if not vocal_seen[vf[0]].get('notes'):
                        errs.append(f'{p.relative_to(DOCS)}: the voice has no notes to sing ({vf[0]})')
                # Lyrics in other languages (build/lyrics): each a melody file and a voice on the same notes, and the picker
                langs = d.get('langs') or []
                if bool(langs) != ('id="langSel"' in h):
                    errs.append(f'{p.relative_to(DOCS)}: the Lyrics picker and the player data do not agree')
                for x in langs:
                    for f in (x.get('voice'), x.get('vocal')):
                        if not f or not (DOCS / f.lstrip('/')).exists():
                            errs.append(f'{p.relative_to(DOCS)}: lyrics file missing ({x.get("name")}): {f!r}')
                    vj = DOCS / (x.get('vocal') or '-').lstrip('/')
                    if vj.exists() and vf[0] and (DOCS / vf[0].lstrip('/')).exists():
                        n = len(json.loads(vj.read_text()).get('notes', []))
                        if n != len(vocal_seen[vf[0]].get('notes', [])):
                            errs.append(f'{p.relative_to(DOCS)}: the {x.get("name")} voice sings {n} notes, not the melody\'s')
    # every anthem's country has a flag file
    for v in json.loads((HERE / 'manifest.json').read_text()).values():
        code = pg.FLAGS.get(v['country_slug'])
        if not code or not (DOCS / 'assets' / 'img' / 'flags' / f'{code}.svg').exists():
            errs.append(f'no flag for {v["country_slug"]} (FLAGS in build/pages.py, docs/assets/img/flags/)')
    if list(DOCS.rglob('*.pdf')):
        errs.append('PDF files in docs/ (they are made in the browser)')
    # what a PDF is made with (pdf.js): its fonts, and the outlines of the words those fonts do not hold
    pdf_js = (DOCS / 'assets' / 'js' / 'pdf.js').read_text(encoding='utf-8')
    for name in re.findall(r"'((?:serif|sans|music)[\w-]*)'", re.search(r'FILES = \[(.*?)\]', pdf_js).group(1)):
        if not (letters.OUT / f'{name}.ttf').exists():
            errs.append(f'missing {name}.ttf in docs/assets/fonts/pdf/ (build/letters.py --fonts)')
    drawn = re.search(r'DRAWN = /(.*?)/;', pdf_js).group(1)
    if drawn.encode().decode('unicode_escape') != letters.DRAWN.pattern:
        errs.append('pdf.js DRAWN and letters.py TEXT differ')
    for f in DOCS.rglob('*.mei.xml'):
        need, have = letters.words(f.read_text(encoding='utf-8')), letters.letters_file(f)
        lost = set(need) - set(json.loads(have.read_text(encoding='utf-8')) if have.exists() else {})
        if lost:
            errs.append(f'{f.relative_to(DOCS)}: {len(lost)} words without outlines for the PDF (build/letters.py)')
    for f in (DOCS / 'assets' / 'js' / 'vendor' / 'spessasynth.js', DOCS / 'assets' / 'js' / 'vendor' / 'spessasynth_processor.min.js'):
        if not f.exists():
            errs.append(f'missing {f.relative_to(DOCS)} (node build/synth.mjs)')
    if list(DOCS.rglob('*.webp')):
        errs.append('page images (.webp) in docs/ (the score is drawn in the browser)')
    size = sum(f.stat().st_size for f in DOCS.rglob('*') if f.is_file())
    print(f'{len(pages)} pages, {buttons} score files, {players} pages with the player, {len(locs)} sitemap urls, '
          f'docs/ = {size / 1048576:.0f} MB')
    for e in errs:
        print(' ', e)
    print('site ok' if not errs else f'{len(errs)} problems')
    return not errs


if __name__ == '__main__':
    what = sys.argv[1] if len(sys.argv) > 1 else 'notes'
    orch = Path(next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--orchestra=')),
                     str(HERE.parent.parent / 'anthem-orchestra')))
    only = sys.argv[sys.argv.index('--only') + 1:] if '--only' in sys.argv else None
    ok = check_notes(orch, only) if what == 'notes' else check_sync(only) if what == 'sync' else check_site()
    sys.exit(0 if ok else 1)
