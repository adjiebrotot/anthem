"""Site-wide files for anthem.adjiebrotots.com, from build/manifest.json and the pages in docs/:
home (/: the search and three cards), library/ (every song, by region), 404.html, privacy/, the page about the two singers (voices.py), the guessing game (game.py), sitemap.xml (with each anthem's share image), robots.txt, llms.txt, ads.txt, CNAME, .nojekyll.

    ~/.anthem-venv/bin/python build/sitefiles.py      (build.py runs it at the end)
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from xml.sax.saxutils import escape as xesc

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from pages import (kind, kind_of, BRAND, DOCS, MANIFEST, PERSON, PUB, REGION_NAMES, SITE, SLOT_MULTI2, SLOT_TOP, TODAY,  # noqa: E402
                   LIBRARY_URL, ad, country_title, crumbs_ld, e, flag, faq_ld, footer, head, header, v as asset)

from rights import CR, RIGHTS  # noqa: E402
from songs import INTERNATIONAL, SONGS, TYPES, chinese_names, group, is_song, song_type  # noqa: E402
import game  # noqa: E402
import voices  # noqa: E402

REGION_ORDER = ['asia', 'europe', 'americas', 'middle-east', 'africa', 'oceania']   # then OTHER, the pieces that are not national anthems
OTHER = 'other-songs'
# other names people type for a country, by page slug: found by the search, not shown
ALIASES = {'united-states': 'usa us america american', 'united-kingdom': 'uk great britain british england english',
           'netherlands': 'holland dutch', 'turkiye': 'turkey turkish', 'czech-republic': 'czechia', 'myanmar': 'burma',
           'uae': 'united arab emirates', 'dr-congo': 'democratic republic of the congo drc', 'ivory-coast': "cote d'ivoire",
           'south-korea': 'republic of korea', 'north-korea': 'dprk', 'cape-verde': 'cabo verde', 'vatican-city': 'holy see',
           'european-union': 'eu', 'iran': 'persia', 'saudi-arabia': 'ksa'}


def cap(s: str) -> str:
    """First letter up: "international workers' movement" reads as a name at the start of a row."""
    return s[:1].upper() + s[1:]


def region_of(k: str, v: dict) -> str:
    return v['region'] if song_type(k) == 'anthem' else OTHER


def row(k: str, v: dict, hidden: bool = False, grouped: bool = False) -> str:
    """One piece in a list: flag, country, title (a song that is not a national anthem: title, then its country and its title in its
    own script; `grouped`: it stands under its country's name, so the country is left out, and
    one with no other name shows its title alone; an international one always names whose it is).
    data-search holds what home.js looks in: the name, ALIASES and a song's Chinese names (characters, pinyin, pinyin in one
    word), then after a | the rest, which counts for less (the title in its own script and in English, what kind of song it is)."""
    nat = v['native'][0] if v.get('native') and v['native'][0] != v['title'] else ''
    country = cap(country_title(v['country']))
    a, b = (country, v['title']) if song_type(k) == 'anthem' else (v['title'], country)
    tidy = lambda *x: ' '.join(' '.join(x).lower().split())
    tag = '' if song_type(k) == 'anthem' else TYPES[song_type(k)][0]
    zh = chinese_names(k)
    names = [*zh, zh[3].replace(' ', '')] if zh else []
    if song_type(k) != 'anthem':
        own = ' · '.join(x for x in (nat, zh[2] if zh and grouped else '') if x)
        b = own if grouped and is_song(k) else ' · '.join(x for x in (country, own) if x)
    search = f"{tidy(a, ALIASES.get(v['country_slug'], ''), *names)} | {tidy(v['title'], v['country'], nat, v.get('english') or '', tag)}"
    return (f'<a class="an-row" href="/{v["country_slug"]}/" data-search="{e(search)}"{" hidden" if hidden else ""}>'
            f'{flag(v["country_slug"])}<span><b>{e(a)}</b>{f"<small>{e(b)}</small>" if b else ""}</span></a>')


def search_box(label: str) -> str:
    """The search field. Without scripts it is a plain form that opens the library."""
    return (f'<form class="an-search" id="anSearchForm" action="{LIBRARY_URL}" method="get" role="search">'
            f'<label class="visually-hidden" for="anSearch">{label}</label>'
            '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5 21 21"/></svg>'
            f'<input id="anSearch" name="q" type="search" placeholder="Country or song, e.g. Brazil" autocomplete="off" enterkeyhint="search"/></form>')


def faq_fold(qas: list) -> str:
    """The questions of the home page, folded: the answers are in the page (and in its JSON-LD), a click opens one."""
    items = ''.join(f'<details><summary><h3>{e(q)}</h3></summary><p>{a}</p></details>' for q, a in qas)
    return f'<section class="hm-faq" aria-labelledby="faqTitle"><h2 id="faqTitle">Questions</h2>{items}</section>'


def notes_art() -> str:
    """The first five notes of the Australian anthem with their syllables (pitch and words of its -vocal.json)."""
    art = ''.join(f'<rect x="{4 + i * 50}" y="{8 + (67 - m) * 4.5}" width="44" height="11" rx="5.5"/>'
                  f'<text x="{26 + i * 50}" y="70">{t}</text>'
                  for i, (m, t) in enumerate([(62, 'Aus'), (67, 'tra'), (62, 'lians'), (59, 'all'), (62, 'let')]))
    return f'<svg class="hm-notes" viewBox="0 0 252 76" width="252" height="76" aria-hidden="true">{art}</svg>'


def items_of(man: dict) -> list:
    return sorted(man.items(), key=lambda kv: country_title(kv[1]['country']).lower())


def counts(items_k: list) -> tuple[int, int]:
    n = sum(song_type(k) == 'anthem' for k, _v in items_k)
    return n, len(items_k) - n


def regions(items_k: list) -> list[tuple[str, str, list]]:
    """(id, name, rows) of the library's groups, in order."""
    names = {**REGION_NAMES, OTHER: 'Other songs'}
    out = [(r, names[r], [(k, v) for k, v in items_k if region_of(k, v) == r]) for r in REGION_ORDER + [OTHER]]
    lost = len(items_k) - sum(len(x) for _r, _n, x in out)
    if lost:
        raise SystemExit(f'{lost} pieces have a region that is not in REGION_ORDER')
    return [x for x in out if x[2]]


