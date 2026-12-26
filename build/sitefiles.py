"""Site-wide files for anthem.adjiebrotots.com, from build/manifest.json and the pages in docs/:
home (/), 404.html, privacy/, the page about the two singers (voices.py), the guessing game (game.py), sitemap.xml (with each anthem's share image), robots.txt, llms.txt, ads.txt, CNAME, .nojekyll.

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

from pages import (kind, kind_of, BRAND, DOCS, MANIFEST, PERSON, PUB, REGION_NAMES, SITE, SLOT_BETWEEN, SLOT_MULTI2, SLOT_TOP, TODAY, VOICES_LINK,  # noqa: E402
                   ad, country_title, e, flag, faq_block, faq_ld, footer, head, header)

from rights import CR, RIGHTS  # noqa: E402
from songs import SONGS, TYPES, is_song, song_type  # noqa: E402
import game  # noqa: E402
import voices  # noqa: E402

REGION_ORDER = ['asia', 'europe', 'americas', 'middle-east', 'africa', 'oceania', 'songs']   # songs: the non-anthem pieces, last


def card(k: str, v: dict) -> str:
    """One piece on the home page: flag, country, title, native title, size; data-* for the filters (site.js)."""
    t = song_type(k)
    nat = v['native'][0] if v.get('native') and v['native'][0] != v['title'] else ''
    search = ' '.join([v['country'], v['title'], nat, v.get('english') or '', TYPES[t][0]]).lower()
    tag = '' if t == 'anthem' else f'<span class="an-type">{TYPES[t][0]}</span>'
    return (f'<a class="an-card" href="/{v["country_slug"]}/" data-search="{e(search)}" data-type="{t}" '
            f'data-country="{e(country_key(k, v))}">'
            f'<span class="an-country">{flag(v["country_slug"])}{e(cap(country_title(v["country"])))}</span>'
            f'<span class="an-title">{e(v["title"])}</span>'
            + (f'<span class="an-nat" lang="und">{e(nat)}</span>' if nat else '')
            + tag + f'<span class="an-meta">{len(v["insts"])} instruments · {v["parts"]} parts · {e(v.get("length", ""))}</span></a>')


def cap(s: str) -> str:
    """First letter up: "international workers' movement" reads as a name at the start of a card or option."""
    return s[:1].upper() + s[1:]


def country_key(k: str, v: dict) -> str:
    """The Country filter's value: the country's page slug (a song files under its country's anthem's)."""
    return SONGS[k].get('flag') or v['country_slug'] if is_song(k) else v['country_slug']


def filters(items_k: list) -> str:
    """The filter row (as on tool.adjiebrotots.com): keyword, Type, Country, Reset; site.js does the filtering."""
    types = [t for t in TYPES if any(song_type(k) == t for k, _v in items_k)]
    topt = ''.join(f'<option value="{t}">{TYPES[t][1].split(" of ")[0]}</option>' for t in types)
    nations, bodies = {}, {}
    for k, v in items_k:
        name = country_title(v['country'])
        (nations if song_type(k) == 'anthem' or is_song(k) else bodies)[country_key(k, v)] = cap(name)
    copt = lambda d: ''.join(f'<option value="{e(s)}">{e(n)}</option>' for s, n in sorted(d.items(), key=lambda kv: kv[1].lower()))
    return f'''<section class="filter-panel" aria-labelledby="filterHeading">
  <h2 id="filterHeading" class="visually-hidden">Find a song</h2>
  <form class="filter-grid" id="anFilters" action="#anList" role="search">
    <div class="field field-search"><label for="anSearch">Keyword</label>
      <input id="anSearch" name="q" type="search" placeholder="Country, song or words, e.g. Brazil, Kimigayo" autocomplete="off"/></div>
    <button type="button" class="filter-fold" id="filterFold" aria-expanded="false" aria-controls="anFilters" hidden>More filters</button>
    <div class="field"><label for="anType">Type of song</label>
      <select id="anType" name="type"><option value="all">All types</option>{topt}</select></div>
    <div class="field"><label for="anCountry">Country</label>
      <select id="anCountry" name="country"><option value="all">All countries</option>{copt(nations)}<optgroup label="Organisations and movements">{copt(bodies)}</optgroup></select></div>
    <div class="field field-reset"><button class="filter-reset" id="anReset" type="reset">Reset</button></div>
  </form>
  <p class="results-summary" id="anCount" aria-live="polite">Showing {len(items_k)} songs.</p>
  <p class="results-summary">{VOICES_LINK}</p>
</section>'''


def home(man: dict) -> str:
    items_k = sorted(man.items(), key=lambda kv: country_title(kv[1]['country']).lower())
    items = [v for _k, v in items_k]
    total_parts = sum(v['parts'] for v in items)
    anthems = [(k, v) for k, v in items_k if song_type(k) == 'anthem']
    others = [(k, v) for k, v in items_k if song_type(k) != 'anthem']
    n_anthems = len(anthems)
    also = (f' Also here, in a group of their own: {len(others)} songs that are not national anthems.') if others else ''
    title = 'National Anthem Sheet Music & Orchestra MIDI | Anthem Madness'
    desc = (f'Free sheet music and MIDI of {n_anthems} national anthems in full orchestral arrangements: read the full '
            f'score as the orchestra plays, the melody with lyrics and every instrument as a PDF part (violin, flute, trumpet ...).')
    # national anthems by region, with a banner after each region but the last, inside its grid: site.js spans it
    # over the empty cells of the last row when there are two or more, else it takes a row of its own under the cards
    regions = [r for r in REGION_ORDER if any(v['region'] == r for _k, v in anthems)]
    parts = []
    for r in regions:
        cards = [card(k, v) for k, v in anthems if v['region'] == r]
        if r != regions[-1]:
            cards.append(ad(SLOT_BETWEEN, fmt='horizontal', cls='ad-cell', extra=' data-full-width-responsive="false"'))
        parts.append(f'<section class="region" aria-labelledby="r-{r}"><h3 id="r-{r}">{REGION_NAMES[r]}</h3>'
                     f'<div class="an-grid">{"".join(cards)}</div></section>')
    groups = [f'<section class="an-group" id="g-anthem" aria-labelledby="h-anthem"><div class="group-head">'
              f'<h2 id="h-anthem">National anthems</h2><span class="group-count">{n_anthems}</span></div>'
              f'<p class="group-lead">The anthem of each country or nation, by region.</p>{"".join(parts)}</section>']
    if others:
        parts = []
        for t in [t for t in TYPES if t != 'anthem' and any(song_type(k) == t for k, _v in others)]:
            cards = [card(k, v) for k, v in others if song_type(k) == t]
            parts.append(f'<section class="region" aria-labelledby="r-{t}"><h3 id="r-{t}">{TYPES[t][1]}</h3>'
                         f'<div class="an-grid">{"".join(cards)}</div></section>')
        groups.append(f'<section class="an-group" id="g-other" aria-labelledby="h-other"><div class="group-head">'
                      f'<h2 id="h-other">Other songs</h2><span class="group-count">{len(others)}</span></div>'
                      f'<p class="group-lead">Not national anthems: the songs of organisations and movements, and '
                      f'other songs from a country.</p>{"".join(parts)}</section>')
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
        {'@type': 'CollectionPage', '@id': SITE + '/', 'url': SITE + '/', 'name': title, 'description': desc,
         'isPartOf': {'@id': SITE + '/#website'}, 'dateModified': TODAY.isoformat(),
         'mainEntity': {'@type': 'ItemList', 'numberOfItems': len(items), 'itemListElement': [
             {'@type': 'ListItem', 'position': i + 1, 'url': f'{SITE}/{v["country_slug"]}/',
              'name': f'{v["title"]} ({kind_of(k)[0]} {country_title(v["country"])})'} for i, (k, v) in enumerate(items_k)]}},
        {'@type': 'Person', '@id': PERSON, 'name': 'Adjie Brotosukmono', 'alternateName': 'adjiebrotot',
         'url': 'https://www.adjiebrotots.com/'},
        faq_ld(faq)]}
    body = f'''<main class="container">
<div class="page-title home-title">
  <h1>National anthem sheet music &amp; orchestra MIDI</h1>
  <p class="geo">Sheet music and MIDI of {n_anthems} national anthems arranged for full orchestra: the full score, a part for every instrument and the melody with its words. {total_parts} parts in all.{also}</p>
</div>
{ad(SLOT_TOP, fmt='horizontal', cls='ad-top')}
{filters(items_k)}
<div id="anList">{''.join(groups)}</div>
<p class="no-match" id="noMatch" hidden>No song matches these filters yet. <button type="button" class="link-btn" id="anClear">Show all songs</button></p>
{faq_block(faq)}
{ad(SLOT_MULTI2, fmt='autorelaxed', cls='ad-multi')}
</main>
'''
    first = next((v['image'] for v in items if v.get('image')), '/assets/img/anthem-madness-square.png')
    return head(title=title, desc=desc, url='/', image=first, jsonld=ld,
                keywords='national anthem sheet music, national anthem midi, national anthem orchestra, '
                         'anthem violin sheet music, anthem pdf') + header() + body + footer()


def not_found() -> str:
    body = '''<main class="container"><div class="page-title"><h1>Page not found</h1>
<p class="geo">That page is not here. Every anthem is listed on the <a href="/">home page</a>; each has a page per instrument at anthem.adjiebrotots.com/&lt;country&gt;/&lt;instrument&gt;/.</p></div></main>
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
             '## Anthems', '']
    for k, v in [kv for kv in items_k if not is_song(kv[0])] + ([('', None)] if any(is_song(k) for k, _ in items_k) else []) + [kv for kv in items_k if is_song(kv[0])]:
        if v is None:
            lines += ['', '## Non-anthem', '']
            continue
        nat = v['native'][0] if v.get('native') and v['native'][0] != v['title'] else ''
        lines.append(f'- [{v["title"]}]({SITE}/{v["country_slug"]}/): {kind_of(k)[1].replace("the ", "", 1)} {country_title(v["country"])}'
                     + (f' ({nat})' if nat else '') + f'; {v.get("key_meter", "")}, {v.get("length", "")}; '
                     f'instruments: {", ".join(v["insts"])}.')
    return '\n'.join(lines) + '\n'


def main():
    man = json.loads(MANIFEST.read_text())
    (DOCS / 'index.html').write_text(home(man))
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
