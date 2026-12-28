"""HTML for anthem.adjiebrotots.com: home; per anthem the full orchestra score (/<country>/), the melody
(/<country>/melody/) and one page per instrument, each with the score drawn in the browser and the orchestra player.

Static pages in the Adjie family design (tokens, theme cookie and dropdowns copied from tool.adjiebrotots.com) with
the Anthem Madness brand. Every page carries its anthem's native title and native instrument words for search.
"""
from __future__ import annotations

import datetime as dt
import html
import json
from pathlib import Path

from engrave import COMPOUND, DIV, beat_unit
from i18n import LANG_OF, native_phrase, words
import random
import re

from rights import CR, composer, licence, lyricist, rights
from songs import chinese_names, is_song, toneless
from support import message as treat

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / 'docs'
MANIFEST = Path(__file__).resolve().parent / 'manifest.json'
SITE = 'https://anthem.adjiebrotots.com'
BRAND = 'Anthem Madness'
PUB = 'ca-pub-8730116101825381'
GA = 'G-VYTV157ST0'
GTM = 'GTM-KGM2M2GV'   # Google Tag Manager container
TODAY = dt.date.today()
LIBRARY_URL = '/library/'     # every piece on one page (sitefiles.py); no country may take this folder
GAME_URL = '/national-anthem-guessing-game/'        # game.py
VOICES_URL = '/chiaki-chimera-vocal-generator/'     # the page about the two singers (voices.py)
PERSON = 'https://www.adjiebrotots.com/#person'

SLOT_TOP = '4716600974'        # Display 1: banner under the title
SLOT_BETWEEN = '4447514374'    # Display 2: under the score
SLOT_MULTI1 = '9720022354'     # Multiplex 1 (not placed)
SLOT_MULTI2 = '4659267360'     # Multiplex 2
SLOT_ARTICLE = '1433722275'    # In-article (not placed: no ads between the about sections and the FAQ)
SLOT_SIDE = '3134432708'       # Display 4: sticky sidebar

REGION_NAMES = {'asia': 'Asia', 'europe': 'Europe', 'americas': 'The Americas', 'middle-east': 'Middle East',
                'africa': 'Africa', 'oceania': 'Oceania', 'songs': 'Non-anthem'}

e = html.escape


def v(asset: str) -> str:
    """asset path + ?v=<hash of its content>: a changed stylesheet or script reaches readers at once."""
    import hashlib
    return f'{asset}?v={hashlib.md5((DOCS / asset.lstrip("/")).read_bytes()).hexdigest()[:8]}'


def kb(n: int) -> str:
    return f'{n / 1024:.0f} KB' if n < 1024 * 1024 else f'{n / 1048576:.1f} MB'


def country_name(c: str) -> str:
    return c  # "the United States" stays as written for running text


def country_title(c: str) -> str:
    return c[4:] if c.lower().startswith('the ') else c


# flag file (docs/assets/img/flags/<code>.svg, from the flag-icons package, MIT) per country slug. An SVG, not an
# emoji: Windows draws flag emoji as two letters.
FLAGS = {
    # not countries: drawn for this site (no flag-icons file): the Olympic rings, and the plain red flag of the
    # workers' movement
    'olympic-movement': 'olympic', 'international-workers-movement': 'red-flag',
    'algeria': 'dz', 'austria': 'at', 'bangladesh': 'bd', 'dr-congo': 'cd', 'egypt': 'eg', 'ethiopia': 'et',
    'hungary': 'hu', 'kazakhstan': 'kz', 'kenya': 'ke', 'kuwait': 'kw', 'morocco': 'ma', 'nigeria': 'ng',
    'oman': 'om', 'pakistan': 'pk', 'sudan': 'sd', 'tanzania': 'tz', 'uganda': 'ug', 'uzbekistan': 'uz',
    'yemen': 'ye', 'friendly-father': 'kp', 'home-singapore': 'sg',
    'the-road-ahead': 'sg', 'i-am-australian': 'au', 'we-are-singapore': 'sg',   # songs: their country's flag
    'where-i-belong': 'sg', 'pla-march': 'cn', 'wo-he-wo-de-zuguo': 'cn', 'wo-de-zuguo': 'cn', 'gechang-zuguo': 'cn',
    'without-the-communist-party': 'cn', 'learn-from-lei-feng': 'cn',
    'halo-halo-bandung': 'id', 'hari-merdeka': 'id', 'berkibarlah-benderaku': 'id',
    'maju-tak-gentar': 'id', 'ibu-kita-kartini': 'id', 'garuda-pancasila': 'id',
    'bagimu-negeri': 'id', 'tanah-airku': 'id', 'dari-sabang-sampai-merauke': 'id',
    'satu-nusa-satu-bangsa': 'id', 'keranamu-malaysia': 'my', 'malaysia-madani-rakyat-disantuni': 'my',
    'argentina': 'ar', 'asean': 'asean', 'australia': 'au', 'bahrain': 'bh', 'belgium': 'be', 'brazil': 'br',
    'brunei': 'bn', 'cambodia': 'kh', 'canada': 'ca', 'china': 'cn', 'colombia': 'co', 'denmark': 'dk',
    'european-union': 'eu', 'finland': 'fi', 'france': 'fr', 'germany': 'de', 'greece': 'gr', 'india': 'in',
    'iran': 'ir', 'ireland': 'ie', 'italy': 'it', 'japan': 'jp', 'laos': 'la', 'malaysia': 'my', 'mexico': 'mx',
    'mongolia': 'mn', 'netherlands': 'nl', 'new-zealand': 'nz', 'north-korea': 'kp', 'norway': 'no', 'peru': 'pe',
    'philippines': 'ph', 'poland': 'pl', 'portugal': 'pt', 'qatar': 'qa', 'romania': 'ro', 'saudi-arabia': 'sa',
    'singapore': 'sg', 'south-africa': 'za', 'south-korea': 'kr', 'spain': 'es', 'sweden': 'se',
    'switzerland': 'ch', 'taiwan': 'tw', 'thailand': 'th', 'turkiye': 'tr', 'uae': 'ae', 'ukraine': 'ua',
    'united-kingdom': 'gb', 'united-states': 'us', 'vatican-city': 'va', 'venezuela': 've', 'vietnam': 'vn',
    'indonesia': 'id', 'iraq': 'iq', 'israel': 'il', 'myanmar': 'mm', 'russia': 'ru', 'south-sudan': 'ss',
    'angola': 'ao', 'cameroon': 'cm', 'cape-verde': 'cv', 'chile': 'cl', 'croatia': 'hr', 'curacao': 'cw', 'ecuador': 'ec', 'ghana': 'gh', 'haiti': 'ht', 'ivory-coast': 'ci', 'jordan': 'jo', 'lebanon': 'lb', 'mozambique': 'mz', 'nepal': 'np', 'palestine': 'ps', 'panama': 'pa', 'paraguay': 'py', 'scotland': 'gb-sct', 'senegal': 'sn', 'sri-lanka': 'lk', 'tunisia': 'tn', 'uruguay': 'uy', 'wales': 'gb-wls',
    'syria': 'sy', 'niger': 'ne', 'mali': 'ml', 'burkina-faso': 'bf', 'madagascar': 'mg', 'malawi': 'mw',
    'zambia': 'zm', 'zimbabwe': 'zw', 'somalia': 'so', 'guatemala': 'gt', 'cuba': 'cu', 'bolivia': 'bo',
    'dominican-republic': 'do', 'czech-republic': 'cz', 'serbia': 'rs', 'belarus': 'by', 'azerbaijan': 'az',
    'puerto-rico': 'pr', 'catalonia': 'es-ct', 'afghanistan': 'af',
}