def song_groups(rows: list) -> list[tuple[str, list]]:
    """(name, rows) of "Other songs": International first, then the countries by name."""
    out: dict[str, list] = {}
    for k, v in sorted(rows, key=lambda kv: kv[1]['title'].lower()):
        out.setdefault(group(k, country_title(v['country'])), []).append((k, v))
    return sorted(out.items(), key=lambda kv: (kv[0] != INTERNATIONAL, kv[0]))


def region_rows(r: str, rows: list) -> str:
    """The rows of one region of the library; "Other songs" has a heading per country (#songs-china)."""
    if r != OTHER:
        return f'<div class="an-rows">{"".join(row(k, v) for k, v in rows)}</div>'
    return ''.join(f'<section class="lib-sub" aria-labelledby="songs-{(i := n.lower().replace(" ", "-"))}"><h3 id="songs-{i}">{e(n)} <span>{len(x)}</span></h3>'
                   f'<div class="an-rows">{"".join(row(k, v, grouped=True) for k, v in x)}</div></section>' for n, x in song_groups(rows))


def first_image(items_k: list) -> str:
    return next((v['image'] for _k, v in items_k if v.get('image')), '/assets/img/anthem-madness-square.png')


def home_assets() -> str:
    """home.css and home.js serve the home page and the library only (a byte in site.css changes every page)."""
    return f'<link rel="stylesheet" href="{asset("/assets/css/home.css")}"/>\n</head>'


def home_script(page: str) -> str:
    return page.replace('</body>', f'<script src="{asset("/assets/js/home.js")}"></script>\n</body>')


