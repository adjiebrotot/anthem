"""The pictures of /chiaki-chimera-vocal-generator/ (voices.py puts them on the page): inline SVG in the page's own colours, so they
follow the theme, drawn from what the two engines did with one line of "Advance Australia Fair" (build/voice-figures.json, made
by voice-figures.mjs). A singer's colour is `currentColor`-like: var(--c), set per column in voices.css.

The mouth is CHIMERA's own (its `frame` call: tongue, lips, soft palate, teeth, the walls of the airway). The head around it, the
nose and the windpipe follow the outlines of CHIMERA's app (src/ui/render/profile.ts, MIT, Jameson Hodge).

    ~/.anthem-venv/bin/python build/voice_art.py     # after voice-figures.mjs: the moving mouth of the player, packed (needs numpy)

writes docs/chiaki-chimera-vocal-generator/mouth/: shapes.json (the average mouth and the PARTS + 16 ways it moves) and one file
per sample with 16 numbers per picture, how loud it is, and whether the nose is open.

Widths are in units of a 440-wide drawing; the words are set in voices.css, larger on a phone, where the drawing is smaller.
"""
from __future__ import annotations

import html as H
import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'docs' / 'chiaki-chimera-vocal-generator' / 'mouth'
# what moves, in the order of the numbers voices.js gets: name, closed
LAYOUT = (('skin', 0), ('port', 1), ('windpipe', 1), ('air', 1), ('teeth', 1), ('velum', 1), ('tongue', 1), ('oral', 0), ('nasal', 0), ('foldL', 1), ('foldR', 1))
W = 440
SOUNDS = {       # the buttons under the mouth: the label, and what to look at
    'm': ('mm', 'Lips shut, soft palate down. The air has only one way out, through the nose.'),
    'ah': ('ah', 'Jaw down, tongue low and pulled back. The mouth is wide open.'),
    'ee': ('ee', 'Tongue high and forward, close to the roof of the mouth.'),
    'oo': ('oo', 'Lips rounded and pushed forward, the tongue high at the back.'),
    's': ('ss', 'Tongue tip almost touching the ridge behind the teeth. The air hisses through the gap.')}


def data() -> dict:
    return json.loads((HERE / 'voice-figures.json').read_text())


def n(x: float) -> str:
    return f'{x:.1f}'.rstrip('0').rstrip('.')


def path(pts, close=False) -> str:
    return 'M' + 'L'.join(f'{n(x)} {n(y)}' for x, y in pts) + ('Z' if close else '')


def text(x, y, s, cls='', anchor='start') -> str:
    return f'<text x="{n(x)}" y="{n(y)}" class="{cls}" text-anchor="{anchor}">{H.escape(s)}</text>'


def svg(h: float, alt: str, body: str, cls: str = '', box: str = '') -> str:
    return f'<svg class="vg-art {cls}" viewBox="{box or f"0 0 {W} {n(h)}"}" role="img" aria-label="{H.escape(alt)}">{body}</svg>'


# ------------------------------------------------------------------ the head

def spline(p, sub=4):
    """a Catmull-Rom curve through the points"""
    out = []
    for i in range(len(p) - 1):
        a, b, c, d = p[max(0, i - 1)], p[i], p[i + 1], p[min(len(p) - 1, i + 2)]
        for j in range(sub):
            t = j / sub
            out.append(tuple(.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t
                                   + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3) for k in (0, 1)))
    return out + [tuple(p[-1])]


def even(p, count):
    """the same line with `count` points, evenly spaced: every mouth then has as many, and one can turn into another"""
    at = [0.0]
    for a, b in zip(p, p[1:]):
        at.append(at[-1] + math.dist(a, b))
    out, i = [], 0
    for k in range(count):
        s = at[-1] * k / (count - 1)
        while i < len(p) - 2 and at[i + 1] < s:
            i += 1
        u = (s - at[i]) / ((at[i + 1] - at[i]) or 1)
        out.append((p[i][0] + (p[i + 1][0] - p[i][0]) * u, p[i][1] + (p[i + 1][1] - p[i][1]) * u))
    return out


