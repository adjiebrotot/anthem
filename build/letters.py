"""The letters of the PDFs (docs/assets/js/pdf.js, made in the reader's browser): the embedded fonts, and the words in
scripts those fonts do not hold.

    ~/.anthem-venv/bin/python build/letters.py [slug-or-folder ...]   # outlines for the scores of docs/ (all of them)
    ~/.anthem-venv/bin/python build/letters.py --fonts                # docs/assets/fonts/pdf/ again

Latin, Greek, Cyrillic and Hebrew are real text in an embedded font (Tinos: Verovio lays the words out with the widths
of Times, which it shares). Every other script needs shaping (joined Arabic, stacked Khmer, vowel signs around a
letter), and the PDF library's own is wrong or fails, so HarfBuzz shapes those syllables here and the PDF gets their
outlines: `<score>.letters.json` beside the MEI file, {"syllable": [width, "svg path"]} at 1000 units to the em.
build.py writes it with the score; check.py site fails when a syllable has no outline.
The Noto fonts are downloaded one file at a time when a score needs them (build/.cache/fonts).
"""
from __future__ import annotations

import argparse
import base64
import html
import io
import json
import re
import unicodedata
import urllib.request
from functools import lru_cache
from pathlib import Path

HERE = Path(__file__).resolve().parent
DOCS = HERE.parent / 'docs'
FONTS = HERE / '.cache' / 'fonts'
OUT = DOCS / 'assets' / 'fonts' / 'pdf'
CDN = 'https://cdn.jsdelivr.net/npm/@expo-google-fonts/{package}@{version}/{style}/{name}_{style}.ttf'

# What the embedded font sets as text: pdf.js DRAWN is the same list. Combining marks are left out (the PDF library
# puts them in the wrong place), so a syllable with one is drawn too.
TEXT = ('\u0020-\u02ff\u0370-\u0482\u048a-\u052f\u05be\u05d0-\u05f4\u1e00-\u1fff\u2010-\u2027\u2030-\u205e\u20a0-\u20bf'
        '\u266d-\u266f\ue551\ueca0-\uecbf')
SILENT = '\u200b\u200e\u200f'        # room kept for wide letters (data.reserve_width) and direction marks: never drawn
DRAWN = re.compile(f'[^{TEXT}{SILENT}\n]')

# script (as Unicode names its letters) -> font package, version, file name
SCRIPTS = {
    'ARABIC': ('noto-naskh-arabic', '0.4.5', 'NotoNaskhArabic'),
    'BENGALI': ('noto-serif-bengali', '0.4.4', 'NotoSerifBengali'),
    'CJK': ('noto-serif-sc', '0.4.4', 'NotoSerifSC'),
    'DEVANAGARI': ('noto-serif-devanagari', '0.4.1', 'NotoSerifDevanagari'),
    'ETHIOPIC': ('noto-serif-ethiopic', '0.4.1', 'NotoSerifEthiopic'),
    'HANGUL': ('noto-serif-kr', '0.4.4', 'NotoSerifKR'),
    'HIRAGANA': ('noto-serif-jp', '0.4.4', 'NotoSerifJP'),
    'KATAKANA': ('noto-serif-jp', '0.4.4', 'NotoSerifJP'),
    'KHMER': ('noto-serif-khmer', '0.4.1', 'NotoSerifKhmer'),
    'LAO': ('noto-serif-lao', '0.4.2', 'NotoSerifLao'),
    'MYANMAR': ('noto-serif-myanmar', '0.4.1', 'NotoSerifMyanmar'),
    'SINHALA': ('noto-serif-sinhala', '0.4.2', 'NotoSerifSinhala'),
    'THAI': ('noto-serif-thai', '0.4.2', 'NotoSerifThai'),
}
TRADITIONAL = ('noto-serif-tc', '0.4.5', 'NotoSerifTC')      # Chinese characters as Taiwan writes them
TINOS = ('tinos', '0.4.2', 'Tinos')


def download(font: tuple, style: str = '400Regular') -> Path:
    package, version, name = font
    f = FONTS / f'{name}-{version}_{style}.ttf'
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(CDN.format(package=package, version=version, name=name, style=style)) as r:
            data = r.read()
        f.write_bytes(data)
    return f


