"""Who owns each anthem's melody, and the licence of this site's arrangement of it.

A melody in the public domain: the arrangement is CC BY-SA 4.0.
A melody still in copyright (the composer died less than 70 years ago, or a state or body holds the rights): the
melody belongs to its owner and is used as they permit; the arrangement asks only for attribution (CC BY 4.0).

Rows: slug -> (status, holder, year the tune dates from). status 'pd' or 'copyright'. holder is None where the
owner is not documented; the page then says "its rights holders in <country>". Review a row before changing it:
the pages and the JSON-LD licence follow it.
"""

PD, CR = 'pd', 'copyright'

BY_SA = ('CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/')
BY = ('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/')

RIGHTS = {
    # Music by Pak Ngah (Suhaimi Mohd Zain), who died in 2018, words by Siso Kopratasa (ms.wikipedia): in copyright.
    'keranamu-malaysia': (CR, None, 2000),
    # Music by Affan Mazlan, the National Day and Malaysia Day song of 2025: in copyright.
    'malaysia-madani-rakyat-disantuni': (CR, None, 2025),
    # Ismail Marzuki (credited with music and words) died on 25 May 1958 (en.wikipedia.org/wiki/Ismail_Marzuki): 70 years after his death end with 2028. Authorship disputed (Lumban Tobing named by Remy Sylado, detik.com); no death date found for him.
    'halo-halo-bandung': (CR, None, 1946),
    # Music and words by Husein Mutahar, who died in Jakarta on 9 June 2004 (id.wikipedia, Husein Mutahar): in copyright to the end of 2074.
    'hari-merdeka': (CR, None, 1946),
    # Ibu Sud (Saridjah Niung) died in 1993: in copyright in Indonesia until the end of 2063
    'berkibarlah-benderaku': (CR, None, 1947),
    # Music and words by Cornel Simanjuntak, who died on 15 September 1946 (id.wikipedia.org/wiki/Cornel_Simanjuntak), more than 70 years ago. Tune of 1944 (as 'Maju Putra-Putri Indonesia'), present words 1945 by Antara and Detik; Kompas gives 1942.
    'maju-tak-gentar': (PD, None, 1945),
    # Music and words by Wage Rudolf Supratman, who died on 17 August 1938 (en.wikipedia.org/wiki/Wage_Rudolf_Supratman), more than 70 years ago. Written after the first Indonesian Women's Congress (December 1928); 1929 is the year given by tirto.id and detik.com.
    'ibu-kita-kartini': (PD, None, 1929),
    # Music and words credited to Prahar and Sudharnoto. Sudharnoto died on 11 January 2000 (antaranews.com, id.wikipedia): in copyright at least to the end of 2070. Prahar's dates were not found.
    'garuda-pancasila': (CR, None, 1956),
    # Music and words by Kusbini, who died on 28 February 1991 (tirto.id/bagimu-negeri-jiwa-raga-kusbini-dhV3): in copyright to the end of 2061 where the term is life plus 70 years. R. J. Semedi claimed the song in 1978 and later withdrew the claim (same article).
    'bagimu-negeri': (CR, None, 1942),
    # Music and words by Ibu Sud (Saridjah Niung), who died in 1993: in copyright in Indonesia until the end of 2063. Written in 1927 (detik.com).
    'tanah-airku': (CR, None, 1927),
    # R. Soerarjo (music and words) died on 4 May 1993 (Radar Kediri, radarkediri.jawapos.com/catatan-minggu/781284416/r-soerarjo): 70 years after his death end with 2063. Authorship disputed: the W. R. Soepratman foundation says Soepratman (died 1938) wrote it in 1926 (CNN Indonesia, September 2023).
    'dari-sabang-sampai-merauke': (CR, None, 1942),
    # Music and words by Liberty Manik, who died on 16 September 1993 (id.wikipedia, Liberty Manik): in copyright in Indonesia until the end of 2063. First broadcast in 1947 by RRI Yogyakarta (id.wikipedia).
    'satu-nusa-satu-bangsa': (CR, None, 1947),
    'angola-anthem': (CR, None, 1975),
    'cameroon-anthem': (CR, None, 1957),
    'cape-verde-anthem': (CR, None, 1996),
    'chile-anthem': (PD, None, 1828),
    'croatia-anthem': (PD, None, 1846),
    'curacao-anthem': (CR, None, 1978),
    'ecuador-anthem': (PD, None, 1870),
    'ghana-anthem': (CR, None, 1957),
    'haiti-anthem': (PD, None, 1904),
    'ivory-coast-anthem': (CR, None, 1960),
    'jordan-anthem': (CR, None, 1946),
    'lebanon-anthem': (PD, None, 1927),
    'mozambique-anthem': (CR, None, 2002),
    'nepal-anthem': (CR, None, 2007),
    'palestine-anthem': (CR, None, 1972),
    'panama-anthem': (PD, None, 1903),
    'paraguay-anthem': (PD, None, 1846),
    'scotland-anthem': (CR, None, 1967),
    'senegal-anthem': (CR, None, 1960),
    'sri-lanka-anthem': (CR, None, 1940),
    'tunisia-anthem': (CR, None, 1957),
    'uruguay-anthem': (PD, None, 1833),
    'wales-anthem': (PD, None, 1856),
    'friendly-father': (CR, None, 2024),   # its words too: the user has permission (24 Dec 2026), the holder is not documented
    'home': (CR, None, 1998),   # Dick Lee; the site has permission (the user, 23 Dec 2026), the holder is not documented
    'the-road-ahead': (CR, None, 2021),   # Linying and Evan Low; permission and holder as for 'home'
    # Bruce Woodley assigned it in February 2013 (Copyright Tribunal of Australia, 2015); the user has permission (24 Dec 2026)
    'i-am-australian': (CR, 'Pocketful of Tunes Pty Ltd', 1987),
    # Hugh Harrison; the user has permission (24 Dec 2026). Wikipedia names the Ministry of Information, Communications and the Arts and
    # the National Arts Council as the owners; no official page read says so
    'we-are-singapore': (CR, None, 1987),
    'where-i-belong': (CR, None, 2001),   # Tanya Chua; the user has permission (24 Dec 2026), the holder is not documented
    # Zheng Lücheng (d. 1976); the user has permission (24 Dec 2026), the holder is not documented. The score was issued with an order of China's
    # Central Military Commission (1988) and is an appendix of army regulations
    'pla-march': (CR, None, 1939),
    # Cao Huoxing; Sheng Mao and Hong Yuan: the user has permission (24 Dec 2026), the holders are not documented
    'without-the-communist-party': (CR, None, 1943),
    'learn-from-lei-feng': (CR, None, 1963),
    'wo-he-wo-de-zuguo': (CR, None, 1985),   # Qin Yongcheng and Zhang Li; the user has permission (24 Dec 2026), the holder is not documented
    'wo-de-zuguo': (CR, None, 1956),         # Liu Chi and Qiao Yu; the user has permission (24 Dec 2026), the holder is not documented
    'gechang-zuguo': (CR, None, 1950),       # Wang Shen; the user has permission (24 Dec 2026), the holder is not documented
    'algeria-anthem': (CR, None, 1956),
    'austria-anthem': (PD, None, 1791),
    'bangladesh-anthem': (PD, None, 1905),
    'dr-congo-anthem': (CR, None, 1960),
    'egypt-anthem': (PD, None, 1923),
    'ethiopia-anthem': (CR, None, 1992),
    'hungary-anthem': (PD, None, 1844),
    'kazakhstan-anthem': (CR, None, 1956),
    'kenya-anthem': (CR, 'the Government of Kenya', 1963),
    'kuwait-anthem': (CR, None, 1978),
    'morocco-anthem': (CR, None, 1952),
    'nigeria-anthem': (CR, 'the Government of Nigeria', 1960),
    'oman-anthem': (CR, None, 1932),
    'pakistan-anthem': (PD, None, 1949),
    'sudan-anthem': (CR, None, 1956),
    'tanzania-anthem': (PD, None, 1897),
    'uganda-anthem': (CR, None, 1962),
    'uzbekistan-anthem': (CR, None, 1947),
    'yemen-anthem': (CR, None, 1979),
    'argentina-anthem': (PD, None, 1813),
    'asean-anthem': (CR, 'the ASEAN Secretariat', 2008),
    'australia-anthem': (PD, None, 1878),
    'bahrain-anthem': (CR, None, 1971),
    'belgium-anthem': (PD, None, 1830),
    'brazil-anthem': (PD, None, 1831),
    'brunei-anthem': (CR, None, 1947),
    'cambodia-anthem': (PD, None, 1941),
    'canada-anthem': (PD, None, 1880),
    'china-anthem': (PD, None, 1935),
    'colombia-anthem': (PD, None, 1887),
    'denmark-anthem': (PD, None, 1835),
    'european-union-anthem': (PD, None, 1824),
    'finland-anthem': (PD, None, 1848),
    'france-anthem': (PD, None, 1792),
    'germany-anthem': (PD, None, 1797),
    'greece-anthem': (PD, None, 1828),
    'india-anthem': (PD, None, 1911),
    'indonesia-anthem': (PD, None, 1928),
    'iran-anthem': (CR, None, 1990),
    'iraq-anthem': (CR, None, 1934),
    'ireland-anthem': (PD, None, 1910),
    'israel-anthem': (PD, None, 1888),
    'italy-anthem': (PD, None, 1847),
    'japan-anthem': (PD, None, 1880),
    'laos-anthem': (CR, None, 1941),
    'malaysia-anthem': (PD, None, None),
    'mexico-anthem': (PD, None, 1854),
    'mongolia-anthem': (CR, None, 1950),
    'myanmar-anthem': (CR, None, 1930),
    'netherlands-anthem': (PD, None, 1568),
    'new-zealand-anthem': (PD, None, 1876),
    'north-korea-anthem': (CR, None, 1947),
    'norway-anthem': (PD, None, 1864),
    'peru-anthem': (PD, None, 1821),
    'philippines-anthem': (PD, None, 1898),
    'poland-anthem': (PD, None, 1797),
    'portugal-anthem': (PD, None, 1890),
    'qatar-anthem': (CR, None, 1996),
    'romania-anthem': (PD, None, 1848),
    'russia-anthem': (PD, None, 1939),
    'saudi-arabia-anthem': (CR, None, 1947),
    'singapore-anthem': (CR, "Zubir Said's family", 1958),
    'south-africa-anthem': (CR, 'the Government of South Africa', 1897),
    'south-korea-anthem': (CR, 'the Government of the Republic of Korea (given by Ahn Eak-tai\'s family in 2005)', 1935),
    'south-sudan-anthem': (CR, 'the Government of South Sudan', 2011),
    'spain-anthem': (PD, None, 1761),
    'sweden-anthem': (PD, None, 1844),
    'switzerland-anthem': (PD, None, 1841),
    'taiwan-anthem': (CR, None, 1928),
    'thailand-anthem': (CR, None, 1932),
    'turkiye-anthem': (CR, None, 1930),
    'uae-anthem': (CR, None, 1971),
    'ukraine-anthem': (PD, None, 1863),
    'united-kingdom-anthem': (PD, None, 1744),
    'united-states-anthem': (PD, None, 1773),
    'vatican-anthem': (PD, None, 1869),
    'venezuela-anthem': (PD, None, 1810),
    'vietnam-anthem': (CR, 'the State of Vietnam (given by Văn Cao\'s family in 2016)', 1944),
    # 2026-12-12 batch: PD where the composer died over 70 years ago, else CR (holder not documented)
    'syria-anthem': (CR, None, 1936),
    'niger-anthem': (CR, None, 2023),
    'mali-anthem': (CR, None, 1962),
    'burkina-faso-anthem': (CR, None, 1984),
    'madagascar-anthem': (CR, None, 1958),
    'malawi-anthem': (CR, None, 1964),
    'zambia-anthem': (PD, None, 1897),
    'zimbabwe-anthem': (CR, None, 1994),
    'somalia-anthem': (CR, None, 1959),
    'guatemala-anthem': (PD, None, 1897),
    'cuba-anthem': (PD, None, 1868),
    'bolivia-anthem': (PD, None, 1845),
    'dominican-republic-anthem': (PD, None, 1883),
    'czechia-anthem': (PD, None, 1834),
    'serbia-anthem': (PD, None, 1872),
    'belarus-anthem': (PD, None, 1955),
    'azerbaijan-anthem': (PD, None, 1919),
    'puerto-rico-anthem': (PD, None, 1867),
    'catalonia-anthem': (PD, None, 1892),
    'afghanistan-anthem': (CR, None, 2006),
    'olympic-anthem': (PD, None, 1896),
    'internationale-anthem': (PD, None, 1888),
}