class Head:
    """one mouth in the drawing's units"""
    S, X0, Y1 = 22.5, -6.55, 16.3

    def __init__(self, m: dict, body: dict):
        self.m, self.k, self.ph = m, body['scale'], body['pharynx']
        c = self.p(-2.5, 10.5)
        phi = -max(-.2, min(3, m['artic']['jaw'])) * self.k / math.dist(c, self.p(6.95, 7.75))

        def jaw(x, y):
            q = self.p(x, y)
            dx, dy = q[0] - c[0], q[1] - c[1]
            return c[0] + dx * math.cos(phi) - dy * math.sin(phi), c[1] + dx * math.sin(phi) + dy * math.cos(phi)
        b, j = self.b, jaw
        neck = spline([b(2.3, -4.6), b(2.38, -1.5), b(2.52, .4), b(3.0, 1.7), j(5.3, 3.0), j(7.25, 3.35), j(7.95, 4.6), j(7.55, 5.7)])
        ul, ll = m['upperLip'][6:], m['lowerLip'][6:]
        face = spline([ul[-1], b(7.05, 10.6), b(7.75, 10.78), b(8.75, 11.05), b(9.25, 11.65), b(8.95, 12.6), b(8.35, 13.9), b(7.7, 15.0),
                       b(7.95, 16.1), b(7.9, 18.1), b(6.9, 20.5)])
        back = spline([b(6.9, 20.5), b(3.0, 22.9), b(-2.2, 22.7), b(-6.9, 19.6), b(-8.7, 15.4), b(-8.3, 11.9), b(-7.4, 8.9), b(-6.8, 4.8), b(-6.6, 0), b(-6.6, -4.6)])
        g = m['glottis']
        mid = [q[:2] for q in m['mid']]
        oral = [(g[0], -3.5), (g[0], g[1])] + mid + [(mid[-1][0] + 1.6, mid[-1][1] + .1)]
        # the way behind the soft palate from the throat to the nose, and the nostril: the engine has them as a tube, not an outline
        nasal = [(g[0], -3.5), (g[0], g[1]), mid[0], mid[4], mid[8], (-.75, 7.2), (-.75, 8.6), (-.3, 10.1), (1.0, 10.9), (3.2, 10.7), (5.4, 10.4), (6.9, 10.3), (7.3, 9.4), (7.9, 8.6)]
        fold = lambda s: [(g[0] + s * .72, g[1] - .22), (g[0] + s * .1, g[1] + .05), (g[0] + s * .72, g[1] + .32)]      # noqa: E731
        self.glottis, self.lips = g, ul[2]
        self.parts = {
            'skin': ul + face[1:] + back[1:] + neck + ll[::-1],
            'port': [(-1.0, 7.6), (-1.15, 9.6), (.3, 10.9), (1.2, 10.2), (.75, 9.25), (-.3, 8.4)],
            'windpipe': [(g[0] - .5, g[1] + .1), (g[0] + .55, g[1] + .1), (g[0] + .6, b(0, -4.7)[1]), (g[0] - .55, b(0, -4.7)[1])],
            'air': even([(g[0] - .5, g[1])] + [q for q in m['outer'] if q[1] > g[1] + .15], 44) + even(m['inner'], 70)[::-1],
            'teeth': m['lowerTeeth'] + [j(6.8, 6.0), j(6.4, 6.2)], 'velum': m['velum'], # the engine's tongue stops at the floor of the mouth: its root, down to the bone under the chin, closes the outline
            'tongue': m['tongue'] + spline([m['tongue'][-1], j(4.7, 3.9), j(3.4, 3.2), b(1.6, 2.75), m['tongue'][0]])[1:-1],
            'oral': even(spline(even(oral, 14)), 27), 'nasal': even(spline(nasal), 27), 'foldL': fold(-1), 'foldR': fold(1)}
        self.nose = spline([b(.3, 11.2), b(1.1, 10.25), b(2.7, 10.75), b(4.6, 10.85), b(6.4, 10.65), b(7.6, 10.85), b(8.45, 11.3), b(8.0, 12.2),
                            b(6.7, 13.4), b(4.4, 13.9), b(1.8, 13.6), b(.2, 12.6), b(.3, 11.2)])
        self.nostril = [b(7.35, 11.3), b(7.75, 10.4), b(8.35, 10.7), b(8.3, 11.4)]
        self.palate = [self.p(x, y) for x, y in ((1.0, 9.6), (1.8, 9.92), (2.7, 10.18), (3.6, 10.3), (4.4, 10.25), (5.1, 10.05), (5.7, 9.72), (6.15, 9.36))]
        self.upper = m['upperTeeth']

    def b(self, x, y):
        return x * self.k, (7 - (7 - y) * self.ph if y < 7 else y) * self.k

    def p(self, x, y):
        return self.b(.5 + (x - .5) * .86 if x > .5 else x, y)

    def at(self, q):
        return (q[0] - self.X0) * self.S, (self.Y1 - q[1]) * self.S

    def d(self, pts, close=True):
        return path([self.at(q) for q in pts], close)

    def numbers(self) -> list[float]:
        return [v for name, _c in LAYOUT for q in self.parts[name] for v in self.at(q)]

    def draw(self) -> str:
        """the drawing without its words; data-part is what voices.js moves"""
        d, p = self.d, self.parts
        part = lambda name, cls, close=True: f'<path class="{cls}" data-part="{name}" d="{d(p[name], close)}"/>'       # noqa: E731
        return (part('skin', 'skin', False) + f'<path class="air" d="{d(self.nose)}"/><path class="air" d="{d(self.nostril)}"/>' + part('port', 'air') + part('windpipe', 'air')
                + part('air', 'air') + f'<path class="bone" d="{d(self.palate + [(x, y + .5) for x, y in self.palate[::-1]])}"/><path class="tooth" d="{d(self.upper)}"/>'
                + part('teeth', 'tooth') + part('velum', 'velum') + part('tongue', 'tongue') + part('oral', 'flow oral', False) + part('nasal', 'flow nasal', False)
                + part('foldL', 'folds') + part('foldR', 'folds'))