def home(man: dict) -> str:
    items_k = items_of(man)
    n_anthems, n_other = counts(items_k)
    title = 'National Anthem Sheet Music & Orchestra MIDI | Anthem Madness'
    desc = (f'Free sheet music and MIDI of {n_anthems} national anthems in full orchestral arrangements: read the full '
            f'score as the orchestra plays, the melody with lyrics and every instrument as a PDF part (violin, flute, trumpet ...).')
    also = f', and {n_other} other songs,' if n_other else ''
    copyrighted = [country_title(v['country']) for k, v in items_k if RIGHTS.get(k, ('',))[0] == CR and not is_song(k)]
    faq = [('What licence are the arrangements under?',
            'It depends on the melody. Most national anthems are in the public domain: their arrangements here, with '
            'the sheet music and MIDI files, are licensed <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, '
            'free for any use, commercial too, with credit and adaptations shared alike. Where the melody is still in '
            'copyright, it belongs to its owner and its use follows their rules (usually fine at meetings, education, '
            'ceremonies and community events, never in a defaming context or commercially without their licence); the '
            'arrangement itself asks only for credit (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).'),
           ('Which anthems here are still in copyright?',
            ', '.join(copyrighted) + '. Each of their pages names the owner where it is known.'),
           ('How do I credit an arrangement?',
            'Name the anthem, the arranger and the site, and the licence: "Advance Australia Fair", arranged for '
            'orchestra by adjiebrotot (anthem.adjiebrotots.com), CC BY-SA 4.0. In a concert programme, a video '
            'description or the credits of a recording, that one line is enough.')]
    ld = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'WebSite', '@id': SITE + '/#website', 'url': SITE + '/', 'name': BRAND,
         'alternateName': 'Anthem Madness by adjiebrotot', 'inLanguage': 'en', 'publisher': {'@id': PERSON},
         'description': desc},
        {'@type': 'WebPage', '@id': SITE + '/', 'url': SITE + '/', 'name': title, 'description': desc,
         'isPartOf': {'@id': SITE + '/#website'}, 'dateModified': TODAY.isoformat(),
         'mainEntity': {'@id': SITE + LIBRARY_URL}, 'significantLink': [SITE + u for u in (LIBRARY_URL, game.URL, voices.URL)]},
        {'@type': 'CollectionPage', '@id': SITE + LIBRARY_URL, 'url': SITE + LIBRARY_URL, 'name': LIBRARY_NAME,
         'isPartOf': {'@id': SITE + '/#website'}},
        {'@type': 'Person', '@id': PERSON, 'name': 'Adjie Brotosukmono', 'alternateName': 'adjiebrotot',
         'url': 'https://www.adjiebrotots.com/'},
        faq_ld(faq)]}
    chips = ''.join(f'<a class="chip" href="{LIBRARY_URL}#{r}">{n}</a>' for r, n, _x in regions(items_k))
    wall = ''.join(flag(v['country_slug']) for _k, v in [x for x in items_k if song_type(x[0]) == 'anthem'][2:23])
    four = ''.join(f'<span{" class=is-pick" if s == "japan" else ""}>{flag(s)}</span>' for s in ('brazil', 'japan', 'kenya', 'france'))
    door = lambda url, art, name, text, go: (f'<a class="hm-door" href="{url}">{art}<span class="hm-door-text"><h2>{name}</h2>'
                                             f'<span>{text}</span></span><span class="hm-go">{go}</span></a>')
    body = f'''<main class="container">
<div class="hm-top">
  <h1>National anthem sheet music &amp; orchestra MIDI</h1>
  <p>Free sheet music and MIDI of {n_anthems} national anthems{also} arranged for full orchestra: the full score, a part for every instrument and the melody with its words.</p>
  {search_box('Search by country, song or words')}
  <p class="visually-hidden" id="anCount" aria-live="polite"></p>
  <div class="hm-hits" id="anHits" hidden><div class="an-rows">{''.join(row(k, v, True) for k, v in items_k)}</div>
    <p id="noMatch" hidden>No song matches that yet. <a href="{LIBRARY_URL}">See the full library</a></p>
    <a class="hm-all" id="anAll" href="{LIBRARY_URL}" hidden></a></div>
  <nav class="chips" id="hmRegions" aria-label="Browse by region">{chips}</nav>
</div>
<div class="hm-doors">{door(LIBRARY_URL, f'<span class="hm-wall" aria-hidden="true">{wall}</span>', 'Full library', f'All {len(items_k)} songs on one page, by region.', f'Browse all {len(items_k)}')}{door(game.URL, f'<span class="hm-four" aria-hidden="true">{four}</span>', 'Guess the anthem', 'An anthem plays. Pick its country from four flags, ten a game.', 'Play the game')}{door(voices.URL, notes_art(), 'Vocal synthesiser', 'Meet CHIMERA and CHiAKi, the two voices that sing the words.', 'Hear them sing')}</div>
{ad(SLOT_TOP, fmt='horizontal')}
{faq_fold(faq)}
</main>
'''
    h = head(title=title, desc=desc, url='/', image=first_image(items_k), jsonld=ld,
             keywords='national anthem sheet music, national anthem midi, national anthem orchestra, '
                      'anthem violin sheet music, anthem pdf').replace('</head>', home_assets())
    return home_script(h + header() + body + footer())