def flag(country_slug: str) -> str:
    """The country's flag as a small image (decorative: the name sits beside it), '' if there is none."""
    code = FLAGS.get(country_slug)
    if not code:
        return ''
    return (f'<img class="flag" src="/assets/img/flags/{code}.svg" alt="" width="24" height="18" '
            f'loading="lazy" decoding="async">')


ORGS = {'asean-anthem', 'european-union-anthem',   # anthems of a union of nations, not of a nation,
        'olympic-anthem', 'internationale-anthem'}  # or of a movement across nations


def kind(slug: str) -> str:
    """'National Anthem', 'Anthem' for ASEAN, the EU, the Olympic movement and the Internationale, 'Song' for a piece that is not an anthem (songs.py)."""
    return 'Song' if is_song(slug) else 'Anthem' if slug in ORGS else 'National Anthem'


def kind_of(slug: str) -> tuple[str, str]:
    """How a page names what the piece is, before the country: ('National Anthem of', 'the national anthem of'),
    for a song ('Song from', 'a song from')."""
    if is_song(slug):
        return 'Song from', 'a song from'
    k = kind(slug)
    return f'{k} of', f'the {k.lower()} of'


# ------------------------------------------------------------------------------------------------ manifest
def registry(built, anthems, orch, slugs_all):
    """Merge this build into build/manifest.json (what exists on the site) and return it."""
    man = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    for b in built:
        m = b.arr.meta
        man[b.arr.slug] = dict(country=m['country'], country_slug=b.country, title=m['title'],
                               english=m.get('english'), region=m['region'], native=m['native'][:1],
                               insts=[g.inst.slug for g in b.insts], key_meter=b.arr.desc.get('key_meter', ''),
                               length=b.arr.desc.get('length', ''), parts=len(b.arr.parts),
                               image=b.image,
                               updated=TODAY.isoformat())
    MANIFEST.write_text(json.dumps(man, indent=1, ensure_ascii=False, sort_keys=True))
    return man


# ------------------------------------------------------------------------------------------------ pieces
def ad(slot: str, fmt: str = 'auto', cls: str = '', extra: str = '') -> str:
    f = f' data-ad-format="{fmt}"' if fmt else ''
    full = ' data-full-width-responsive="true"' if fmt == 'auto' else ''
    return (f'<div class="ad-slot {cls}"><ins class="adsbygoogle" style="display:block" data-ad-client="{PUB}" '
            f'data-ad-slot="{slot}"{f}{full}{extra}></ins></div>')