def layout(h: Head) -> list:
    return [[name, len(h.parts[name]), c] for name, c in LAYOUT]


def mouth(d: dict) -> str:
    """the big one, with its buttons: voices.js turns one sound's mouth into another's"""
    heads = {k: Head(m, d['chimera']['body']) for k, m in d['chimera']['mouths'].items()}
    h = heads['ah']
    say = lambda q, end, s, anchor='start', dy=5: (                                        # noqa: E731
        f'<path class="lead" d="{path([h.at(q), end])}"/><circle class="pin" cx="{n(h.at(q)[0])}" cy="{n(h.at(q)[1])}" r="3"/>'
        + text(end[0] + (5 if anchor == 'start' else -5), end[1] + dy, s, 'lab', anchor))
    tip = h.at((2.52, 5.3))
    body = (h.draw() + text(tip[0], tip[1] + 6, 'Tongue', 'lab on', 'middle') + text(h.at((3.6, 0))[0], h.at((0, 12.2))[1] + 6, 'Nose', 'lab', 'middle')
            + say((.0, 8.75), (104, 158), 'Soft palate', 'end') + say((-.95, 4.4), (104, 262), 'Throat', 'end') + say((h.glottis[0] - .72, h.glottis[1] + .05), (104, 366), 'Vocal folds', 'end')
            + say(h.lips, (372, 228), 'Lips') + say((5.3, 2.75), (332, 336), 'Jaw')
            + text(h.glottis[0] * h.S - h.X0 * h.S + 42, 449, 'Air from the lungs', 'lab') + f'<path class="arrow" d="M{n(h.at(h.glottis)[0] + 36)} 444h-22m7 -6l-7 6l7 6"/>')
    keys = ''.join(f'<button type="button" data-sound="{k}" aria-pressed="{"true" if k == "ah" else "false"}">{lab}</button>' for k, (lab, _t) in SOUNDS.items())
    shapes = {'layout': layout(h), 'say': {k: s for k, (_l, s) in SOUNDS.items()}, 'to': {k: [round(v, 1) for v in x.numbers()] for k, x in heads.items()}}
    return (f'<figure class="vg-hero" id="vgMouth" data-sound="ah">{svg(470, "A head cut down the middle, drawn from the engine: vocal folds, throat, tongue, jaw, lips, soft palate and nose.", body, "head by-mouth", f"0 46 {W} 410")}'
            f'<div class="vg-keys" role="group" aria-label="Sound" hidden>{keys}</div><figcaption aria-live="polite">{SOUNDS["ah"][1]}</figcaption>'
            f'<script type="application/json">{json.dumps(shapes, separators=(",", ":"))}</script></figure>')


def singing(d: dict, url) -> str:
    """the mouth beside the words of the player: voices.js moves it with the sound of CHIMERA"""
    h = Head(d['chimera']['mouths']['m'], d['chimera']['body'])
    return (f'<figure class="vg-live" id="vgLive" data-shapes="{url("shapes.json")}" data-nose="1">'
            f'{svg(0, "CHIMERA’s mouth, cut down the middle, moving with the words", h.draw(), "head", "76 66 296 296")}'
            '<figcaption>CHIMERA’s mouth on these words</figcaption><p>CHiAKi has no mouth. It goes from the notes to the sound without one.</p></figure>')