def rights(slug: str) -> tuple[str, str | None, int | None]:
    return RIGHTS[slug]


def licence(slug: str) -> tuple[str, str]:
    """(name, url) of the arrangement's licence."""
    return BY_SA if RIGHTS[slug][0] == PD else BY


# ------------------------------------------------------------------------------------------------ credit lines
# The names in an attribution, where anthems.py's music / words text (years, notes, phrases) does not read as one.
COMPOSER = {
    'burkina-faso-anthem': 'an unknown composer (attributed to Thomas Sankara)',
    'zambia-anthem': 'Enoch Mankayi Sontonga',
    'catalonia-anthem': 'Francesc Alió, after a traditional melody',
    'paraguay-anthem': 'Francisco José Débali (attributed)',
    'mozambique-anthem': 'Salomão J. Manhiça (probably with Justino Sigaulane Chemane)',
    'tunisia-anthem': 'Mohammed Abdel Wahab (attributed)',
    'austria-anthem': 'Wolfgang Amadeus Mozart (attributed; also credited to Johann Holzer)',
    'bangladesh-anthem': 'Rabindranath Tagore, on a Baul tune by Gagan Harkara',
    'egypt-anthem': 'Sayed Darwish',
    'kenya-anthem': 'the Kenya Anthem Commission, on a traditional Pokomo lullaby',
    'tanzania-anthem': 'Enoch Mankayi Sontonga',
    'israel-anthem': 'Samuel Cohen, after the folk song "Carul cu boi"',
    'south-sudan-anthem': 'students and faculty of the University of Juba',
    'bahrain-anthem': 'an uncredited composer',
    'cambodia-anthem': 'F. Perruchot and J. Jekyll, after a Khmer folk melody',
    'european-union-anthem': 'Ludwig van Beethoven',
    'japan-anthem': 'Hayashi Hiromori, harmonised by Franz Eckert',
    'malaysia-anthem': 'an uncredited composer (the melody of the Perak state anthem)',
    'netherlands-anthem': 'an anonymous composer (a French melody of 1568)',
    'poland-anthem': 'an anonymous composer (a Polish folk mazurka)',
    'south-africa-anthem': 'Enoch Sontonga and Marthinus Lourens de Villiers',
    'spain-anthem': 'an unknown composer',
    'sweden-anthem': 'an anonymous composer (a folk melody from Västmanland)',
    'united-kingdom-anthem': 'an unknown composer',
    'united-states-anthem': 'John Stafford Smith',
    'venezuela-anthem': 'Juan José Landaeta (attributed)',
}
LYRICIST = {   # '' = no lyricist to name
    'niger-anthem': 'a national committee',
    'zambia-anthem': 'G. Ellis, E. S. Musonda, J. M. S. Lichilana, I. Lowe, J. Sajiwandani and R. J. Seal',
    'cameroon-anthem': 'a student group with René Djam Afame, Samuel Minkio Bamba and Moïse Nyatte Nko\'o',
    'friendly-father': 'An Pun Hui',
    'austria-anthem': 'Paula von Preradović',
    'kazakhstan-anthem': 'Jumeken Näjımedenov and Nursultan Nazarbayev',
    'kenya-anthem': 'the Kenya Anthem Commission',
    'tanzania-anthem': '',
    'south-sudan-anthem': '',
    'australia-anthem': 'Peter Dodds McCormick',
    'belgium-anthem': 'Jenneval and Charles Rogier',
    'european-union-anthem': '',
    'ireland-anthem': 'Peadar Kearney and Liam Ó Rinn',
    'mongolia-anthem': 'Tsendiin Damdinsüren',
    'netherlands-anthem': '',
    'philippines-anthem': 'José Palma',
    'south-africa-anthem': 'Enoch Sontonga, Samuel Mqhayi, C. J. Langenhoven and others',
    'vatican-anthem': 'Raffaello Lavagna and Antonio Allegra',
}


def _names(text: str) -> str:
    """'Calixa Lavallée (1880)' -> 'Calixa Lavallée'; parentheses that hold a year go, others stay."""
    import re
    t = re.sub(r'\s*\([^()]*\d[^()]*\)', '', text or '').strip()
    parts = [p.strip() for p in t.split(';') if p.strip()]
    return ' and '.join(parts) if len(parts) <= 2 else ', '.join(parts[:-1]) + ' and ' + parts[-1]


def composer(slug: str, music: str) -> str:
    return COMPOSER.get(slug) or _names(music)


def lyricist(slug: str, words: str, language: str) -> str:
    """The lyricist to credit, '' for an instrumental anthem or words with no author to name."""
    if slug in LYRICIST:
        return LYRICIST[slug]
    if not words or 'instrumental' in (language or '').lower():
        return ''
    n = _names(words)
    return '' if not n or n[0].islower() else n