def head(*, title: str, desc: str, url: str, image: str, jsonld: dict, keywords: str = '') -> str:
    img = SITE + image if image.startswith('/') else image
    kw = f'\n<meta name="keywords" content="{e(keywords)}"/>' if keywords else ''
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}"/>{kw}
<meta name="robots" content="index, follow, max-image-preview:large"/>
<link rel="canonical" href="{SITE}{url}"/>
<link rel="sitemap" type="application/xml" href="/sitemap.xml"/>
<meta property="og:type" content="website"/>
<meta property="og:site_name" content="{BRAND} by adjiebrotot"/>
<meta property="og:title" content="{e(title)}"/>
<meta property="og:description" content="{e(desc)}"/>
<meta property="og:url" content="{SITE}{url}"/>
<meta property="og:image" content="{img}"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:title" content="{e(title)}"/>
<meta name="twitter:description" content="{e(desc)}"/>
<meta name="twitter:image" content="{img}"/>
<meta name="theme-color" content="#0F1728"/>
<link rel="icon" type="image/svg+xml" href="/assets/img/mark.svg"/>
<link rel="apple-touch-icon" href="/assets/img/anthem-madness-square.png"/>
<link rel="preload" href="/assets/fonts/dm-sans.woff2" as="font" type="font/woff2" crossorigin/>
<link rel="stylesheet" href="/assets/css/fonts.css"/>
<link rel="stylesheet" href="/assets/css/dark.css"/>
<link rel="stylesheet" href="/assets/css/light.css"/>
<link rel="stylesheet" href="/assets/css/dropdown.css"/>
<link rel="stylesheet" href="{v('/assets/css/site.css')}"/>
<script async src="https://www.googletagmanager.com/gtag/js?id={GA}"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){{dataLayer.push(arguments);}}
  gtag('consent', 'default', {{analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', region: ['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH']}});
  gtag('consent', 'default', {{analytics_storage: 'granted', ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted'}});
  try {{ var abtConsent = localStorage.getItem('abt-consent'); if (abtConsent) gtag('consent', 'update', {{analytics_storage: abtConsent}}); }} catch (e) {{}}
  gtag('js', new Date());
  gtag('config', '{GA}');
</script>
<script async src="https://www.googletagmanager.com/gtm.js?id={GTM}"></script>
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={PUB}" crossorigin="anonymous"></script>
<script src="/consent.js" defer></script>
<script type="application/ld+json">{json.dumps(jsonld, ensure_ascii=False, separators=(',', ':'))}</script>
</head>
'''


def header() -> str:
    return f'''<body class="light">
<script src="/assets/js/theme.js"></script>
<header class="family-bar">
  <div class="container family-inner">
    <a class="family-brand" href="/" aria-label="Anthem Madness by adjiebrotot, home">
      <img src="/assets/img/mark.svg" alt="" width="30" height="30"/>
      <span class="brand-words"><span>Anthem <b>Madness</b></span><small>by adjiebrotot</small></span>
    </a>
    <nav class="family-nav" aria-label="Site">
      <a href="{LIBRARY_URL}">Library</a>
      <a href="{GAME_URL}">Game</a>
      <a href="{VOICES_URL}">Vocal synthesiser</a>
      <a href="https://www.adjiebrotots.com/">About</a>
      <button class="family-theme" id="themeToggle" type="button" aria-label="Switch theme"></button>
    </nav>
  </div>
</header>
'''


def support(msg: str) -> str:
    """The support button, as on the blog's posts: Buy Me a Coffee, or Trakteer for a reader in Indonesia (bmc.js,
    the same file as the blog's and the tool site's), with a note about a treat of the page's country (support.py).
    Only on the anthem pages, not the home page or 404."""
    return (f'<script src="{v('/assets/js/bmc.js')}" defer></script>\n'
            '<script data-name="BMC-Widget" data-cfasync="false" src="https://cdnjs.buymeacoffee.com/1.0.0/widget.prod.min.js" '
            'data-id="adjiebrotot" data-description="Support me on Buy me a coffee!" '
            f'data-message="{e(msg)}" data-color="#FF813F" data-position="Right" data-x_margin="16" data-y_margin="16"></script>\n')


def footer(bmc: str = '') -> str:
    """bmc: the support button's note (support.message); empty on the home page and 404, which have no button."""
    return f'''<footer class="container page-footer"><section class="page-footer-info card footer-made">
  <img class="footer-flag" src="/assets/img/australian.png" alt="Australian flag" width="36" height="36" loading="lazy"/>
  <img class="footer-badge" src="/assets/img/indonesian.png" alt="Indonesian badge" width="48" height="16" loading="lazy"/>
  <span>Made in Australia by <a href="https://www.adjiebrotots.com/about/" rel="author">Adjie Brotosukmono</a>, an Indonesian engineer.</span>
</section></footer>
<script src="/assets/js/dropdown.js"></script>
<script src="{v('/assets/js/site.js')}"></script>
<script src="{v('/assets/js/score.js')}" data-pdf-js="{v('/assets/js/pdf.js')}"></script>
{support(bmc) if bmc else ''}</body>
</html>
'''


def crumbs(items: list[tuple[str, str]]) -> str:
    li = []
    for i, (name, url) in enumerate(items):
        if i == len(items) - 1:
            li.append(f'<li aria-current="page">{e(name)}</li>')
        else:
            li.append(f'<li><a href="{url}">{e(name)}</a></li>')
    return f'<nav class="crumbs" aria-label="Breadcrumb"><ol>{"".join(li)}</ol></nav>'


def crumbs_ld(items: list[tuple[str, str]]) -> dict:
    return {'@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': SITE + u} for i, (n, u) in enumerate(items)]}


def faq_block(qas: list[tuple[str, str]]) -> str:
    items = ''.join(f'<div class="faq-item"{f' id="{i}"' if i else ''}{f' lang="{l}"' if l else ''}><h3>{e(q)}</h3>'
                    f'{a if a.startswith("<p>") else f"<p>{a}</p>"}</div>' for q, a, i, l in map(_qa4, qas))
    return f'<section class="card faq-card" aria-labelledby="faqTitle"><h2 id="faqTitle">Questions</h2><div class="faq-list">{items}</div></section>'


def _qa4(qa):
    """(question, answer), with an element id and the language (where it is not English) if it has them."""
    return (*qa, '', '')[:4]


def faq_ld(qas) -> dict:
    import re

    def text(a):
        a = re.sub(r'</(p|blockquote)>|<br/?>', ' ', a)
        return html.unescape(re.sub(r'\s+', ' ', re.sub('<[^>]+>', '', a))).strip()
    return {'@type': 'FAQPage', 'mainEntity': [
        {'@type': 'Question', 'name': q, **({'inLanguage': l} if l else {}), 'acceptedAnswer': {'@type': 'Answer', 'text': text(a)}}
        for q, a, _, l in map(_qa4, qas)]}


# ------------------------------------------------------------------------------------------------ anthem pages
class Ctx:
    def __init__(self, b, man):
        self.b = b
        self.arr = b.arr
        self.m = b.arr.meta
        self.man = man
        self.country = self.m['country']
        self.ct = country_title(self.country)
        self.flag = flag(b.country)
        self.title = self.m['title']
        self.base = f'/{b.country}/'
        d = b.arr.desc
        self.key_meter = d.get('key_meter', '')
        self.length = d.get('length', '')
        unit = beat_unit(*b.arr.meters[0])                     # 6/8 and 9/8 are counted in dotted quarters
        self.bpm = round(b.arr.tempo[0][1] * DIV / unit) if b.arr.tempo else None
        self.beats = 'beats (dotted quarters)' if unit == COMPOUND else 'beats'
        self.native = self.m['native']
        self.ntitle = self.native[0] if self.native else self.title
        self.Kind = kind(b.arr.slug)                     # National Anthem / Anthem
        self.kind = 'the ' + self.Kind.lower()           # the national anthem / the anthem
        self.KindOf, self.kindof = kind_of(b.arr.slug)   # National Anthem of / Song from, the national anthem of / a song from
        self.song = is_song(b.arr.slug)
        # a song known by its Chinese title (songs.py `zh`): the characters and the pinyin stand beside the English title
        self.zh = self.m.get('zh')
        self.hanzi, self.pinyin = self.native if self.zh else ('', '')
        self.named = f'{self.title} ({self.hanzi})' if self.zh else self.title                  # titles and headings
        self.named_full = f'{self.title} ({self.hanzi}, {self.pinyin})' if self.zh else self.title    # running text
        self.kw_of = 'song from' if self.song else 'national anthem of'   # search keywords
        self.home = 'Home' if self.song else 'Anthems'   # the first breadcrumb
        self.home_url = '/' if self.song else LIBRARY_URL
        self.crumb = self.title if self.song else self.ct   # the second breadcrumb: the piece's own page
        if self.crumb == self.home:                      # the song "Home"
            self.crumb = f'{self.title} ({self.ct})'
        # how a song came out: the label in the facts and the sentence in the FAQ (songs.py `release`)
        self.release = self.m.get('release') or ('First broadcast', f'It was first broadcast on {self.m["adopted"]}.')
        self.w = words(b.arr.slug)
        self.status, self.holder, self.year = rights(b.arr.slug)
        self.lic_name, self.lic_url = licence(b.arr.slug)
        self.owner = self.holder or f'its rights holders in {self.ct}'

    def person(self, name: str) -> str:
        """"Liu Chi (刘炽)" on the page of a song with a Chinese title, else the name as it is."""
        han = (self.zh or {}).get('people', {}).get(name)
        return f'{name} ({han})' if han else name

    def inst_word(self, slug):
        if not self.w:
            return ''
        if slug == 'full-score':
            return self.w['score']
        if slug == 'melody':
            return self.w['melody']
        return self.w['inst'].get(slug, '')


def agents_ld(name: str):
    """A credit line (rights.composer / lyricist) as schema.org agents: the people named, an Organization for a body
    ("the Kenya Anthem Commission"), None for an unnamed one ("an unknown composer")."""
    base = re.split(r',\s*(?:on|after|harmonised|his)\b|\s*\(', name or '')[0].strip()
    if not base or base.startswith(('an ', 'a ')):
        return None
    if base[0].islower() or re.search(r'\b(Commission|Government|Secretariat)\b', base):
        base = re.sub(r'^the ', '', base)
        return {'@type': 'Organization', 'name': base[0].upper() + base[1:]}
    people = [x.strip() for x in re.split(r',\s*|\s+and\s+', base) if x.strip() and x.strip() != 'others']
    ld = [{'@type': 'Person', 'name': x} for x in people]
    return ld[0] if len(ld) == 1 else ld


def composition_ld(c: Ctx) -> dict:
    m = c.m
    alt = chinese_names(c.arr.slug) or [x for x in c.native if x != c.title][:3]
    if m.get('english'):
        alt.insert(0, m['english'])
    d = {'@type': 'MusicComposition', '@id': f'{SITE}{c.base}#anthem', 'name': c.title, 'alternateName': alt,
         'description': f"{c.kindof[0].upper()}{c.kindof[1:]} {c.country}.", 'url': SITE + c.base,
         'inLanguage': m['language'],
         'musicArrangement': {'@type': 'MusicComposition', 'name': f'{c.title} (orchestral arrangement)',
                              'creator': {'@id': PERSON}, 'license': c.lic_url}}
    if comp := agents_ld(composer(c.arr.slug, m.get('music', ''))):
        d['composer'] = comp
    if lyr := agents_ld(lyricist(c.arr.slug, m.get('words', ''), m.get('language', ''))):
        d['lyricist'] = lyr
    for who in (d.get('composer'), d.get('lyricist')):     # one writer each in the songs with `zh`
        if c.zh and isinstance(who, dict) and who['name'] in c.zh['people']:
            who['alternateName'] = c.zh['people'][who['name']]
    return d


def doc_ld(name: str, url: str, fmt: str, size: int = 0, lic: str = '') -> dict:
    d = {'@type': 'DigitalDocument' if fmt == 'application/pdf' else 'MediaObject', 'name': name, 'url': SITE + url,
         'encodingFormat': fmt, 'isAccessibleForFree': True}
    if lic:
        d['license'] = lic
    if size:
        d['contentSize'] = kb(size)
    return d


def options(c: Ctx, current: str) -> str:
    opts = [('full-score', 'Full orchestra (all parts)', c.base), ('melody', 'Melody (lead sheet)', f'{c.base}melody/')]
    for g in c.b.insts:
        opts.append((g.inst.slug, g.inst.name if len(g.parts) == 1 else g.inst.plural, f'{c.base}{g.inst.slug}/'))
    return ''.join(f'<option value="{u}"{" selected" if k == current else ""}>{e(n)}</option>' for k, n, u in opts)


ICO_PLAY = ('<svg class="ico-play" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" '
            'd="M8 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>')
ICO_PAUSE = ('<svg class="ico-pause" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" '
             'd="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>')


def chiaki_info() -> dict:
    """The second singer's version and size (build/chiaki.py wrote them)."""
    m = json.loads((DOCS / 'assets/chiaki/manifest.json').read_text())
    return dict(v=m['version'], mb=round(m['bytes'] / 1e6))


def chiaki_files() -> dict:
    """CHiAKi, the second singer of Vocal: what score.js loads when the reader picks it."""
    return dict(v=chiaki_info()['v'], js=v('/assets/js/chiaki.js'), words=v('/assets/js/chiaki-words.js'),
                worker=v('/assets/js/chiaki-worker.js'), manifest=v('/assets/chiaki/manifest.json'))


def singers() -> str:
    """Who sings, and a ? to the page about the two (both shown while Vocal is on; a new tab, so the music plays on)."""
    return (f'    <select class="pl-singer" aria-label="Who sings" title="Who sings. CHiAKi is downloaded once and kept in your '
            f'browser" hidden><option value="" selected>Default (CHIMERA)</option><option value="chiaki">CHiAKi '
            f'({chiaki_info()["mb"]} MB)</option></select>\n'
            f'    <a class="pl-help" href="{VOICES_URL}" target="_blank" rel="noopener" aria-label="How the vocals are generated" '
            f'title="How the vocals are generated">?</a>\n')


def player(c: Ctx, what: str, part: bool = False) -> str:
    """The orchestra MIDI played by a SoundFont synth in the browser, synced to the score (score.js)."""
    b = c.b
    data = dict(b.player)
    if data.get('vocal'):     # the voice (Vocal): score.js loads these the first time it is turned on
        data.update(vocalJs=v('/assets/js/vocal.js'), vocalWorklet=v('/assets/js/voice-worklet.js'),
                    vocalWasm=v('/assets/js/vendor/chimera/chimera.wasm'), chiaki=chiaki_files())
    js = json.dumps(data, separators=(',', ':')).replace('</', '<\\/')
    mix = ('<select class="pl-mix" aria-label="What the orchestra plays"><option value="all" selected>Full orchestra</option>'
           '<option value="solo">This part alone</option><option value="minus">Without this part</option></select>') if part else ''
    speeds = ''.join(f'<option value="{v}"{" selected" if v == "1" else ""}>{v}×</option>'
                     for v in ('0.5', '0.75', '1', '1.25'))
    vocal = ('    <button type="button" class="pl-vocal" aria-pressed="false" title="A voice sings the melody and its words, '
             'shown under the notes">Vocal</button>\n    <input type="range" class="pl-vvol" min="0" max="100" value="50" '
             'step="1" aria-label="Voice volume" title="Voice volume" hidden/>\n' + singers()) if data.get('vocal') else ''
    return f'''<div class="player" id="player">
  <button type="button" class="pl-play" aria-label="Play">{ICO_PLAY}{ICO_PAUSE}</button>
  <div class="pl-main"><span class="pl-title">Full orchestra</span>
    <div class="pl-line"><span class="pl-time"><span class="pl-cur">0:00</span> / <span class="pl-dur">0:00</span></span>
    <input type="range" class="pl-seek" min="0" max="1000" value="0" step="1" aria-label="Position in the music"/></div></div>
  <div class="pl-tools">
    {mix}<select class="pl-speed" aria-label="Speed">{speeds}</select>
    <button type="button" class="pl-follow" aria-pressed="true" title="Scroll with the music">Follow</button>
    <button type="button" class="pl-repeat" aria-pressed="true" title="Play again from the start when the music ends">Repeat</button>
{vocal}    <button type="button" class="pl-zoom" data-zoom="-" aria-label="Smaller notes">−</button>
    <button type="button" class="pl-zoom" data-zoom="+" aria-label="Larger notes">+</button>
  </div>
</div>
<script type="application/json" id="amPlayer">{js}</script>'''


def lyrics_select(c: Ctx) -> str:
    """Lyrics: the language of the words, for a song sung in more than one (build/lyrics); score.js swaps the words
    under the notes and the voice."""
    langs = c.b.player.get('langs') or []
    if not langs:
        return ''
    opts = ''.join(f'<option value="{e(x["code"])}"{" selected" if i == 0 else ""}>{e(x["name"])}</option>'
                   for i, x in enumerate(langs))
    return (f'<label class="field"><span class="field-label">Lyrics</span>\n      <select class="sel-input" id="langSel" '
            f'aria-label="Choose the language of the words">{opts}</select></label>\n    ')


def score_viewer(c: Ctx, parts, current: str, what: str) -> str:
    tabs = ''
    if len(parts) > 1:
        tabs = '<div class="part-tabs" role="tablist" aria-label="Parts">' + ''.join(
            f'<button type="button" role="tab" class="part-tab{" active" if i == 0 else ""}" '
            f'aria-selected="{"true" if i == 0 else "false"}" data-part="{p.key}" data-src="{p.src}"'
            f'{"" if p.channel is None else f" data-channel=\"{p.channel}\""}>{e(p.label)}</button>'
            for i, p in enumerate(parts)) + '</div>'
    notes = ''.join(
        f'<p class="part-note" data-part="{p.key}"{"" if i == 0 else " hidden"}>Written for '
        f'{e(p.transpose_name.replace("in ", "instrument in "))} (transposed part); the orchestra sounds in concert pitch.</p>'
        for i, p in enumerate(parts) if p.transpose_name)
    p0 = parts[0]
    nat = native_phrase(c.arr.slug, current, c.ntitle)
    label = f'{c.title} {what} sheet music' + (f' ({nat})' if nat else '')
    return f'''<section class="card score-card" aria-label="Sheet music and player">
  <div class="score-head">
    <label class="field"><span class="field-label">Instrument</span>
      <select class="sel-input" id="instSel" aria-label="Choose an instrument">{options(c, current)}</select></label>
    {lyrics_select(c)}{tabs}
  </div>
  {player(c, what, part=p0.channel is not None)}
  {notes}
  <div class="score-view" id="scoreView" data-src="{p0.src}" data-full="{1 if p0.full else 0}"{"" if p0.channel is None else f' data-channel="{p0.channel}"'} role="img" aria-label="{e(label)}" aria-busy="true">
    <div class="score-status"><div class="spinner"></div><span>Loading the score…</span></div>
    <noscript><p class="score-status">The sheet music is drawn in your browser and needs JavaScript. The MIDI files work without it.</p></noscript>
  </div>
</section>
{ad(SLOT_BETWEEN, cls='ad-between')}'''


def pdf_button(p, cls: str = 'btn-primary', label: str = 'PDF') -> str:
    """The PDF is made in the reader's browser at A4 from the score file (pdf.js), watermark and footer added."""
    n = p.pages
    return (f'<button type="button" class="btn {cls}" data-pdf="{e(p.pdf)}" data-src="{p.src}" '
            f'data-full="{1 if p.full else 0}" data-print="{e(json.dumps(p.print, separators=(",", ":")))}" '
            f'data-footer="{e(p.footer)}">{label} '
            f'<small>{n} page{"s" if n != 1 else ""}</small></button>')


def download_card(c: Ctx, parts, extra: list) -> str:
    """extra: (name, url, 'MIDI') links and (name, ScoreFile, 'PDF') buttons for the whole arrangement."""
    rows = []
    for i, p in enumerate(parts):
        mid = f'<a class="btn btn-ghost" href="{p.mid}" download>MIDI</a>' if p.mid else ''
        tr = f' <small>{e(p.transpose_name)}</small>' if p.transpose_name else ''
        rows.append(f'<li class="dl-row{" active" if i == 0 and len(parts) > 1 else ""}" data-part="{p.key}">'
                    f'<span class="dl-name">{e(p.label)}{tr}</span><span class="dl-btns">{pdf_button(p)}{mid}</span></li>')
    more = []
    for n, u, t in extra:
        if not u:
            continue
        btn = pdf_button(u, 'btn-ghost') if t == 'PDF' else f'<a class="btn btn-ghost" href="{u}" download>{e(t)}</a>'
        more.append(f'<li class="dl-row"><span class="dl-name">{e(n)}</span><span class="dl-btns">{btn}</span></li>')
    sub = f'<h3 class="dl-sub">Whole arrangement</h3><ul class="dl-list">{"".join(more)}</ul>' if more else ''
    return f'''<section class="card dl-card" aria-labelledby="dlTitle">
  <h2 id="dlTitle">Download</h2>
  <ul class="dl-list">{''.join(rows)}</ul>
  {sub}
  <p class="dl-licence">{licence_note(c)}</p>
</section>'''


def whole_extra(c: Ctx, full_pdf: bool = True, melody: bool = True) -> list:
    b = c.b
    extra = [('Full orchestra', b.orchestra_mid, 'MIDI')]
    if b.chorus_mid:
        extra.append(('Chorus only', b.chorus_mid, 'MIDI'))
    if melody and b.melody_mid:
        extra.append(('Melody only', b.melody_mid, 'MIDI'))
    if full_pdf:
        extra.append(('Full score', b.full, 'PDF'))
    return extra


def facts_card(c: Ctx) -> str:
    m = c.m
    rows = [('Song' if c.song else 'Anthem', c.title)]
    if m.get('english'):
        rows.append(('In English', m['english']))
    if c.zh:
        also = '; '.join(also_names(c))
        rows += [('Chinese title', c.hanzi + (f' ({c.zh["trad"]})' if c.zh['trad'] != c.hanzi else '')), ('Pinyin', c.pinyin)]
        rows += [('Also known as', also)] if also else []
    rows += [('Country', c.ct), ('Music', c.person(m['music']))]
    if m.get('words') and 'instrumental' not in m['language'].lower():
        rows.append(('Words', c.person(m['words'])))
    rows += [(c.release[0] if c.song else 'Adopted', m['adopted']), ('Language', m['language'])]
    if c.key_meter:
        rows.append(('Key, meter', c.key_meter))
    if c.bpm:
        rows.append(('Tempo', f'starts at {c.bpm} ' + ('BPM' if c.beats == 'beats' else 'dotted quarters a minute')))
    if c.length:
        rows.append(('Length', c.length))
    rows.append(('Orchestra', f'{len(c.arr.parts)} parts'))
    dl = ''.join(f'<div><dt>{e(k)}</dt><dd>{e(v)}</dd></div>' for k, v in rows)
    return f'<section class="card facts-card" aria-labelledby="factsTitle"><h2 id="factsTitle">Facts</h2><dl class="facts">{dl}</dl></section>'


def inst_grid(c: Ctx, current: str) -> str:
    cards = []
    items = [('full-score', 'Full orchestra', c.base, f'{len(c.arr.parts)} parts, full score'),
             ('melody', 'Melody', f'{c.base}melody/', 'lead sheet with lyrics' if c.arr.lyrics else 'lead sheet')]
    for g in c.b.insts:
        n = len(g.parts)
        items.append((g.inst.slug, g.inst.name, f'{c.base}{g.inst.slug}/', f'{n} part{"s" if n > 1 else ""}'))
    for slug, name, url, sub in items:
        if slug == current:
            continue
        nat = c.inst_word(slug)
        natx = f'<span class="ig-nat" lang="{LANG_OF.get(c.arr.slug, "und")}">{e(nat)}</span>' if nat else ''
        cards.append(f'<a class="ig-card" href="{url}"><span class="ig-name">{e(name)}</span>{natx}<span class="ig-sub">{e(sub)}</span></a>')
    return f'<section class="card ig-section" aria-labelledby="igTitle"><h2 id="igTitle">Other parts of {e(c.title)}</h2><div class="ig-grid">{"".join(cards)}</div></section>'


def also_names(c: Ctx) -> list[str]:
    """Other names of a song with a Chinese title: 'A Big River (一条大河)'."""
    return [f'{en} ({han})' if en and han else en or han for en, han in c.zh['also']]


def zh_part(c: Ctx, current: str) -> str:
    """What this page's score is, in Chinese: 管弦乐总谱, 旋律谱, 小提琴谱."""
    return '管弦乐总谱' if current == 'full-score' else '旋律谱' if current == 'melody' else f'{c.inst_word(current)}谱'


def zh_card(c: Ctx, current: str) -> str:
    """The page in Chinese, for a reader (or a search) that knows the song only by its Chinese title; '' for the other pieces."""
    if not c.zh:
        return ''
    part = zh_part(c, current)
    words = '，音符下方附汉字歌词和拼音' if c.arr.lyrics else ''
    this = {'full-score': f'本页是这首歌的管弦乐总谱（五线谱，共{len(c.arr.parts)}个声部）', 'melody': f'本页是这首歌的旋律谱（五线谱{words}）'}.get(
        current, f'本页是这首歌管弦乐改编版的{part}（五线谱）')
    links = '、'.join(f'<a href="{c.base}{u}">{t}</a>' for k, u, t in (
        ('full-score', '', '管弦乐总谱'), ('melody', 'melody/', '旋律谱（附歌词和拼音）' if c.arr.lyrics else '旋律谱')) if k != current)
    return f'''
<section class="card prose" lang="zh-Hans" aria-labelledby="zhTitle"><h2 id="zhTitle">《{c.hanzi}》{part}（五线谱）与 MIDI</h2>
<p>{e(c.zh['about'])}</p>
<p>{this}，可在线查看，并随乐队播放逐音高亮。总谱、旋律谱和各乐器分谱的 PDF 以及 MIDI 均可免费下载。另见：{links}。编曲：adjiebrotot。</p></section>'''


def zh_faq(c: Ctx) -> list:
    """The song's names, in English, and the way to the files, in Chinese."""
    if not c.zh:
        return []
    also = also_names(c)
    names = (f'In Chinese it is {c.hanzi} ({c.pinyin}, typed without tone marks as "{toneless(c.pinyin)}")'
             + (f', or {c.zh["trad"]} in traditional characters' if c.zh['trad'] != c.hanzi else '') + '.'
             + (f' It is also known as {", ".join(also[:-1]) + " and " + also[-1] if len(also) > 1 else also[0]}.' if also else ''))
    free = (f'可以。《{c.hanzi}》的总谱、旋律谱和各乐器分谱（五线谱，不是简谱）PDF，以及乐队和旋律 MIDI，都可以在本站免费下载，无需注册。'
            f'编曲采用 {lic_link(c)} 许可，使用时请注明编曲者 adjiebrotot'
            + ('；词曲版权归原权利人所有，演出、录音或出版前请先取得其许可。' if c.status == CR else '。'))
    return [(f'What is the Chinese title of {c.title}?', e(names, quote=False), 'chinese-title'),
            (f'《{c.hanzi}》的五线谱和 MIDI 可以免费下载吗？', free, '', 'zh-Hans')]


def about_sections(c: Ctx, current: str) -> str:
    m = c.m
    return f'''<section class="card prose" aria-labelledby="aboutTitle"><h2 id="aboutTitle">About {e(c.title)}</h2>
<p>{e(m['about'])}</p></section>
<section class="card prose" aria-labelledby="arrTitle"><h2 id="arrTitle">About this orchestral arrangement</h2>
<p>{e(m['orch'])}</p>
<p>The melody is the {'original' if c.song else 'official'} tune, note for note; only the orchestration is new. {e(c.key_meter)}{', ' + e(c.length) if c.length else ''}, {len(c.arr.parts)} parts.</p></section>{zh_card(c, current)}'''


def more_anthems(c: Ctx, seed: str) -> str:
    """Up to twelve other anthems of the site, picked at random per page (seeded by its URL, so a rebuild keeps the
    pick while the site has the same anthems). site.js shows only whole rows of them (about eight) per width."""
    others = sorted((k for k in c.man if k != c.arr.slug and not is_song(k)))
    pick = [c.man[k] for k in random.Random(f'{seed}|{",".join(others)}').sample(others, min(12, len(others)))]
    if not pick:
        return ''
    cards = ''.join(f'<a class="an-card" href="/{v["country_slug"]}/"><span class="an-country">{flag(v["country_slug"])}{e(country_title(v["country"]))}</span>'
                    f'<span class="an-title">{e(v["title"])}</span></a>' for v in pick)
    return f'<section class="more-anthems" aria-labelledby="moreTitle"><h2 id="moreTitle">More national anthems</h2><div class="an-grid">{cards}</div></section>'


def layout(c: Ctx, *, h1: str, lead: str, crumbs_items, viewer: str, side_dl: str, current: str,
           faq: list) -> str:
    seed = crumbs_items[-1][1]          # the page's URL: each page shows its own random pick of other anthems
    return f'''<main class="container">
{crumbs(crumbs_items)}
<div class="page-title">
  <h1>{h1}</h1>
  <p class="lead">{lead}</p>
</div>
{ad(SLOT_TOP, fmt='horizontal', cls='ad-top')}
<div class="am-layout">
  <div class="am-main">{viewer}</div>
  <div class="am-dl">{side_dl}</div>
  <aside class="am-side">{facts_card(c)}<div class="side-ad">{ad(SLOT_SIDE, fmt='vertical', cls='ad-side')}</div></aside>
</div>
{inst_grid(c, current)}
{about_sections(c, current)}
{faq_block(faq)}
{more_anthems(c, seed)}
{ad(SLOT_MULTI2, fmt='autorelaxed', cls='ad-multi')}
</main>
'''


ARR_YEAR = 2026     # the year the arrangements were made (the copyright line of the sample credit)
CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/'


def lic_link(c: Ctx) -> str:
    return f'<a href="{c.lic_url}">{c.lic_name}</a>'


def licence_note(c: Ctx) -> str:
    """The line under the download buttons; the sample credit is in the FAQ (#credit)."""
    cr = '<a href="#credit">credit adjiebrotot</a>'
    if c.status == CR:
        return f'The melody belongs to {e(c.owner)}; this arrangement is {lic_link(c)}: {cr}.'
    return f'The melody is in the public domain; this arrangement is {lic_link(c)}: {cr} and share alike.'


def sample_credits(c: Ctx) -> str:
    """Two ready-made attributions: a one-line simple one and a standard one."""
    t = e(c.title)
    url = SITE + c.base
    shown = url.split('//', 1)[1].rstrip('/')
    by = e(composer(c.arr.slug, c.m.get('music', '')))
    lyr = lyricist(c.arr.slug, c.m.get('words', ''), c.m.get('language', ''))
    lyr = f' (Lyrics by {e(lyr)})' if lyr else ''
    if c.status == CR:
        orig_simple = f'Based on the original work by {by} (&copy; {e(c.owner)}).'
        orig_std = f'Original composition &ldquo;{t}&rdquo; by {by}{lyr}, &copy; {e(c.owner)}, used as they permit.'
    else:
        orig_simple = f'Based on the original work by {by} (<a href="{CC0}">CC0</a>).'
        orig_std = (f'Original composition &ldquo;{t}&rdquo; by {by}{lyr}, dedicated to the public domain under '
                    f'<a href="{CC0}">CC0 1.0</a>.')
    simple = (f'&ldquo;{t}&rdquo; (Arrangement) by <a href="{url}">adjiebrotot</a>. Licensed under {lic_link(c)}. '
              f'{orig_simple}')
    std = (f'&ldquo;{t}&rdquo; (Rearranged)<br/>Arrangement &copy; {ARR_YEAR} by adjiebrotot '
           f'(<a href="{url}">{e(shown)}</a>), licensed under {lic_link(c)}.<br/>{orig_std}')
    return (f'<p class="credit-label">Simple:</p><blockquote class="credit">{simple}</blockquote>'
            f'<p class="credit-label">Standard:</p><blockquote class="credit">{std}</blockquote>')


def licence_answer(c: Ctx) -> str:
    if c.status == CR and c.m.get('ask_first'):   # a published song (songs.py): no customary use to point to
        txt = (f'The melody and words of {e(c.title)} are still in copyright and belong to {e(c.owner)}: ask them before '
               f'you perform, record or publish the song. This arrangement adds one condition only, attribution '
               f'({lic_link(c)}): once you have their permission, you need nothing more from me than the credit. '
               f'Credit it like this:')
    elif c.status == CR:
        txt = (f'The melody of {e(c.title)} is still in copyright and belongs to {e(c.owner)}; using it follows their '
               f'rules. That usually means it is fine at meetings, educational events, cultural ceremonies and social '
               f'activities, but never in a context that defames it, and never commercially without their permission. '
               f'This arrangement adds one condition only, attribution ({lic_link(c)}): once you have a commercial '
               f'licence for the melody, you need nothing more from me than the credit. Credit it like this:')
    else:
        txt = (f'Yes, for anything, commercial use included. The melody of {e(c.title)} is in the public domain, and '
               f'this arrangement, its sheet music and MIDI files are licensed {lic_link(c)}: credit the arrangement '
               f'and share any adaptation of it under the same licence. Credit it like this:')
    return f'<p>{txt}</p>{sample_credits(c)}'


def inspiration(c: Ctx) -> str:
    orch = c.m.get('orch', '')
    first = orch.split('. ')[0].rstrip('.')
    return e(first) + '.' if first else ''


def vocal_answer(c: Ctx) -> str:
    words = c.arr.sung
    lang = c.m.get('language', '')
    sung = (f'the melody and its words ({e(lang)}), and the score shows the words under the notes'
            + (', in their own script and romanised below it'
               if any(x.get('under') for x in c.arr.lyrics.values()) else '')
            if words else 'the melody on a vowel, as ' + ('this arrangement' if c.song else 'the anthem') + ' has no words')
    # where the pronunciation comes from: the IPA transcription copied from Wikipedia (build/ipa, CC BY-SA), else
    # the spelling (and for English, the CMU Pronouncing Dictionary)
    ipa = ROOT / 'build' / 'ipa' / f'{c.arr.slug}.tsv'
    src = ''
    if words and ipa.exists():
        url = ipa.read_text().split('\n', 1)[0].split(' from ')[1].split(' ')[0]
        src = (f' It pronounces the words from the IPA transcription in <a href="{e(url)}" rel="noopener">Wikipedia\'s '
               f'article</a> (CC BY-SA 4.0).')
    elif words:
        src = ' It reads the words from their spelling.'
    return (f'A synthesized voice, made in your browser as it plays: <a href="https://github.com/jamesondh/chimera-vocal-synth" '
            f'rel="noopener">CHIMERA</a> by Jameson Hodge (MIT licence), a physical model of the human voice (lungs, '
            f'vocal folds, mouth and nose). Turn on Vocal in the player and it sings {sung}, in time with the orchestra '
            f'at any speed; the slider beside the button sets its volume.{src} It is a guide to the tune and the '
            f'syllables, not a native singer.{chiaki_answer()}')


def chiaki_answer() -> str:
    """The second singer, with the credit, version and terms its licence asks for."""
    i = chiaki_info()
    return (f'</p><p>The menu next to Vocal has a second singer, <a href="https://chiaki.ch/en/character/chiaki" rel="noopener">CHiAKi</a> '
            f'(DiffSinger), a neural singing voice by Chiaki.C. It also sings entirely in your browser. The first time, it '
            f'downloads {i["mb"]} MB and keeps them in your browser; until it is ready, the orchestra plays '
            f'without a voice. Vocal: CHiAKi (DiffSinger), voicebank version {i["v"]}, <a href="https://chiaki.ch/en/character/chiaki#chiaki-terms" '
            f'rel="noopener">terms of use</a>.')


def langs_answer(c: Ctx) -> str:
    """The translations under Lyrics (build/lyrics): who wrote each and where the text was found."""
    items = [f'{e(x["name"].split(" (")[0])} ({e(x["credit"])}; <a href="{e(x["source"])}" rel="noopener">source of the '
             f'text</a>)' for x in c.arr.langs]
    listed = items[0] if len(items) == 1 else ', '.join(items[:-1]) + ' and ' + items[-1]
    orig = next((x['original'] for x in c.arr.langs if x.get('original')), c.m.get('language', ''))
    orig = orig if '(' in orig else 'the original ' + orig
    py = (' The Chinese words show the characters, with toneless pinyin under them; the voice sings the pinyin.'
          if any(x['code'] == 'zh' for x in c.arr.langs) else '')
    ru = (' The Russian words show the Cyrillic letters, with Latin letters under them.'
          if any(x['code'] == 'ru' for x in c.arr.langs) else '')
    return (f'Yes. Pick a language under Lyrics, beside the instrument, and the words under the melody change to it, '
            f'and so do the words the voice sings when Vocal is on. Besides {e(orig)}, '
            f'the words are here in {listed}, fitted to the same notes.{py}{ru} The orchestra plays the same arrangement '
            f'whichever you pick.')


def common_faq(c: Ctx, what: str) -> list[tuple[str, str]]:
    m = c.m
    qa = [(f'Can I use this arrangement of {c.title}, and how do I credit it?', licence_answer(c), 'credit'),
          (f'Who wrote {c.title}?',
           f'The music is by {e(c.person(m["music"]))}' + (f' and the words by {e(c.person(m["words"]))}' if m.get('words') and 'instrumental' not in m['language'].lower() else '')
           + (f' and the words by {e(m["words"])} (this arrangement plays the tune without them)' if c.song and m.get('words') and not c.arr.lyrics else '')
           + (f'. {e(c.release[1])}' if c.song else f'. It was adopted {e(m["adopted"])}.'))]
    qa[1:1] = zh_faq(c)
    if inspiration(c):
        qa.append(('What inspired the orchestration?', inspiration(c)))
    if c.arr.sung:     # a song with no words has no Vocal button
        qa.append(('Who is singing when I turn on Vocal?', vocal_answer(c), 'vocal'))
    if c.arr.sung and c.arr.langs:
        qa.append((f'Can I see the words of {c.title} in another language?', langs_answer(c), 'lyrics'))
    qa.append(('What key and tempo is it in?',
               f'This arrangement is in {e(c.key_meter)}' + (f' and starts at about {c.bpm} {c.beats} per minute' if c.bpm else '')
               + (f'; it lasts {e(c.length)}.' if c.length else '.')))
    return qa


def page_ld(c: Ctx, url: str, title: str, desc: str, items, faq, extra: list) -> dict:
    return {'@context': 'https://schema.org', '@graph': [
        {'@type': 'WebPage', '@id': SITE + url, 'url': SITE + url, 'name': title, 'description': desc,
         'inLanguage': 'en', 'isPartOf': {'@id': SITE + '/#website'}, 'about': {'@id': f'{SITE}{c.base}#anthem'},
         'primaryImageOfPage': SITE + c.b.image, 'dateModified': TODAY.isoformat(), 'author': {'@id': PERSON}},
        composition_ld(c), *extra, crumbs_ld(items), faq_ld(faq)]}


def h1_name(c: Ctx) -> str:
    return f'{e(c.title)} <span lang="zh-Hans">({c.hanzi})</span>' if c.zh else e(c.title)


def zh_keywords(c: Ctx, what: str = '') -> list[str]:
    """Search words for a song with a Chinese title: all its names on the main page, else the pinyin with the page's subject."""
    if not c.zh:
        return []
    return [f'{toneless(c.pinyin)} {what} sheet music'] if what else [*chinese_names(c.arr.slug), f'{toneless(c.pinyin)} sheet music']


def inst_page(c: Ctx, g) -> str:
    inst = g.inst
    parts = g.parts
    nat = native_phrase(c.arr.slug, inst.slug, c.ntitle)
    many = len(parts) > 1
    name = inst.name
    url = f'{c.base}{inst.slug}/'
    title = f'{c.named} {name} Sheet Music (PDF) & MIDI | {c.KindOf} {c.ct}'
    desc = (f'Free {name.lower()} sheet music and MIDI of {c.named_full}, {c.kindof} {c.country}, from a full '
            f'orchestral arrangement: {", ".join(p.label for p in parts)}. Read it along with the orchestra, then '
            f'download the PDF or MIDI.' + (f' {nat[:1].upper() + nat[1:]}.' if nat else ''))
    h1 = f'{h1_name(c)}: {e(name)} Sheet Music'
    lead_bits = [f'{c.KindOf} {c.flag}{e(c.ct)}']
    if c.zh:
        lead_bits.append(f'<span lang="zh-Latn">{e(c.pinyin)}</span>')
    elif c.native and c.native[0] != c.title:
        lead_bits.append(f'<span lang="und">{e(c.native[0])}</span>')
    if nat:
        lead_bits.append(e(nat))
    lead = ' · '.join(lead_bits)
    items = [(c.home, c.home_url), (c.crumb, c.base), (name, url)]
    faq = [(f'Which {name.lower()} parts are in this arrangement?',
            f'{len(parts)} part{"s" if many else ""}: ' + ', '.join(e(p.label) for p in parts)
            + (f'. Parts are written for the {e(inst.name.lower())} {e(inst.transpose_name)}, so they read a transposition above the sounding pitch; the full score is in concert pitch.' if inst.transpose_name else '.'))]
    faq += common_faq(c, f'{name.lower()} sheet music')
    lead_sentence = (f'<p class="geo">The {e(name.lower())} part{"s" if many else ""} of a {len(c.arr.parts)}-part '
                     f'orchestral arrangement of {e(c.named_full)}, {c.kindof} {e(c.country)}.</p>')
    ld = page_ld(c, url, title, desc, items, faq,
                 [doc_ld(f'{c.title} {p.label} (MIDI)', p.mid, 'audio/midi', lic=c.lic_url) for p in parts if p.mid])
    viewer = score_viewer(c, parts, inst.slug, name.lower() + (' parts' if many else ' part'))
    body = layout(c, h1=h1, lead=lead + lead_sentence, crumbs_items=items, viewer=viewer,
                  side_dl=download_card(c, parts, whole_extra(c)), current=inst.slug, faq=faq)
    kw = ', '.join(x for x in [f'{c.title} {name.lower()} sheet music', f'{c.title} {name.lower()} pdf',
                              f'{c.title} {name.lower()} midi', f'{c.kw_of} {c.ct} {name.lower()}', *zh_keywords(c, name.lower()), nat] if x)
    return head(title=title, desc=desc, url=url, image=c.b.image, jsonld=ld, keywords=kw) + header() + body + footer(treat(c.b.country))


def country_page(c: Ctx) -> str:
    """/<country>/: the full orchestra score with the player."""
    fs = c.b.full
    nat = native_phrase(c.arr.slug, None, c.ntitle)
    url = c.base
    title = f'{c.named} Sheet Music & MIDI: {c.KindOf} {c.ct} (Full Orchestra)'
    desc = (f'{c.named_full}, {c.kindof} {c.country}, for full orchestra: read the score as the orchestra plays it, '
            f'then download the sheet music of every instrument ({len(c.arr.parts)} parts), the melody'
            + (' with lyrics' if c.arr.lyrics else '') + ' and the MIDI, free.'
            + (f' {nat[:1].upper() + nat[1:]}.' if nat else ''))
    h1 = f'{h1_name(c)}: {c.KindOf} <span class="nowrap">{c.flag}{e(c.ct)}</span>'
    bits = []
    if c.m.get('english'):
        bits.append(e(c.m['english']))
    if c.zh:
        bits.insert(0, f'<span lang="zh-Latn">{e(c.pinyin)}</span>')
    elif c.native and c.native[0] != c.title:
        bits.append(f'<span lang="und">{e(c.native[0])}</span>')
    bits.append(f'Full orchestra score, {len(c.arr.parts)} parts')
    lead = ' · '.join(bits)
    lead_sentence = (f'<p class="geo">{e(c.named_full)} is {c.kindof} {e(c.country)}, with music by '
                     f'{e(c.person(c.m["music"]))}. Full score for {len(c.arr.parts)}-part orchestra, in concert pitch.</p>')
    items = [(c.home, c.home_url), (c.crumb, url)]
    faq = common_faq(c, 'sheet music')
    ld = page_ld(c, url, title, desc, items, faq,
                 [doc_ld(f'{c.title} full orchestra (MIDI)', c.b.orchestra_mid, 'audio/midi', lic=c.lic_url)])
    viewer = score_viewer(c, [fs], 'full-score', 'full score')
    body = layout(c, h1=h1, lead=lead + lead_sentence, crumbs_items=items, viewer=viewer,
                  side_dl=download_card(c, [fs], whole_extra(c, full_pdf=False)), current='full-score', faq=faq)
    kw = ', '.join([f'{c.kw_of} {c.ct}', f'{c.title} sheet music', f'{c.title} midi', f'{c.title} orchestra',
                    f'{c.title} full score', *(zh_keywords(c) or c.native[:3])] + ([nat] if nat else []))
    return head(title=title, desc=desc, url=url, image=c.b.image, jsonld=ld, keywords=kw) + header() + body + footer(treat(c.b.country))


def melody_page(c: Ctx) -> str:
    """/<country>/melody/: the tune as a lead sheet (with the words where they are sung)."""
    mel = c.b.melody
    nat = native_phrase(c.arr.slug, 'melody', c.ntitle)
    url = f'{c.base}melody/'
    words = ' with lyrics' if c.arr.lyrics else ''
    title = f'{c.named} Melody Sheet Music{" & Lyrics" if c.arr.lyrics else ""} (PDF, MIDI) | {c.KindOf} {c.ct}'
    desc = (f'The melody of {c.named_full}, {c.kindof} {c.country}, as a lead sheet{words}: read it as the orchestra '
            f'plays, then download the PDF and the MIDI, free.' + (f' {nat[:1].upper() + nat[1:]}.' if nat else ''))
    h1 = f'{h1_name(c)}: Melody{" and Lyrics" if c.arr.lyrics else ""}'
    lead = f'{c.KindOf} {c.flag}{e(c.ct)} · lead sheet{words}' + (f' · <span lang="zh-Latn">{e(c.pinyin)}</span>' if c.zh else '') + (f' · {e(nat)}' if nat else '')
    lead_sentence = (f'<p class="geo">The melody of {e(c.named_full)}, {c.kindof} {e(c.country)}, on one staff'
                     + (' with the words under the notes' if c.arr.lyrics else '') + '.</p>')
    items = [(c.home, c.home_url), (c.crumb, c.base), ('Melody', url)]
    faq = common_faq(c, 'melody sheet music')
    ld = page_ld(c, url, title, desc, items, faq,
                 [doc_ld(f'{c.title} melody (MIDI)', mel.mid, 'audio/midi', lic=c.lic_url)] if mel.mid else [])
    viewer = score_viewer(c, [mel], 'melody', 'melody')
    body = layout(c, h1=h1, lead=lead + lead_sentence, crumbs_items=items, viewer=viewer,
                  side_dl=download_card(c, [mel], whole_extra(c, melody=False)), current='melody', faq=faq)
    kw = ', '.join(x for x in [f'{c.title} melody', f'{c.title} lyrics sheet music' if c.arr.lyrics else '',
                              f'{c.title} lead sheet', f'{c.kw_of} {c.ct} melody', *zh_keywords(c, 'melody'), nat,
                              f'{c.hanzi} 歌词 拼音' if c.zh and c.arr.lyrics else ''] if x)
    return head(title=title, desc=desc, url=url, image=c.b.image, jsonld=ld, keywords=kw) + header() + body + footer(treat(c.b.country))


def moved_page(to: str, title: str) -> str:
    """An old address that now lives elsewhere (the full score moved to the country page)."""
    u = SITE + to
    return f'''<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><title>{e(title)}</title>
<meta name="robots" content="noindex, follow"/><link rel="canonical" href="{u}"/><meta http-equiv="refresh" content="0; url={to}"/>
<script>location.replace({json.dumps(to)} + location.hash);</script></head>
<body><p>This page has moved to <a href="{to}">{e(u)}</a>.</p></body></html>
'''


def write_all(built, man):
    for b in built:
        c = Ctx(b, man)
        out = DOCS / b.country
        (out / 'index.html').write_text(country_page(c))
        (out / 'melody').mkdir(exist_ok=True)
        (out / 'melody' / 'index.html').write_text(melody_page(c))
        for g in b.insts:
            (out / g.inst.slug / 'index.html').write_text(inst_page(c, g))
        (out / 'full-score').mkdir(exist_ok=True)
        (out / 'full-score' / 'index.html').write_text(moved_page(c.base, f'{c.title} full score | {BRAND}'))