def pack():
    """the moving mouth: every outline is the average one plus 16 numbers times 16 ways to move (found by an SVD over all samples)"""
    import numpy as np
    slugs, raw = [s['slug'] for s in json.loads((HERE / 'samples.json').read_text())['samples']], {}
    for s in slugs:
        raw[s] = json.loads((HERE / '.cache' / 'voices' / f'{s}-mouth.json').read_text())
    heads = {s: [Head(f, r['body']) for f in r['frames']] for s, r in raw.items()}
    rows = {s: np.array([h.numbers() for h in hs]) for s, hs in heads.items()}
    every = np.vstack(list(rows.values()))
    mean = every.mean(0)
    _u, _s, ways = np.linalg.svd(every - mean, full_matrices=False)
    ways = ways[:16]
    size = np.abs((every - mean) @ ways.T).max(0) / 999                 # each number then runs from -999 to 999
    base = np.round(ways * size[:, None] * 999, 1)
    OUT.mkdir(parents=True, exist_ok=True)
    dump = lambda name, x: (OUT / name).write_text(json.dumps(x, separators=(',', ':')) + '\n')                        # noqa: E731
    dump('shapes.json', {'layout': layout(heads[slugs[0]][0]), 'mean': np.round(mean, 1).tolist(), 'ways': base.tolist()})
    for s in slugs:
        k = np.round((rows[s] - mean) @ ways.T / size).astype(int)
        off = np.abs(np.round(mean, 1) + k / 999 @ base - rows[s])
        fr, top = raw[s]['frames'], max(f['loud'] for f in raw[s]['frames'])
        dump(f'{s}.json', {'fps': raw[s]['fps'], 'at': k.tolist(), 'loud': [round(9 * min(1, 1.6 * f['loud'] / top)) for f in fr],
                           'nose': [int(f['artic']['velum'] > .02) for f in fr]})
        print(f'mouth of {s}: {len(fr)} pictures, off by {np.sqrt((off ** 2).mean()):.2f} (99.9%: {np.percentile(off, 99.9):.1f}, most {off.max():.1f}) of {W}, '
              f'{(OUT / f"{s}.json").stat().st_size / 1024:.0f} KB')


# ------------------------------------------------------------------ CHIMERA's steps

def moves(d: dict) -> str:
    """step 1: three mouths, close up"""
    out = []
    for k, lab in (('m', 'mm: lips shut'), ('ah', 'ah: jaw down'), ('s', 'ss: a narrow gap')):
        h = Head(d['chimera']['mouths'][k], d['chimera']['body'])
        out.append(f'<div>{svg(0, "The mouth on " + lab, h.draw(), "head " + ("by-nose" if k == "m" else "by-mouth"), "118 92 232 214")}<span>{lab}</span></div>')
    return f'<div class="vg-row3">{"".join(out)}</div>'


def overlap(d: dict) -> str:
    """step 2: the moves planned for "Austra", as bars, and how the parts of the mouth follow"""
    ln, t0, t1, x0 = d['chimera']['line'], 1.553, 2.36, 112
    X = lambda t: x0 + (max(t0, min(t1, t)) - t0) / (t1 - t0) * (W - x0)                    # noqa: E731
    names = {'n': 'n', 's': 's', 'ɔ': 'aw', 't': 't', 'ɹ': 'r', 'e': 'ay'}
    body, top, lane = '', 34, 46
    segs = [(s['ipa'], s['t0'] - .4, s['t1'] - .4) for s in ln['segments'] if s['t1'] - .4 > t0 + .01 and s['t0'] - .4 < t1]
    lanes = (('ttY', 'Tongue tip', 1), ('tbY', 'Tongue body', 1), ('jaw', 'Jaw', -1), ('lipAp', 'Lips', 1))
    for ipa, a, b in segs:
        if a > t0:
            body += f'<path class="grid" d="M{n(X(a))} {top - 6}V{top + lane * len(lanes)}"/>'
        body += text((X(a) + X(b)) / 2, 20, names[ipa], 'lab', 'middle')
    for i, (key, name, up) in enumerate(lanes):
        y = top + i * lane
        body += text(0, y + lane / 2 + 5, name, 'lab')
        for g in ln['gestures']:
            a, b = g['t0'] - (g['rampIn'] or 0), g['t1'] + (g['rampOut'] or 0)
            if key in g['targets'] and b > t0 and a < t1:
                body += f'<rect class="bar" x="{n(X(a))}" y="{n(y + 5)}" width="{n(X(b) - X(a))}" height="{lane - 10}" rx="5"/>'
        pts = [(t, v * up) for t, v in zip(ln['tracks']['t'], ln['tracks'][key]) if t0 - .02 <= t <= t1 + .02]
        lo, hi = min(v for _t, v in pts), max(v for _t, v in pts)
        body += f'<path class="curve" d="{path([(X(t), y + lane - 10 - (v - lo) / (hi - lo) * (lane - 20)) for t, v in pts])}"/>'
    return svg(top + lane * len(lanes) + 2, 'Four parts of the mouth over the sounds n, s, aw, s, t, r, ay. The planned moves overlap, and the curves bend from one into the next.', body)


