"""Reads one arrangement from an anthem-orchestra checkout: notes, meter, key, tempo, sections, facts, velocities."""
from __future__ import annotations

import json
import math
import re
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path

import mido

from engrave import COMPOUND, DIV, Event, PartSpec, _snap, beat_unit, dynamics_marks, find_rolls, key_fifths, let_ring, quantise, voices
from instruments import BY_SLUG, Instrument, instrument_of, is_tremolo, technique_text


def slugify(text: str) -> str:
    t = unicodedata.normalize('NFKD', text.replace('ə', 'e').replace('Ə', 'E')).encode('ascii', 'ignore').decode()   # Azərbaycan
    return re.sub(r'[^a-z0-9]+', '-', t.lower()).strip('-')


def load_anthems(orch: Path) -> dict:
    src = (orch / 'work/youtube/anthems.py').read_text(encoding='utf-8')
    env: dict = {}
    exec(compile(src, 'anthems.py', 'exec'), {'__builtins__': {'dict': dict}}, env)  # our own data file
    from songs import SONGS      # pieces that are not anthems (songs.py), where anthem-orchestra has them
    return {**env['ANTHEMS'], **{k: v for k, v in SONGS.items() if (orch / 'work' / k / 'song.json').exists()}}


def load_descriptions(orch: Path) -> dict[str, dict]:
    """Overview row per arrangement from DESCRIPTIONS.md: key, length, parts, character, leading colours."""
    out = {}
    text = (orch / 'output/orchestra/DESCRIPTIONS.md').read_text(encoding='utf-8')
    for line in text.splitlines():
        m = re.match(r'\| \[([^\]]+)\]\(#[^)]*\) \| ([^|]+) \| ([^|]+) \| (\d+) \| ([^|]+) \| ([^|]+) \| ([^|]+?) *(?:\||$)', line)   # Morocco's row has no closing pipe
        if m:
            name, keymeter, length, parts, character, leads, left = (g.strip() for g in m.groups())
            out[name] = dict(key_meter=keymeter, length=length, parts=int(parts), character=character,
                             leads=leads, left_out=left)
    # the measured tempo per slug: "about N BPM" lines in the youtube copy are built from these facts
    return out


@dataclass
class Part:
    track: dict
    inst: Instrument
    qnotes: list           # (start, end, pitch) in divisions
    vel: dict              # (start, pitch) -> velocity
    export_index: int      # track index in the exported MIDI (for the part MIDI)
    src: list = field(default_factory=list)    # the notes quantised (rolls merged), in qnotes order
    rolls: set = field(default_factory=set)    # (start division, pitch) of notes that are rolls


@dataclass
class Arrangement:
    slug: str              # anthem-orchestra slug (argentina-anthem)
    country_slug: str      # site slug (argentina)
    meta: dict             # anthems.py entry
    desc: dict             # DESCRIPTIONS overview row
    song: dict
    bars: list                        # every bar: (its first division, its length)
    meters: dict                      # {division at a barline: (beats, beat type)}, from the exported MIDI
    key: str
    fifths: int
    mode: str
    tempo: list
    parts: list[Part] = field(default_factory=list)
    rehearsal: dict = field(default_factory=dict)
    keys: dict = field(default_factory=dict)       # key changes: division -> (fifths, mode)
    guide: list = field(default_factory=list)      # (start, end, pitch)
    lyrics: dict = field(default_factory=dict)     # guide note index -> lyric dict
    sung: list = field(default_factory=list)       # every lyric syllable: text, word_end, line, line_end, notes (guide indexes)
    langs: list = field(default_factory=list)      # the words in other languages: code, name, credit, source, lyrics, sung
    export_mid: Path | None = None
    chorus_mid: Path | None = None
    srt: Path | None = None


