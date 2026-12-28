"""The sung words in IPA, copied from Wikipedia: build/ipa/<slug>.tsv, which build/g2p.mjs reads before its spelling
rules (build/vocal.mjs, the voice).

    python3 build/wiki_ipa.py [--orchestra ../anthem-orchestra] [--only <slug> ...] [--cache build/.cache/wiki]

Most anthem articles on en.wikipedia have a lyrics table whose columns are parallel <poem> blocks: the original
text, a romanisation, an IPA transcription, a translation, line i of one being line i of the others. For every
lyric line of an arrangement (anthem-orchestra work/<slug>/lyrics-map.json) this finds the closest line, by its
letters, in the table's text columns and takes the IPA column's line at the same place. The IPA is copied as
written (markup removed); g2p.mjs splits it over the score's syllables. A line with no close match keeps the
spelling rules. The article (ARTICLE below) is the source, named in the file's first line.
"""
from __future__ import annotations

import argparse
import difflib
import json
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
UA = {'User-Agent': 'anthem-tools/1.0'}

# en.wikipedia article per anthem (where the title in anthems.py is not the article's name)
ARTICLE = {
    'argentina-anthem': 'Argentine National Anthem', 'bahrain-anthem': 'National anthem of Bahrain',
    'brazil-anthem': 'Brazilian National Anthem', 'cambodia-anthem': 'Nokor Reach', 'greece-anthem': 'Hymn to Liberty',
    'iran-anthem': 'National Anthem of the Islamic Republic of Iran', 'italy-anthem': 'Il Canto degli Italiani',
    'mongolia-anthem': 'National anthem of Mongolia', 'new-zealand-anthem': 'God Defend New Zealand',
    'peru-anthem': 'National Anthem of Peru', 'russia-anthem': 'National anthem of Russia',
    'saudi-arabia-anthem': 'National Anthem of Saudi Arabia', 'south-africa-anthem': 'National anthem of South Africa',
    'switzerland-anthem': 'Swiss Psalm', 'vatican-anthem': 'Pontifical Hymn', 'south-sudan-anthem': 'South Sudan, Oyee!',
    'algeria-anthem': 'Kassaman', 'austria-anthem': 'National anthem of Austria',
    'egypt-anthem': 'Bilady, Bilady, Bilady', 'ethiopia-anthem': 'March Forward, Dear Mother Ethiopia',
    'kazakhstan-anthem': 'Menıñ Qazaqstanym', 'kuwait-anthem': 'National Anthem of Kuwait',
    'morocco-anthem': 'Cherifian Anthem', 'oman-anthem': 'National anthem of Oman',
    'sudan-anthem': 'National anthem of Sudan', 'uzbekistan-anthem': 'State Anthem of Uzbekistan',
    'yemen-anthem': 'National anthem of Yemen',
}
# not taken from Wikipedia: CHIMERA reads pinyin itself; India's article transcribes Bengali, the anthem is sung in
# its Sanskritised form (the spelling rules read that). Ghana's second column
# translates the English into Twi. Read the original with the English dictionary.
SKIP = {'china-anthem', 'taiwan-anthem', 'india-anthem', 'ghana-anthem'}
# In these multilingual tables the same IPA column is paired with several
# translations. Keep only the verified score lines (1-based, as in LANGS).
IPA_LINES = {'new-zealand-anthem': range(1, 9), 'south-africa-anthem': {1, 2, 5, 6, 9}}
# letters that only IPA uses: a column rich in them is the transcription
IPA_CHARS = set('ɐɑɒæɓʙβɔɕçɗɖðʤəɘɚɛɜɝɞɟʄɡɠɢʛɦɧħɥʜɨɪʝɭɬɫɮʟɱɯɰŋɳɲɴøɵɸθœɶʘɹɺɾɻʀʁɽʂʃʈʧʉʊʋⱱʌɣɤʍχʎʏʑʐʒʔʡʕʢǀǁǂǃˈˌːˑʰʲʷ̃‿')


def fetch(title: str, cache: Path) -> str:
    f = cache / (re.sub(r'[^\w-]+', '_', title) + '.txt')
    if f.exists():
        return f.read_text()
    url = 'https://en.wikipedia.org/w/index.php?title=' + urllib.parse.quote(title.replace(' ', '_')) + '&action=raw'
    for k in range(6):
        try:
            txt = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30).read().decode()
            break
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return ''
            time.sleep(5 * (k + 1))      # 429: Wikimedia asks for a slower pace
    else:
        return ''
    m = re.match(r'#REDIRECT\s*\[\[([^\]#|]+)', txt, re.I)
    if m:
        return fetch(m.group(1), cache)
    cache.mkdir(parents=True, exist_ok=True)
    f.write_text(txt)
    time.sleep(1)
    return txt