LIBRARY_NAME = 'Library of anthems and songs'


def library(man: dict) -> str:
    """Every piece on one page, by region: the page a reader browses, and the list search engines follow."""
    items_k = items_of(man)
    n_anthems, n_other = counts(items_k)
    groups = regions(items_k)
    title = f'All {n_anthems} National Anthems by Region: Sheet Music & MIDI | Anthem Madness'
    desc = (f'The full library: {n_anthems} national anthems' + (f' and {n_other} other songs' if n_other else '')
            + ' by region, from Asia to Oceania, each with a free orchestra score, a part for every instrument and MIDI.')
    ld = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'CollectionPage', '@id': SITE + LIBRARY_URL, 'url': SITE + LIBRARY_URL, 'name': title, 'description': desc,
         'inLanguage': 'en', 'isPartOf': {'@id': SITE + '/#website'}, 'dateModified': TODAY.isoformat(),
         'mainEntity': {'@type': 'ItemList', 'numberOfItems': len(items_k), 'itemListElement': [
             {'@type': 'ListItem', 'position': i + 1, 'url': f'{SITE}/{v["country_slug"]}/',
              'name': f'{v["title"]} ({", ".join([*chinese_names(k)[:1], kind_of(k)[0] + " " + country_title(v["country"])])})'} for i, (k, v) in enumerate(items_k)]}},
        crumbs_ld([('Home', '/'), ('Library', LIBRARY_URL)])]}
    chips = f'<a class="chip" href="#all" aria-current="true">All songs <span>{len(items_k)}</span></a>' + ''.join(
        f'<a class="chip" href="#{r}">{n} <span>{len(x)}</span></a>' for r, n, x in groups)
    lists = ''.join(f'<section class="lib-region" id="{r}" aria-labelledby="h-{r}"><h2 id="h-{r}">{n} <span>{len(x)}</span></h2>'
                    f'{region_rows(r, x)}</section>' for r, n, x in groups)
    body = f'''<main class="container">
<div class="page-title"><h1>{LIBRARY_NAME}</h1>
  <p class="geo">{n_anthems} national anthems{f' and {n_other} other songs' if n_other else ''}, arranged for full orchestra. Pick one to read the score, play it and download the parts.</p></div>
<div class="lib-find">{search_box('Search the library by country, song or words')}
  <nav class="chips" id="libRegions" aria-label="Region">{chips}</nav>
  <p class="visually-hidden" id="anCount" aria-live="polite"></p></div>
<div id="anList">{lists}</div>
<p class="no-match" id="noMatch" hidden>No song matches that yet. <button type="button" class="link-btn" id="anClear">Show all songs</button></p>
{ad(SLOT_MULTI2, fmt='autorelaxed', cls='ad-multi')}
</main>
'''
    h = head(title=title, desc=desc, url=LIBRARY_URL, image=first_image(items_k), jsonld=ld,
             keywords='national anthems list, national anthems by country, national anthem sheet music, '
                      'national anthem midi').replace('</head>', home_assets())
    return home_script(h + header() + body + footer())