def _export_notes(path: Path) -> tuple[list[str], list[list[tuple[float, int, int]]], int]:
    mf = mido.MidiFile(path)
    ppq = mf.ticks_per_beat
    names, notes = [], []
    for tr in mf.tracks:
        name, t, on, ns = None, 0, {}, []
        for msg in tr:
            t += msg.time
            if msg.type == 'track_name':
                name = msg.name
            elif msg.type == 'note_on' and msg.velocity > 0:
                ns.append((t / ppq, msg.note, msg.velocity))
        names.append(name)
        notes.append(ns)
    return names, notes, ppq


def time_signatures(path: Path) -> list[tuple[int, int, int]]:
    """[(division, beats, beat type)] of the exported MIDI. song.json holds one meter only: a piece whose meter changes
    (6/8 with single 9/8 bars) is arranged on a grid of short bars, and its MIDI has the real signatures."""
    mf = mido.MidiFile(path)
    out, t = {}, 0
    for msg in mido.merge_tracks(mf.tracks):
        t += msg.time
        if msg.type == 'time_signature':
            out[round(t * DIV / mf.ticks_per_beat)] = (msg.numerator, msg.denominator)
    return [(at, *m) for at, m in sorted(out.items())]


def bar_lines(signatures: list[tuple[int, int, int]], end: int) -> tuple[list, dict]:
    """Every bar up to `end` as (first division, length), and the meters: {division: (beats, beat type)}."""
    assert signatures and signatures[0][0] == 0, 'the MIDI file needs a time signature at its start'
    bars, meters, t, bar = [], {}, 0, 0
    todo = list(signatures)
    while t < end:
        if todo and todo[0][0] <= t:
            at, num, den = todo.pop(0)
            assert at == t, f'the time signature at division {at} is not at a barline'
            bar = num * 4 * DIV // den
            meters[t] = (num, den)
        bars.append((t, bar))
        t += bar
    return bars, meters