def unwrap(s: str) -> str:
    """Wikitext of a poem cell -> its plain lines."""
    s = re.sub(r'<ref[^>]*/>|<ref[^>]*>.*?</ref>', '', s, flags=re.S)
    s = drop_templates(s, ('efn', 'sfn', 'refn', 'citation needed', 'cn', 'ref'))
    s = s.replace('{{!}}', '¦')       # a literal pipe (the transcriptions' phrase marks), not a template's separator
    def inner(m):         # {{lang|xx|text}}, {{IPA|xx|text|...}}, {{transl|xx|text}} -> text; {{small|text}} -> text
        name, args = m.group(1).lower(), [p for p in m.group(2).split('|') if not re.match(r'^\s*[\w-]+\s*=', p)]
        if not args:
            return ''
        return args[0] if name in ('small', 'big', 'nowrap', 'resize', 'ruby', 'music repeat', 'yesitalic', 'noitalic', 'not a typo', 'sic', 'smallcaps') or len(args) == 1 else args[1]
    for _ in range(4):
        s = re.sub(r'\{\{(lang|transl|transliteration|IPA|small|big|nowrap|resize|script|ruby|music repeat|yesitalic|noitalic|not a typo|sic|smallcaps|lang-[\w-]+)\|([^{}]*)\}\}',
                   inner, s, flags=re.I)
    s = re.sub(r'\{\{[^{}]*\}\}', '', s)
    s = re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]', r'\1', s)
    s = re.sub(r"'''?|<[^>]+>|𝄆|𝄇|\(x\d\)|×\d", '', s)
    return s


def drop_templates(s: str, names: tuple) -> str:
    """Remove {{name|...}} templates whole, nested ones inside them included."""
    out, i = [], 0
    pat = re.compile(r'\{\{\s*(?:' + '|'.join(re.escape(n) for n in names) + r')\s*[|}]', re.I)
    while True:
        m = pat.search(s, i)
        if not m:
            return ''.join(out) + s[i:]
        out.append(s[i:m.start()])
        depth, j = 0, m.start()
        while j < len(s):
            if s.startswith('{{', j):
                depth += 1; j += 2
            elif s.startswith('}}', j):
                depth -= 1; j += 2
                if depth == 0:
                    break
            else:
                j += 1
        i = j


def tables(txt: str) -> list[list[list[str]]]:
    """Each wikitable's poem blocks (in order), each block a list of lines (blank lines kept: stanza breaks)."""
    out = []
    for t in re.findall(r'\{\|.*?\n\|\}', txt, re.S):
        blocks = [unwrap(b).strip('\n').split('\n') for b in re.findall(r'<poem[^>]*>(.*?)</poem>', t, re.S)]
        if blocks:
            out.append(blocks)
    return out


def is_ipa(lines: list[str]) -> bool:
    text = ''.join(lines)
    letters = [c for c in text if c.isalpha() or c in IPA_CHARS]
    return bool(letters) and sum(c in IPA_CHARS for c in text) / len(letters) > 0.06


def key(s: str) -> str:
    s = unicodedata.normalize('NFKD', s.lower())
    return ''.join(c for c in s if c.isalpha() and not unicodedata.combining(c))


# IPA letters as a romanisation would write them: to match a romanised lyric line to an IPA line directly, where the
# article's table has no romanisation (Khmer, Burmese, Korean, Chinese, Arabic script only)
LATIN = [('t͡ɕʰ', 'ch'), ('t͡ɕ', 'j'), ('tɕʰ', 'ch'), ('tɕ', 'j'), ('d͡ʑ', 'j'), ('dʑ', 'j'), ('t͡ʃ', 'ch'), ('tʃ', 'ch'),
         ('d͡ʒ', 'j'), ('dʒ', 'j'), ('t͡s', 'ts'), ('ʃ', 'sh'), ('ɕ', 'sh'), ('ʂ', 'sh'), ('ʒ', 'zh'), ('ʐ', 'zh'), ('ŋ', 'ng'),
         ('ɲ', 'ny'), ('θ', 'th'), ('ð', 'dh'), ('x', 'kh'), ('χ', 'kh'), ('ħ', 'h'), ('ʕ', ''), ('ʔ', ''), ('ɣ', 'gh'),
         ('ə', 'a'), ('ɐ', 'a'), ('ɑ', 'a'), ('æ', 'a'), ('ɛ', 'e'), ('ɔ', 'o'), ('ʌ', 'eo'), ('ɯ', 'eu'), ('ɨ', 'eu'),
         ('ɤ', 'oe'), ('ʊ', 'u'), ('ɪ', 'i'), ('ʏ', 'u'), ('ø', 'o'), ('œ', 'oe'), ('ɾ', 'r'), ('ɹ', 'r'), ('ʁ', 'r'),
         ('ɫ', 'l'), ('ɭ', 'l'), ('ɡ', 'g'), ('ɗ', 'd'), ('ɓ', 'b'), ('β', 'v'), ('ʋ', 'v'), ('ʰ', 'h'), ('ɥ', 'y'),
         ('j', 'y'), ('ɦ', 'h')]