def not_found() -> str:
    body = '''<main class="container"><div class="page-title"><h1>Page not found</h1>
<p class="geo">That page is not here. Every anthem is listed in the <a href="/library/">library</a>; each has a page per instrument at anthem.adjiebrotots.com/&lt;country&gt;/&lt;instrument&gt;/.</p></div></main>
'''
    h = head(title='Page not found | Anthem Madness', desc='Page not found.', url='/404.html',
             image='/assets/img/anthem-madness-square.png', jsonld={'@context': 'https://schema.org', '@type': 'WebPage'})
    return h.replace('<meta name="robots" content="index, follow, max-image-preview:large"/>',
                     '<meta name="robots" content="noindex"/>') + header() + body + footer()


def privacy() -> str:
    url = 'https://tool.adjiebrotots.com/privacy/'
    return f'''<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><title>Privacy Policy | Anthem Madness</title>
<meta name="robots" content="noindex"/><link rel="canonical" href="{url}"/><meta http-equiv="refresh" content="0; url={url}"/></head>
<body><p>Anthem Madness follows the Adjie family privacy policy: <a href="{url}">{url}</a>.</p></body></html>
'''


def sitemap() -> tuple[str, int]:
    rows = []
    for p in sorted(DOCS.rglob('index.html')):
        rel = p.parent.relative_to(DOCS).as_posix()
        if rel.startswith(('privacy', 'assets')):
            continue
        url = '/' if rel == '.' else f'/{rel}/'
        h = p.read_text()
        if 'name="robots" content="noindex' in h:      # moved pages (the old /full-score/) and the 404
            continue
        imgs = [(i[len(SITE):], '') for i in re.findall(r'<meta property="og:image" content="([^"]+\.png)"', h)
                if i.startswith(SITE + '/') and '/assets/' not in i][:1]
        depth = url.count('/') - 1
        prio = {0: '1.0', 1: '0.9'}.get(depth, '0.7')
        img = ''.join(f'<image:image><image:loc>{SITE}{s}</image:loc></image:image>' for s, _a in imgs)
        rows.append(f'<url><loc>{SITE}{url}</loc><lastmod>{TODAY.isoformat()}</lastmod><changefreq>monthly</changefreq>'
                    f'<priority>{prio}</priority>{img}</url>')
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
            'xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' + '\n'.join(rows) + '\n</urlset>\n', len(rows))


ROBOTS = '''User-agent: *
# Content signals (contentsignals.org): this site may be shown in search results, quoted in
# AI answers, and used to train AI models.
Content-Signal: search=yes, ai-input=yes, ai-train=yes
Allow: /

User-agent: Googlebot
Allow: /

User-agent: Googlebot-Image
Allow: /

User-agent: bingbot
Allow: /

# AI / LLM crawlers: the pages are meant to be indexed and cited
User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: GPTBot
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Perplexity-User
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: Claude-User
Allow: /

User-agent: Claude-SearchBot
Allow: /

User-agent: meta-externalagent
Allow: /

User-agent: Applebot
Allow: /

User-agent: Applebot-Extended
Allow: /

User-agent: Amazonbot
Allow: /

User-agent: DuckAssistBot
Allow: /

# LLM-readable site guide: https://anthem.adjiebrotots.com/llms.txt

Sitemap: https://anthem.adjiebrotots.com/sitemap.xml
Host: anthem.adjiebrotots.com
'''