def tube(d: dict) -> str:
    """step 3: the airway on "ah" as the program has it: pieces of tube, as wide as the engine makes them"""
    t, x0 = d['chimera']['tube'], 74
    w, y = (W - x0 - 26) / len(t['areas']), 84
    body = ''.join(f'<rect class="cell" x="{n(x0 + i * w)}" y="{n(y - r)}" width="{n(w)}" height="{n(2 * r)}"/>'
                   for i, r in enumerate(math.sqrt(a / math.pi) * 38 for a in t['areas']))
    body += (f'<path class="folds" d="M{x0 - 9} {y - 26}l7 24l-14 0z"/><path class="folds" d="M{x0 - 9} {y + 26}l7 -24l-14 0z"/>'
             f'<path class="flow" d="M0 {y}H{W - 4}"/>'
             + text(0, y - 40, 'Vocal folds', 'lab') + text(x0 + 74, 160, 'Throat', 'lab', 'middle') + text(x0 + 226, 172, 'Mouth', 'lab', 'middle') + text(W, 160, 'Lips', 'lab', 'end'))
    return svg(180, f'The airway from the vocal folds to the lips as {len(t["areas"])} pieces of tube, narrow in the throat and wide in the mouth.', body)


def sound(d: dict) -> str:
    """step 4: 24 ms of its sound, a vowel and an s"""
    body = ''
    for i, (k, lab) in enumerate((('ah', 'ah'), ('s', 'ss'))):
        y, v = 42 + i * 84, d['chimera']['sound'][k]
        body += text(0, y + 5, lab, 'lab big') + f'<path class="curve thin" d="{path([(44 + j / (len(v) - 1) * (W - 44), y - x * 34) for j, x in enumerate(v)][::2])}"/>'
    return svg(168, 'Two short stretches of sound. The vowel is a wave that repeats, the s is noise with no pattern.', body)


# ------------------------------------------------------------------ CHiAKi: the networks

def net(x, y, cols, rows=4, dx=16, dy=11, grow=0) -> tuple[str, float]:
    """a column of dots per layer, each joined to the next; `grow`: dots more per column"""
    at = [[(x + c * dx, y + (r - (rows + grow * c - 1) / 2) * (dy if not grow else dy * rows / (rows + grow * c) * 1.5)) for r in range(rows + grow * c)] for c in range(cols)]
    lines = ''.join(f'M{n(a[0])} {n(a[1])}L{n(b[0])} {n(b[1])}' for p, q in zip(at, at[1:]) for a in p for b in q)
    dots = ''.join(f'M{n(a[0])} {n(a[1])}h0' for p in at for a in p)
    return f'<path class="wire" d="{lines}"/><path class="dots" d="{dots}"/>', x + (cols - 1) * dx