def latin(ipa: str) -> str:
    s = unicodedata.normalize('NFD', ipa)
    for a, b in LATIN:
        s = s.replace(unicodedata.normalize('NFD', a), b)
    return key(s)


def ipa_lines(slug: str, lines: list[str], txt: str) -> dict[int, str]:
    """lyrics-map line index -> its IPA line, for the lines found in the article's lyrics tables. A lyric line is
    matched to a text column's line (or two consecutive lines, or one sung twice) and takes the IPA column's line at
    the same place; failing that, to an IPA line read as a romanisation."""
    cands, alone = [], []        # (text key, IPA), (romanised IPA key, IPA)
    for blocks in tables(txt):
        ipas = [b for b in blocks if is_ipa(b)]
        texts = [b for b in blocks if not is_ipa(b)]
        for ib in ipas:
            ib = [x.strip().strip('[]/ ').strip() for x in ib]
            for k, x in enumerate(ib):
                if x:
                    alone.append((latin(x), x))
                    if k + 1 < len(ib) and ib[k + 1]:
                        alone.append((latin(x + ' ' + ib[k + 1]), x + ' ' + ib[k + 1]))
            for tb in texts:
                if len(tb) != len(ib):
                    continue
                for k, (a, b) in enumerate(zip(tb, ib)):
                    if not key(a) or not b:
                        continue
                    cands.append((key(a), b))
                    cands.append((key(a) * 2, b + ' ' + b))
                    if k + 1 < len(tb) and key(tb[k + 1]) and ib[k + 1]:
                        cands.append((key(a) + key(tb[k + 1]), b + ' ' + ib[k + 1]))

    def best(k, pool, floor):
        top, score = None, floor
        for ck, ipa in pool:
            if abs(len(ck) - len(k)) > 0.5 * len(k):
                continue
            r = difflib.SequenceMatcher(None, k, ck, autojunk=False).ratio()
            if r > score:
                top, score = ipa, r
        return top

    out = {}
    for i, line in enumerate(lines):
        if slug in IPA_LINES and i + 1 not in IPA_LINES[slug]:
            continue
        k = key(line)
        if not k:
            continue
        hit = best(k, cands, 0.75) or best(k, alone, 0.6)
        if hit:
            out[i] = hit
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--orchestra', default=str(HERE.parent.parent / 'anthem-orchestra'))
    ap.add_argument('--only', nargs='*')
    ap.add_argument('--cache', default=str(HERE / '.cache' / 'wiki'))
    a = ap.parse_args()
    orch, cache = Path(a.orchestra), Path(a.cache)
    src = (orch / 'work/youtube/anthems.py').read_text()
    env: dict = {}
    exec(compile(src, 'anthems.py', 'exec'), {'__builtins__': {'dict': dict}}, env)
    (HERE / 'ipa').mkdir(exist_ok=True)
    for slug, meta in env['ANTHEMS'].items():
        lm = orch / 'work' / slug / 'lyrics-map.json'
        if (a.only and slug not in a.only) or not lm.exists() or slug in SKIP:
            continue
        lines = [' '.join(s['text'] for s in ln['syllables']) for ln in json.loads(lm.read_text())['lines']]
        title = ARTICLE.get(slug, meta['title'].split(' (')[0])
        found = ipa_lines(slug, lines, fetch(title, cache))
        f = HERE / 'ipa' / f'{slug}.tsv'
        if not found:
            print(f'{slug}: no IPA ({title})')
            f.unlink(missing_ok=True)
            continue
        url = 'https://en.wikipedia.org/wiki/' + urllib.parse.quote(title.replace(' ', '_'))
        rows = [f'# IPA from {url} (CC BY-SA 4.0), one row per lyric line: the score\'s syllables, a tab, the IPA']
        rows += [f'{lines[i]}\t{found[i]}' for i in sorted(found)]
        f.write_text('\n'.join(rows) + '\n')
        print(f'{slug}: {len(found)} of {len(lines)} lines ({title})')


if __name__ == '__main__':
    main()