# ------------------------------------------------------------------------------------------------ outlines
class Face:
    def __init__(self, path: Path):
        import uharfbuzz as hb
        from fontTools.ttLib import TTFont
        self.hb = hb
        self.font = hb.Font(hb.Face(hb.Blob.from_file_path(str(path))))
        tt = TTFont(path)
        self.has, self.glyphs, self.order = tt.getBestCmap(), tt.getGlyphSet(), tt.getGlyphOrder()
        self.k = 1000 / tt['head'].unitsPerEm

    def draw(self, text: str) -> tuple[int, str]:
        """(width, SVG path) of a run at 1000 units to the em, y down, from its left end on the baseline."""
        from fontTools.pens.svgPathPen import SVGPathPen
        from fontTools.pens.transformPen import TransformPen
        buf = self.hb.Buffer()
        buf.add_str(text)
        buf.guess_segment_properties()
        self.hb.shape(self.font, buf)
        x, y, pen = 0, 0, SVGPathPen(self.glyphs, ntos=lambda v: str(round(v)))
        for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
            if info.codepoint == 0:
                raise SystemExit(f'letters.py: the font has no glyph for part of {text!r}')
            t = TransformPen(pen, (self.k, 0, 0, -self.k, (x + pos.x_offset) * self.k, -(y + pos.y_offset) * self.k))
            self.glyphs[self.order[info.codepoint]].draw(t)
            x, y = x + pos.x_advance, y + pos.y_advance
        return round(x * self.k), pen.getCommands()


@lru_cache(maxsize=None)
def face(font: tuple) -> Face:
    return Face(download(font))


def script(c: str) -> str:
    return unicodedata.name(c, '?').split()[0]


def outline(text: str, traditional: bool = False) -> tuple[int, str]:
    names = [script(c) for c in text if unicodedata.category(c)[0] == 'L']
    own = next((n for n in names if n in SCRIPTS), None)
    if not own and any(DRAWN.match(c) and unicodedata.category(c)[0] == 'L' for c in text):
        raise SystemExit(f'letters.py: no font for {text!r} ({", ".join(sorted(set(names)))}): add the script to SCRIPTS')
    f = face(TRADITIONAL if own == 'CJK' and traditional else SCRIPTS[own] if own else TINOS)
    lost = [c for c in text if ord(c) not in f.has and unicodedata.category(c) != 'Cf']
    if lost:
        raise SystemExit(f'letters.py: {text!r}: the font lacks {" ".join(f"U+{ord(c):04X}" for c in lost)}')
    return f.draw(text)


def words(mei: str) -> list[str]:
    """The texts of a score that the PDF draws as outlines, as pdf.js looks them up (without the zero-width spaces)."""
    found = {html.unescape(t).replace('\u200b', '').strip() for t in re.findall(r'>([^<]+)<', mei)}
    return sorted(t for t in found if DRAWN.search(t))


def letters_file(mei: Path) -> Path:
    return mei.with_name(mei.name.replace('.mei.xml', '.letters.json'))


def write(mei: Path) -> bool:
    """The outlines of a score, beside it (or none, when its words are all in the embedded font)."""
    out, need = letters_file(mei), words(mei.read_text(encoding='utf-8'))
    if not need:
        out.unlink(missing_ok=True)
        return False
    traditional = mei.relative_to(DOCS).parts[0] == 'taiwan'
    out.write_text(json.dumps({t: outline(t, traditional) for t in need}, ensure_ascii=False, separators=(',', ':')),
                   encoding='utf-8')
    return True