def networks(_d: dict) -> str:
    """the big one: the five stages, a column of dots per layer. The layers are counted in the ONNX files of docs/assets/chiaki/:
    four attention layers read the words in stages 1 to 4; stage 1 ends in five convolutions; a six-layer network cleans noise in 2, 3 (one
    each for tension and breath) and 4, after a six-layer first guess in 4; the vocoder is five steps up from 128 bands to samples.
    The passes are chiaki-worker.js's (`steps`): fewer on the processor, more on the graphics card."""
    top, row, body = 62, 80, ''
    for x, w, lab in ((0, 130, 'Notes'), (150, 290, 'Words, as sounds')):
        body += f'<rect class="chip" x="{x + 1}" y="1" width="{w - 2}" height="32" rx="16"/>' + text(x + w / 2, 22, lab, 'lab', 'middle')
    body += f'<path class="arrow" d="M66 36v20m-6 -7l6 7l6 -7"/><path class="arrow" d="M294 36v20m-6 -7l6 7l6 -7"/>'

    def loop(a, b, y, lab):
        return f'<path class="arrow" d="M{n(b)} {n(y - 24)}v-6h{n(a - b)}v6m-4 -4l4 4l4 -4"/>' + text(b + 9, y + 5, lab, 'lab dim')
    # name, where the networks start, how far apart their layers are, and per network: layers, passes
    rows = [('1  Length', 176, 13, ((4, ''), (5, ''))), ('2  Pitch', 176, 13, ((4, ''), (6, '×5–6'))), ('3  Tension, breath', 172, 9.5, ((4, ''), (6, '×5–6'), (6, '×7–10'))),
            ('4  Spectrum', 128, 12, ((4, ''), (6, ''), (6, '×4–6'))), ('5  Vocoder', 0, 0, ())]
    for i, (name, x, dx, nets) in enumerate(rows):
        y0 = top + i * row
        mid = y0 + (row - 12) / 2
        body += f'<rect class="stage" x="1" y="{y0}" width="{W - 2}" height="{row - 12}" rx="12"/>' + text(14, y0 + 23, name, 'lab strong')
        if i < 4:
            body += f'<path class="arrow" d="M220 {y0 + row - 12}v11"/>'
        for cols, passes in nets:
            g, end = net(x, mid + (6 if passes else 0), cols, dx=dx, dy=10.5)
            body += g + (loop(x, end, mid + 6, passes) if passes else '')
            x = end + (54 if passes else 24)
        if i == 4:
            g, end = net(170, mid, 5, rows=2, dx=34, dy=14, grow=2)
            body += g + f'<path class="curve thin" d="{path([(end + 16 + j, mid + math.sin(j / 3.1) * 15 * math.sin(j / 24 + .3)) for j in range(0, 86, 1)])}"/>'
    return (f'<figure class="vg-hero">{svg(top + 5 * row - 10, "Five neural networks in a row: length, pitch, tension and breath, spectrum, vocoder. Each is drawn with a column of dots per layer; the pitch, tension, breath and spectrum networks run several times over.", body, "nets")}'
            '<figcaption>Every column of dots is a layer, and an arrow over one means it runs again and again. '
            'Together the networks hold about 120 million learned numbers.</figcaption></figure>')


# ------------------------------------------------------------------ CHiAKi's steps

class Line:
    """the line over the width of the drawing: frames to x, and the syllables"""

    def __init__(self, d: dict):
        self.d, k = d, d['chiaki']
        self.k, self.f0, self.f1 = k, k['lead'] * k['fps'], k['lead'] * k['fps'] + (d['line'][-1][0] + d['line'][-1][1]) * k['fps']

    def x(self, f):
        return (f - self.f0) / (self.f1 - self.f0) * W

    def words(self, y) -> str:
        out = ''
        for i, (t, dur, _m, w) in enumerate(self.d['line']):
            a, b = self.x(self.f0 + t * self.k['fps']), self.x(self.f0 + (t + dur) * self.k['fps'])
            out += (f'<path class="grid" d="M{n(a)} 0V{y - 18}"/>' if i else '') + text((a + b) / 2, y, w, 'lab tight', 'middle')
        return out

    def curve(self, v, y0, y1, lo, hi):
        return [(self.x(f + .5), y1 - (max(lo, min(hi, x)) - lo) / (hi - lo) * (y1 - y0)) for f, x in enumerate(v) if self.f0 <= f <= self.f1]