def end_rolls(qnotes: list, rolls: set) -> list:
    """6/8 and the like: a roll lasts to the end of its eighth (or to the next note), not to its last stroke, whose place inside
    the eighth would have to be written as a triplet."""
    onsets = sorted({s for s, _e, _p in qnotes})
    out = []
    for s, e, p in qnotes:
        if (s, p) in rolls:
            e = min([-(-e // 12) * 12] + [o for o in onsets if o >= e][:1])
        out.append((s, e, p))
    return out


def _match_velocities(track_notes: list[dict], export: list[tuple[float, int, int]]) -> dict:
    pool: dict[int, list] = {}
    for b, p, v in export:
        pool.setdefault(p, []).append([b, v, False])
    out = {}
    for n in track_notes:
        cands = pool.get(n['pitch'], [])
        best = None
        for c in cands:
            if not c[2] and abs(c[0] - n['on']) < 0.4 and (best is None or abs(c[0] - n['on']) < abs(best[0] - n['on'])):
                best = c
        if best:
            best[2] = True
            out[(round(n['on'], 4), n['pitch'])] = best[1]
    return out


def form_keys(f: Path) -> list:
    """Key changes from form.txt's sections ("verse1 15-24 A"), [[source bar, key], ...], where the source MIDI has
    no key signatures (Friendly Father, a piano MIDI): the hand-reviewed section keys."""
    out = []
    if not f.exists():
        return out
    for line in f.read_text().splitlines():
        m = re.match(r'\s*\S+\s+(\d+)-\d+\s+([A-G][#b]?m?)\b', re.split(r'(?:^|\s)#', line)[0])
        if m and (not out or out[-1][1] != m.group(2)):
            out.append([int(m.group(1)), m.group(2)])
    return out


def load(orch: Path, slug: str, anthems: dict, descs: dict) -> Arrangement:
    w = orch / 'work' / slug
    song = json.loads((w / 'song.json').read_text())
    ana = json.loads((w / 'analysis.json').read_text())
    meta = anthems[slug]
    c = meta['country']
    plain = re.sub(r'\s*\(.*?\)', '', re.sub(r'^the\s+', '', c, flags=re.I))
    desc = descs.get(meta.get('desc', '')) or descs.get(c) or descs.get(plain) or next((v for k, v in descs.items() if plain.lower() in k.lower()), {})
    num, den = song['clock']['meter']
    qpb = num * 4 / den                               # quarters in a bar of song.json's one meter
    ks = ana.get('key_signatures') or (form_keys(w / 'form.txt') if meta.get('page') else [])   # songs.py pieces
    key = ks[0][1] if ks else (desc.get('key_meter', 'C major').split(' ')[0])
    fifths, mode = key_fifths(key)
    arr = Arrangement(slug=slug, country_slug=meta.get('page') or slugify(meta['country']), meta=meta, desc=desc, song=song,
                      bars=[], meters={}, key=key, fifths=fifths, mode=mode,
                      tempo=song['clock']['tempo'])
    exp = orch / 'output/orchestra' / f'{slug}.mid'
    arr.export_mid = exp
    ch = orch / 'output/orchestra' / f'{slug}-chorus.mid'
    arr.chorus_mid = ch if ch.exists() else None
    srt = orch / 'output/orchestra' / f'{slug}.srt'
    arr.srt = srt if srt.exists() else None
    names, enotes, _ = _export_notes(exp)
    signatures = time_signatures(exp)
    compound = any(beat_unit(n, d) == COMPOUND for _, n, d in signatures)
    used = set()
    last_end = 0
    for t in song['tracks']:
        if not t['notes']:
            continue
        inst = instrument_of(t)
        idx = next((i for i, n in enumerate(names) if n == t['name'] and i not in used), None)
        if idx is not None:
            used.add(idx)
        vel = _match_velocities(t['notes'], enotes[idx]) if idx is not None else {}
        notes = t['notes']
        if t.get('drums') or inst.slug == 'timpani':
            notes = find_rolls(notes)
        src = sorted(notes, key=lambda n: (n['on'], n['pitch']))
        q = quantise(src, drums=bool(t.get('drums')))
        rolls = {(_snap(n['on']), n['pitch']) for n in src if n.get('roll')}
        if compound:
            q = end_rolls(q, rolls)
        arr.parts.append(Part(track=t, inst=inst, qnotes=q, vel=vel, export_index=idx, src=src, rolls=rolls))
        last_end = max(last_end, max(e for _s, e, _p in q))
    bar = round(qpb * DIV)
    arr.bars, arr.meters = bar_lines(signatures, max(song['clock']['bars'] * bar, last_end))
    # rehearsal letters at section starts (not the first)
    letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    k = 0
    for sec in song['sections']:
        if sec['start_bar'] > 0:
            arr.rehearsal[sec['start_bar'] * bar] = letters[k % 26] + ('' if k < 26 else str(k // 26))
            k += 1
    # guide melody and lyrics
    g = json.loads((w / 'guide.json').read_text())['notes']
    # key changes: a source bar -> the arrangement bar through the tune (the i-th source note is the i-th guide note)
    src_mel = sorted(ana['melody']['notes'], key=lambda n: (n[0], n[2]))
    gsorted = sorted(g, key=lambda n: (n[0], n[2]))
    for kbar, kname in ks[1:]:
        if len(src_mel) != len(gsorted):
            break
        start = (kbar - 1) * qpb
        i = next((k for k, n in enumerate(src_mel) if n[0] >= start - 1e-6), None)
        if i is None:
            continue
        at = gsorted[i][0] - (src_mel[i][0] - start)       # arrangement beat of that source barline
        mbar = round(at / qpb)
        arr.keys[mbar * bar] = key_fifths(kname)
    gnotes = [dict(on=n[0], duration=n[1], pitch=n[2]) for n in g]
    arr.guide = quantise(gnotes)
    lm = w / 'lyrics-map.json'
    if lm.exists():
        order = sorted(range(len(gnotes)), key=lambda i: (gnotes[i]['on'], gnotes[i]['pitch']))
        pos = {orig: k for k, orig in enumerate(order)}  # guide index -> quantised index
        lines = json.loads(lm.read_text())['lines']
        arr.lyrics, arr.sung = place_lyrics(lines, pos)
        adjust_song_lyrics(arr)
        # the words in other languages (build/lyrics/<slug>.<code>.txt), on the same notes
        for f in sorted((Path(__file__).parent / 'lyrics').glob(f'{slug}.*.txt')):
            tr = read_translation(f, lines)
            tr['lyrics'], tr['sung'] = place_lyrics(tr.pop('lines'), pos)
            arr.langs.append(tr)
    return arr


# scripts whose split words take a hyphen between the syllables, as the Latin letters under them do; Chinese, Korean,
# Japanese, Thai, Lao, Khmer and Burmese print the syllables alone, Arabic letters show that a word goes on by their form
HYPHENED = ('CYRILLIC', 'GREEK', 'HEBREW', 'ETHIOPIC', 'DEVANAGARI', 'BENGALI', 'SINHALA')
# Arabic letters that never join the letter after them
UNJOINED = set('\u0621\u0622\u0623\u0624\u0625\u0627\u0629\u062f\u0630\u0631\u0632\u0648\u0649\u0671\u0688\u0689\u0691\u0693\u0696\u0698\u06c7\u06d2')
ZWJ, RLM = '\u200d', '\u200f'
PUNCTUATION = ' .,!؟،؛' + RLM
RU = dict(zip('абвгдёжзийклмнопрстуфхцчшщъыьэюя',
              ['a', 'b', 'v', 'g', 'd', 'yo', 'zh', 'z', 'i', 'y', 'k', 'l', 'm', 'n', 'o', 'p', 'r', 's', 't', 'u', 'f',
               'kh', 'ts', 'ch', 'sh', 'shch', '', 'y', '\u2019', 'e', 'yu', 'ya']))


def script_of(text: str) -> str:
    """The Unicode name of the script of the first letter: 'ARABIC', 'HANGUL' ..."""
    return next((unicodedata.name(c, '?').split()[0] for c in text if c.isalpha()), '')


def romanise_russian(sylls: list) -> list[str]:
    """Russian syllables in Latin letters: е is ye at the start of a word and after a vowel, ь or ъ, else e."""
    out, before = [], ''
    for s in sylls:
        t = ''
        for c in s['text']:
            low = c.lower()
            r = RU.get(low, c) if low != 'е' else ('ye' if not before.isalpha() or before in 'аеёиоуыэюяйьъ' else 'e')
            t += r.capitalize() if c != low else r
            before = low
        out.append(t)
        if s['word_end']:
            before = ''
    return out


# About how wide the letters are, in em. Verovio lays the words out with the widths of Latin letters and takes every
# other character for half an em, so a syllable of wide letters ran into the next one (reserve_width)
EM = dict(HANGUL=1, CJK=1, HIRAGANA=1, KATAKANA=1, CYRILLIC=.5, GREEK=.52, HEBREW=.58, ARABIC=.58, DEVANAGARI=.64,
          BENGALI=.55, SINHALA=.8, THAI=.66, LAO=.7, KHMER=.66, MYANMAR=.7, ETHIOPIC=.7)
EM_WIDE = {.5: '।።፣។', .62: 'ေ', .7: 'жыюмљфωφψІВКНДАЕЗБРСУТОПЎХҚҰЕΣΑΕΠΚΟΜ', .75: 'ෙේោះ', .8: 'шщআ', .9: 'ЖМआछយសហ',
           1: 'سشصضطظШЩໜໝញភ', 1.15: 'ණណෝොကဆညတထဘယလသအ'}
EM_LETTER = {c: w for w, letters in EM_WIDE.items() for c in letters}


def em_width(text: str) -> float:
    w, before = 0.0, ''
    for c in text:
        cat = unicodedata.category(c)
        if before in ('\u17d2', '\u1039'):     # a Khmer or Burmese letter under the one before
            pass
        elif c in EM_LETTER:
            w += EM_LETTER[c]
        elif cat[0] == 'L':
            w += EM.get(unicodedata.name(c, '?').split()[0], .5)
        elif cat == 'Mc':
            w += .42
        elif cat[0] in 'PZ':
            w += 1 if unicodedata.east_asian_width(c) in 'WF' else .3
        before = c
    # an Arabic letter that ends its word has its long tail
    return w + (.3 if text.rstrip(PUNCTUATION)[-1:] in tuple('بتثپفقسشصض') else 0)


def reserve_width(text: str, under: str, line_after: bool) -> str:
    """Zero-width spaces after a syllable that is wider than Verovio thinks (it keeps half an em for each), unless the
    romanised syllable under it is as wide and no hyphen or hold line (`line_after`) is drawn from its end."""
    short = em_width(text) - len(text) * .5 - .08
    if short <= 0 or (not line_after and em_width(text) <= len(under) * .4):
        return text
    return text + '\u200b' * math.ceil(short / .5)


def own_script(sylls: list) -> list[dict] | None:
    """The line in the language's own script, one entry a syllable ({'text', 'syllabic'}; an empty text where the script
    writes nothing), or None when its words are in Latin letters only."""
    if not any(s.get('shown') for s in sylls):
        return None
    script = script_of(''.join(s.get('shown', '') for s in sylls))
    out, inside = [], False             # inside: the syllable goes on with the word of the one before
    for i, s in enumerate(sylls):
        text, goes_on = s.get('shown', ''), not s.get('shown_end', True)
        syl = {(0, 0): 'single', (0, 1): 'begin', (1, 1): 'middle', (1, 0): 'end'}[inside, goes_on]
        if script == 'ARABIC' and goes_on:
            # a word split between two notes keeps the joined form of its letters
            a, b = [c for c in text if c.isalpha()], [c for c in sylls[i + 1].get('shown', '') if c.isalpha()]
            if a and b and a[-1] not in UNJOINED and b[0] != '\u0621':
                text += ZWJ
                sylls[i + 1] = dict(sylls[i + 1], shown=ZWJ + sylls[i + 1]['shown'])
        if script in ('ARABIC', 'HEBREW') and text and not text[-1].isalpha() and text[-1] != ZWJ:
            text += RLM                 # the comma after a word stands on its left
        out.append(dict(text=text, syllabic=syl if script in HYPHENED else 'single'))
        inside = goes_on
    return out


def place_lyrics(lines: list, pos: dict) -> tuple[dict, list]:
    """A lyrics map's lines on the quantised guide: the score's lyric per note (text, syllabic, extend; `under`, a second
    line of words) and the syllables the voice sings (text, word end, line, line end, notes)."""
    lyrics, sung = {}, []
    for line in lines:
        sylls = [s for s in line['syllables'] if s.get('notes')]
        shown, latin = sylls, None
        if script_of(''.join(s['text'] for s in sylls)) == 'CYRILLIC':  # sung from the Cyrillic (Russian): romanised here
            shown = [dict(s, shown=s['text'].replace('‿', ' '), shown_end=s['word_end']) for s in sylls]
            latin = romanise_russian(sylls)
        top = own_script(list(shown))
        for si, s in enumerate(sylls):
            prev_end = si == 0 or sylls[si - 1].get('word_end', True)
            if prev_end and s['word_end']:
                syl = 'single'
            elif prev_end:
                syl = 'begin'
            elif s['word_end']:
                syl = 'end'
            else:
                syl = 'middle'
            first = pos.get(s['notes'][0])
            if first is not None:
                # two syllables on one note (build/lyrics "‿") print with a space, as the French elisions do: the
                # engraver's elision sign overlaps the next syllable
                lyrics[first] = dict(text=(latin[si] if latin else s['text']).replace('‿', ' '), syllabic=syl,
                                     extend=len(s['notes']) > 1)
                if top:    # words in another script ("= ..." in the lyrics file): shown, the sung text under them
                    # Verovio takes a Hangul letter for half its width and starts the hold line inside it: only the
                    # sung text under it carries the line
                    hangul = script_of(top[si]['text']) == 'HANGUL'
                    hold = len(s['notes']) > 1 and not hangul
                    text = reserve_width(top[si]['text'], lyrics[first]['text'],
                                         hold or top[si]['syllabic'] in ('begin', 'middle'))
                    lyrics[first] = dict(top[si], text=text, extend=hold, under=lyrics[first])
            notes = [pos[i] for i in s['notes'] if i in pos]
            if notes:     # the voice (build/vocal.mjs): the syllable on its first note, held over the rest
                sung.append(dict(text=s['text'], word_end=bool(s['word_end']), line=line['n'],
                                 line_end=si == len(sylls) - 1, notes=notes))
    return lyrics, sung


def adjust_song_lyrics(arr: Arrangement) -> None:
    """Keep local corrections together for the lead sheet and the optional singing voice."""
    # Corrections to the supplied syllables. Keep the same attacks, including held vowels.
    edits = {
        'home': (('where', 'e', 'ver'), ('wher', 'ev', 'er')),
        'the-road-ahead': (('e', 'vry'), ('e', 'very')),
        'asean-anthem': (('Look', "'in"), ('Look', 'ing')),
        'wo-he-wo-de-zuguo': (('wéi', 'xiào,'), ('wēi', 'xiào,')),
        'i-am-australian': (('red', 'soil'), ('red', 'soil')),
    }
    if arr.slug in edits:
        old, new = edits[arr.slug]
        for i in range(len(arr.sung) - len(old) + 1):
            group = arr.sung[i:i + len(old)]
            if tuple(s['text'] for s in group) != old:
                continue
            for s, text in zip(group, new):
                lyric = arr.lyrics[s['notes'][0]]
                s['text'] = lyric.get('under', lyric)['text'] = text
                if arr.slug == 'i-am-australian':  # two separate words
                    lyric['syllabic'] = 'single'
                    s['word_end'] = True

    # Source beat, repeat beat and length in quarters. The optional voice follows
    # the repeated tune even when a solo instrument plays it in the orchestration.
    repeats = {'maju-tak-gentar': (24, 128, 32), 'bagimu-negeri': (12, 48, 16),
               'wo-de-zuguo': (84, 224, 12)}
    if arr.slug not in repeats:
        return
    start, repeat, length = repeats[arr.slug]

    def passage(beat):
        return [(i, t - beat * DIV, pitch) for i, (t, _, pitch) in enumerate(arr.guide)
                if beat * DIV <= t < (beat + length) * DIV]

    src, dst = passage(start), passage(repeat)
    # My Motherland's export stops on the first syllable of bar 59.
    # Reprise the first refrain's closing line until a complete map is supplied.
    final = arr.slug == 'wo-de-zuguo'
    if not src or len(src) != len(dst) or any(a != b or (not final and p != q)
            for (_, a, p), (_, b, q) in zip(src, dst)):
        return
    mapping = {a[0]: b[0] for a, b in zip(src, dst)}
    targets = set(mapping.values())
    present = [s for s in arr.sung if targets.intersection(s['notes'])]
    if final:
        if len(present) != 1 or present[0]['text'] != 'tǔ' or present[0]['notes'] != [dst[0][0]]:
            return
    elif present:
        return
    source = [s for s in arr.sung if s['notes'][0] in mapping]
    if [i for s in source for i in s['notes']] != list(mapping):
        return
    for s in present:
        arr.sung.remove(s)
    for s in source:
        indices = [mapping[i] for i in s['notes']]
        arr.lyrics[indices[0]] = arr.lyrics[s['notes'][0]].copy()
        arr.sung.append(dict(s, notes=indices))
    arr.sung.sort(key=lambda s: s['notes'][0])


def read_translation(path: Path, lines: list) -> dict:
    """build/lyrics/<slug>.<code>.txt: the words in another language, sung on the original's notes. Header lines
    `name:`, `credit:` and `source:` (and `original:`, the language of the original words where the anthem's language
    names several; with a bracket, the picker shows it as written, else with " (original)"), then one line of words per line of the lyrics map, numbered as there:
    `12 er-kämpft das Men-schen-recht!`. Words are split into syllables with "-", one syllable a note; "_" holds the
    syllable before over the next note; "‿" sings two syllables on one note. Each line must fill its notes. A line
    `12= ...` under a line gives its words in Chinese characters, one a syllable: the score shows them, with the
    sung (pinyin) words under them."""
    code = path.name.split('.')[-2]
    head, words, shown = {}, {}, {}
    for raw in path.read_text().splitlines():
        s = raw.strip()
        if not s or s.startswith('#'):
            continue
        m = re.match(r'(name|credit|source|original):\s*(.*)$', s)
        if m:
            head[m.group(1)] = m.group(2).strip()
            continue
        m = re.match(r'(\d+)=\s*(.*)$', s)
        if m:
            shown[int(m.group(1))] = m.group(2)
            continue
        m = re.match(r'(\d+)\s+(.*)$', s)
        if not m:
            raise SystemExit(f'{path.name}: not a numbered line: {s}')
        words[int(m.group(1))] = m.group(2)
    out = []
    for line in lines:
        notes = [i for s in line['syllables'] for i in s.get('notes', [])]
        if line['n'] not in words:
            raise SystemExit(f'{path.name}: line {line["n"]} is missing')
        sylls = []
        for chunk in words[line['n']].split():
            parts = chunk.split('-')
            for k, part in enumerate(parts):
                if part == '_':
                    if not sylls:
                        raise SystemExit(f'{path.name}: line {line["n"]} starts with "_"')
                    sylls[-1]['n'] += 1
                    continue
                sylls.append(dict(text=part, word_end=all(q == '_' for q in parts[k + 1:]), n=1))
        if sum(s['n'] for s in sylls) != len(notes):
            raise SystemExit(f'{path.name}: line {line["n"]} has {sum(s["n"] for s in sylls)} notes of words, '
                             f'the melody {len(notes)}: {words[line["n"]]}')
        k = 0
        for s in sylls:
            s['notes'] = notes[k:k + s.pop('n')]
            k += len(s['notes'])
        if line['n'] in shown:   # one character a syllable ("‿" two); punctuation stays with the character before
            chars = re.findall(r'[\u3400-\u9fff][^\u3400-\u9fff]*', shown[line['n']].strip())
            if len(chars) != sum(1 + s['text'].count('‿') for s in sylls):
                raise SystemExit(f'{path.name}: line {line["n"]} shows {len(chars)} characters for '
                                 f'{sum(1 + s["text"].count("‿") for s in sylls)} syllables: {shown[line["n"]]}')
            for s in sylls:
                n = 1 + s['text'].count('‿')
                s['shown'], chars = ''.join(chars[:n]).strip(), chars[n:]
        out.append(dict(n=line['n'], syllables=sylls))
    extra = sorted((set(words) | set(shown)) - {line['n'] for line in lines})
    if extra:
        raise SystemExit(f'{path.name}: no line {extra[0]} in the lyrics map')
    for k in ('name', 'credit', 'source'):
        if not head.get(k):
            raise SystemExit(f'{path.name}: no {k}: line')
    return dict(code=code, lines=out, **head)


ABBR = {'piccolo': 'Picc.', 'flute': 'Fl.', 'oboe': 'Ob.', 'clarinet': 'Cl.', 'bassoon': 'Bsn.', 'horn': 'Hn.',
        'trumpet': 'Tpt.', 'trombone': 'Tbn.', 'tuba': 'Tba.', 'timpani': 'Timp.', 'percussion': 'Perc.', 'glockenspiel': 'Glk.', 'harp': 'Hp.',
        'piano': 'Pno.', 'choir': 'Ch.', 'violin': 'Vln.', 'viola': 'Vla.', 'cello': 'Vc.', 'double-bass': 'Cb.'}


def abbreviation(name: str, inst: Instrument) -> str:
    """The staff name on the second and later systems: 'Violins II' -> 'Vln. II', 'Horns (tune)' -> 'Hn. (tune)',
    'Tambourine' -> 'Tamb.' (a percussion part named after its instrument)."""
    base = ABBR.get(inst.slug, name[:4] + '.')
    m = re.search(r'\b(I{1,3}|IV|\d)$', name)
    extra = m.group(1) if m else ''
    paren = re.search(r'(\([^)]*\))', name)
    if inst.slug == 'percussion' and not re.search(r'percussion', name, re.I):
        base = re.sub(r'\s*\(.*?\)', '', name)
        known = {'snare drum': 'S.D.', 'bass drum': 'B.D.', 'cymbals': 'Cym.', 'cymbal': 'Cym.', 'triangle': 'Tri.',
                 'tambourine': 'Tamb.', 'glockenspiel': 'Glk.', 'tubular bells': 'T.B.', 'bells': 'Bells', 'gong': 'Gong'}
        base = known.get(base.lower(), base if len(base) <= 6 else base[:4] + '.')
    if paren and (len(paren.group(1)) > 12 or (inst.slug == 'piano' and 'solo' in paren.group(1).lower())):
        paren = None
    return ' '.join(x for x in [base, extra, paren.group(1) if paren else ''] if x)


def part_spec(arr: Arrangement, part: Part, pid: str, name: str, written: bool = True) -> PartSpec:
    t = part.track
    drums = bool(t.get('drums'))
    ring = part.inst.slug in ('harp', 'piano', 'timpani', 'glockenspiel')
    if part.inst.clef == 'grand':
        hi = [n for n in part.qnotes if n[2] >= 60]
        lo = [n for n in part.qnotes if n[2] < 60]
        staves = [voices(let_ring(hi, 0)), voices(let_ring(lo, 0))]
    else:
        q = let_ring(part.qnotes, 0) if ring else part.qnotes
        staves = [voices(q, max_voices=2)]
    for st in staves:
        for v in st:
            for ev in v:
                ev.trem = any((ev.start, p) in part.rolls for p in ev.pitches)
    abbr = abbreviation(t['name'], part.inst)
    return PartSpec(pid=pid, name=name, abbr=abbr, inst=part.inst, track=t, events_by_staff=staves,
                    written=written, drums=drums, tremolo=is_tremolo(t), technique=technique_text(t))


def part_dynamics(part: Part) -> dict[int, str]:
    rows = []
    # quantised notes were built in (on, pitch) order; velocities are keyed by the original onset
    for (s, e, p), n in zip(part.qnotes, part.src):
        rows.append((s, e, p, part.vel.get((round(n['on'], 4), n['pitch']), 0)))
    return dynamics_marks(rows)


def guide_spec(arr: Arrangement) -> PartSpec:
    evs = voices(arr.guide, max_voices=1)
    # lyrics: the quantised guide keeps note order, so the k-th note is the k-th event when no chords
    idx = {(s, p): k for k, (s, e, p) in enumerate(arr.guide)}
    for v in evs:
        for ev in v:
            k = idx.get((ev.start, ev.pitches[-1]))
            if k in arr.lyrics:
                ev.lyric = arr.lyrics[k]
    melody = Instrument('melody', 'Melody', 'Melody', 'voices', 0, 'treble')
    return PartSpec(pid='P1', name='Melody', abbr='Mel.', inst=melody, track={'name': 'Melody'},
                    events_by_staff=[evs])