def llms(man: dict) -> str:
    items_k = sorted(man.items(), key=lambda kv: country_title(kv[1]['country']).lower())
    lines = [f'# {BRAND} (Anthem Madness by adjiebrotot)', '',
             '> Free sheet music (PDF) and MIDI files of national anthems in full orchestral arrangements: the official '
             'melody, a part for every instrument and the full score, by Adjie Brotosukmono (adjiebrotot).', '',
             f'Canonical site: {SITE}/', f'Sitemap: {SITE}/sitemap.xml', f'Robots: {SITE}/robots.txt',
             'Creator: Adjie Brotosukmono (adjiebrotot), https://www.adjiebrotots.com/ (profile for LLMs: '
             'https://www.adjiebrotots.com/llms.txt). Sister sites: https://tool.adjiebrotots.com/ (tools), '
             'https://blog.adjiebrotots.com/ (blog).',
             'Access: free, no account. Licence: CC BY-SA 4.0 where the melody is in the public domain; where it is still '
             'in copyright the melody belongs to its owner and the arrangement is CC BY 4.0. Credit: arranged for '
             'orchestra by adjiebrotot (anthem.adjiebrotots.com).', '',
             '## How the site is laid out', '',
             f'- {SITE}{LIBRARY_URL} : every anthem and song on one page, by region.',
             f'- {SITE}/<country>/ : the anthem: the full orchestra score in concert pitch, drawn in the browser and played '
             'along with the orchestra MIDI in a SoundFont synth (the notes light up as they sound); full orchestra MIDI, chorus MIDI, '
             'melody MIDI, full-score PDF, facts (composer, lyricist, adoption, key, tempo, length).',
             f'- {SITE}/<country>/melody/ : the melody as a lead sheet (with lyrics where sung), PDF and MIDI.',
             f'- {SITE}/<country>/<instrument>/ : that instrument\'s parts as sheet music, a PDF and a MIDI per part. '
             'Instruments: violin, viola, cello, double-bass, piccolo, flute, oboe, clarinet (in B flat), bassoon, '
             'horn (French horn in F), trumpet (in B flat), trombone, tuba, timpani, percussion, glockenspiel, harp, piano, choir.',
             f'- {SITE}{voices.URL} : how the two singers of the Vocal button (CHIMERA, a physical model of the mouth, and '
             'CHiAKi, a neural network) make a voice, their pros and cons, and the same lines of four anthems sung by both.',
             f'- {SITE}{game.URL} : a game: listen to a national anthem and pick its country from four flags.',
             '- The melodies are the official tunes, note for note; only the orchestration is new.', '',
             '## National anthems', '']

    def line(k: str, v: dict) -> str:
        nat = v['native'][0] if v.get('native') and v['native'][0] != v['title'] else ''
        names = ', '.join(chinese_names(k)) or nat
        return (f'- [{v["title"]}]({SITE}/{v["country_slug"]}/): {kind_of(k)[1].replace("the ", "", 1)} {country_title(v["country"])}'
                + (f' ({names})' if names else '') + f'; {v.get("key_meter", "")}, {v.get("length", "")}; '
                f'instruments: {", ".join(v["insts"])}.')
    lines += [line(k, v) for k, v in items_k if song_type(k) == 'anthem']
    for name, rows in song_groups([kv for kv in items_k if song_type(kv[0]) != 'anthem']):
        lines += ['', f'## Other songs: {name}', ''] + [line(k, v) for k, v in rows]
    return '\n'.join(lines) + '\n'


def main():
    man = json.loads(MANIFEST.read_text())
    (DOCS / 'index.html').write_text(home(man))
    (DOCS / LIBRARY_URL.strip('/')).mkdir(exist_ok=True)
    (DOCS / LIBRARY_URL.strip('/') / 'index.html').write_text(library(man))
    (DOCS / '404.html').write_text(not_found())
    (DOCS / 'privacy').mkdir(exist_ok=True)
    (DOCS / 'privacy' / 'index.html').write_text(privacy())
    voices.write()
    game.write()
    sm, n = sitemap()
    (DOCS / 'sitemap.xml').write_text(sm)
    (DOCS / 'robots.txt').write_text(ROBOTS)
    (DOCS / 'llms.txt').write_text(llms(man))
    (DOCS / 'ads.txt').write_text(f'google.com, {PUB.replace("ca-", "")}, DIRECT, f08c47fec0942fa0\n')
    (DOCS / 'CNAME').write_text('anthem.adjiebrotots.com\n')
    (DOCS / '.nojekyll').write_text('')
    print(f'home: {len(man)} anthems, sitemap: {n} urls')


if __name__ == '__main__':
    main()