def lengths(d: dict) -> str:
    """step 1: "-s Austra-", the notes above, the sounds as the network shares the time out below"""
    k, at, a, cells = d['chiaki'], 0, 0, []
    for s, w in k['sounds']:
        cells.append((s.split('/')[-1], at, at + w))
        at += w
    first = next(i for i, c in enumerate(cells) if c[0] == 'n')
    show = cells[first:first + 7]
    f0, f1 = show[0][1], show[-1][2] - 18
    X = lambda f: (max(f0, min(f1, f)) - f0) / (f1 - f0) * W                                 # noqa: E731
    names = {'n': 'n', 'ss': 's', 'ao': 'aw', 'tr': 't', 'r': 'r', 'ei': 'ay'}
    body = ''
    edges = [(k['lead'] * k['fps'] + t * k['fps'], k['lead'] * k['fps'] + (t + dur) * k['fps'], w) for t, dur, _m, w in d['line'][1:4]]
    for x, z, w in edges:
        p, q = X(x), X(z)
        body += f'<rect class="note" x="{n(p + 1)}" y="4" width="{n(q - p - 2)}" height="34" rx="6"/>' + text((p + q) / 2, 27, w, 'lab', 'middle')
    for s, x, z in show:
        p, q = X(x), X(z)
        body += f'<rect class="{"vowel" if s in ("ao", "ei") else "cons"}" x="{n(p + 1)}" y="58" width="{n(q - p - 2)}" height="44" rx="6"/>' + text((p + q) / 2, 86, names[s], 'lab' + (' on' if s in ('ao', 'ei') else ''), 'middle')
    for x, _z, _w in edges[1:]:
        body += f'<path class="beat" d="M{n(X(x))} 0V110"/>'
    return svg(112, 'The notes for vance, Aus and tra, and below them the sounds n, s, aw, s, t, r, ay with their lengths. Each vowel starts with its note.', body)


def pitch(d: dict) -> str:
    """step 2: the written notes, and the melody as it is sung"""
    ln, k, lo, hi, h = Line(d), d['chiaki'], 63.5, 72.5, 150
    Y = lambda m: h - (m - lo) / (hi - lo) * h                                               # noqa: E731
    body = ln.words(h + 24)
    for t, dur, m, _w in d['line']:
        a, b = ln.x(ln.f0 + t * k['fps']), ln.x(ln.f0 + (t + dur) * k['fps'])
        body += f'<rect class="note" x="{n(a + 1)}" y="{n(Y(m + .5))}" width="{n(b - a - 2)}" height="{n(Y(0) - Y(1))}" rx="4"/>'
    return svg(h + 30, 'The six written notes as blocks, with the pitch the network draws as one curve through them, sliding between notes and wavering on the long ones.',
               body + f'<path class="curve" d="{path(ln.curve(k["pitch"], 0, h, lo, hi))}"/>')


def air(d: dict) -> str:
    """step 3: tension and breath over the line"""
    ln, k, body = Line(d), d['chiaki'], ''
    for i, (key, lab) in enumerate((('tension', 'Tension'), ('breath', 'Breath'))):
        y0, y1 = 24 + i * 78, 78 + i * 78
        part = [v for f, v in enumerate(k[key]) if ln.f0 <= f <= ln.f1]
        c = ln.curve(k[key], y0, y1, min(part), max(part))
        body += f'<path class="fill" d="{path([(c[0][0], y1)] + c + [(c[-1][0], y1)], True)}"/><path class="curve" d="{path(c)}"/>' + text(0, y0 - 8, lab, 'lab')
    return svg(188, 'Two curves over the line: how hard the voice pushes, and how much breath is in it.', ln.words(180) + body)


def spectrum(d: dict, url) -> str:
    """step 4: the spectrum from the sketch to the answer, as masks over the singer's colour"""
    steps = d['chiaki']['steps']
    tiles = (('sketch', 'A rough sketch'), ('noise', 'Buried in noise'), ('halfway', f'After {steps // 2} steps'), ('done', f'After {steps} steps'))
    return '<div class="vg-spec">' + ''.join(
        f'<div><i role="img" aria-label="The spectrum: {lab.lower()}" style="--m:url({url(f"spectrum-{k}.png")})"></i><span>{lab}</span></div>' for k, lab in tiles) + '</div>'


def wave(d: dict) -> str:
    """step 5: the finished line"""
    ln, v = Line(d), d['chiaki']['wave']
    total = sum(w for _s, w in d['chiaki']['sounds'])
    at = [(ln.x((i + .5) / len(v) * total), a, b) for i, (a, b) in enumerate(v)]
    at = [q for q in at if 0 <= q[0] <= W]
    return svg(134, 'The finished sound of the line as a waveform.',
               ln.words(128) + f'<path class="solid" d="{path([(x, 52 - b * 50) for x, _a, b in at] + [(x, 52 - a * 50) for x, a, _b in at[::-1]], True)}"/>')


if __name__ == '__main__':
    pack()