# ------------------------------------------------------------------------------------------------ the embedded fonts
def make_fonts():
    """serif-*.ttf: Tinos, with the flat, natural and sharp of "Clarinet in B♭" from Verovio's Leland. music.ttf: the
    notes of the metronome marks and the arc under a held syllable ("_" in the words), from the two fonts Verovio puts in
    its SVG (Leland, and Leipzig for what it lacks). sans-*.ttf: DM Sans for the watermark and the
    footer. The PDF library embeds static TrueType only."""
    import verovio
    from fontTools import subset
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    from fontTools.pens.transformPen import TransformPen
    from fontTools.pens.ttGlyphPen import TTGlyphPen
    from fontTools.ttLib import TTFont
    from fontTools.varLib.instancer import instantiateVariableFont
    OUT.mkdir(parents=True, exist_ok=True)

    def save(font, name: str, chars: str):
        o = subset.Options()
        o.layout_features, o.hinting, o.notdef_outline, o.name_IDs = ['kern'], False, True, [0, 1, 2, 4, 6, 13, 14]
        s = subset.Subsetter(o)
        s.populate(unicodes=[c for a, b in re.findall(r'(.)(?:-(.))?', chars) for c in range(ord(a), ord(b or a) + 1)])
        s.subset(font)
        font.flavor = None
        font.save(OUT / name)
        print(f'{name}: {(OUT / name).stat().st_size / 1024:.0f} KB, {len(font.getBestCmap())} characters')

    def add(f, cp: int, source, theirs: int, up: float = 0, wider: float = 1):
        k, glyphs = f['head'].unitsPerEm / source['head'].unitsPerEm, source.getGlyphSet()
        name, order = source.getBestCmap()[theirs], list(f.getGlyphOrder())
        rec, pen, new = DecomposingRecordingPen(glyphs), TTGlyphPen(None), f'uni{cp:04X}'
        glyphs[name].draw(rec)
        rec.replay(TransformPen(pen, (k, 0, 0, k, 0, round(up * f['head'].unitsPerEm))))
        order.append(new)
        f.setGlyphOrder(order)
        f['glyf'].glyphs[new] = shape = pen.glyph()
        f['glyf'].glyphOrder = order
        shape.recalcBounds(f['glyf'])
        f['hmtx'].metrics[new] = (round(source['hmtx'][name][0] * k * wider), shape.xMin)
        for t in f['cmap'].tables:
            if t.isUnicode():
                t.cmap[cp] = new

    tk = verovio.toolkit()
    tk.setOptions({'font': 'Leland'})
    tk.loadData((DOCS / 'germany/melody/das-lied-der-deutschen-melody.mei.xml').read_text(encoding='utf-8'))
    found = dict(re.findall(r"font-family: '(\w+)';\s*src: url\([^)]*?base64,([^)]+)\)", tk.renderToSVG(1)))
    if set(found) != {'Leland', 'Leipzig'}:
        raise SystemExit('letters.py: the music fonts come from a score with a metronome mark and a "_" in its words')
    music, leipzig = (TTFont(io.BytesIO(base64.b64decode(found[n]))) for n in ('Leland', 'Leipzig'))

    for style, name in (('400Regular', 'serif-400.ttf'), ('700Bold', 'serif-700.ttf'), ('400Regular_Italic', 'serif-400i.ttf')):
        f = TTFont(download(TINOS, style))
        for cp, smufl in ((0x266D, 0xE260), (0x266E, 0xE261), (0x266F, 0xE262)):
            if cp not in f.getBestCmap():
                add(f, cp, music, smufl, up=.16, wider=1.1)
        # the slanted and bold faces set names, tempo marks and directions, never the words of a song
        save(f, name, TEXT if name == 'serif-400.ttf' else '\u0020-\u024f\u02b0-\u02ff\u1e00-\u1eff\u2010-\u2027\u266d-\u266f')
    add(music, 0xE551, leipzig, 0xE551)
    music['name'].names = []           # the licences (OFL.txt beside the files) reserve the names Leland and Leipzig
    for n, text in {0: '(c) 2020 MuseScore BVBA; (c) 2014 Etienne Darbellay, Jean-Francois Marti and Laurent Pugin', 1: 'Anthem PDF Music',
                    2: 'Regular', 4: 'Anthem PDF Music', 6: 'AnthemPDFMusic', 13: 'SIL Open Font License, Version 1.1',
                    14: 'https://openfontlicense.org'}.items():
        music['name'].setName(text, n, 3, 1, 0x409)
    save(music, 'music.ttf', '\ue551\ueca0-\uecbf')
    for wght, opsz in ((500, 12), (700, 40)):      # the footer's small letters, the watermark's large ones
        f = TTFont(DOCS / 'assets' / 'fonts' / 'dm-sans.woff2')
        save(instantiateVariableFont(f, dict(wght=wght, opsz=opsz)), f'sans-{wght}.ttf', '\u0020-\u007e\u00a0-\u00ff')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('only', nargs='*', help='country folders of docs/ (all without)')
    ap.add_argument('--fonts', action='store_true', help='make the embedded fonts instead')
    a = ap.parse_args()
    if a.fonts:
        return make_fonts()
    files = [f for f in sorted(DOCS.rglob('*.mei.xml')) if not a.only or f.relative_to(DOCS).parts[0] in a.only]
    done = [letters_file(f) for f in files if write(f)]
    print(f'{len(done)} of {len(files)} scores have words drawn as outlines, {sum(f.stat().st_size for f in done) / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
