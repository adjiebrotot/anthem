"""Pieces on the site that are not anthems (arranged in anthem-orchestra like the anthems, but with no entry in its
work/youtube/anthems.py). Each takes the fields of an anthems.py entry, plus:

    page     the site folder (/<page>/): the country's own folder belongs to its anthem
    flag     the country slug whose flag the piece shows (FLAGS in pages.py)
    desc     its name in DESCRIPTIONS.md (the anthems are found there by country)
    region   'songs': the home page's "Not anthems" section

`adopted` holds the release ("16 April 2024"); the pages call a piece "a song from <country>".
"""
from __future__ import annotations

SONGS = {
    'friendly-father': dict(
        country='North Korea', page='friendly-father', flag='north-korea', desc='Friendly Father',
        title='Friendly Father', english=None,
        native=['친근한 어버이', "Ch'in'gŭnhan Ŏbŏi"],
        music='Jong Chun Il', words='An Pun Hui',
        adopted='16 April 2024, on Korean Central Television',
        language='instrumental (the song is sung in Korean)',
        about='"Friendly Father" (친근한 어버이) is a North Korean song in praise of the country\'s leader, Kim Jong Un, '
              'with music by Jong Chun Il and words by An Pun Hui. It was first broadcast with a music video on '
              'Korean Central Television in April 2024, and its bright, upbeat tune was soon shared widely online '
              'far beyond North Korea. This arrangement plays the tune without the words.',
        orch='A warm and epic climb through four key changes (A, D, B-flat and B major), each a step up in weight: '
             'a flute and oboe opening over pizzicato strings, verses for violins, cellos and a horn solo, and a '
             'final chorus with the choir on the tune.',
        region='songs'),
}


def is_song(slug: str) -> bool:
    return slug in SONGS


# What each piece on the site is, for the home page's two groups and its Type filter (the user's call, 12 Dec 2026:
# "anthem" means a national anthem; the Olympic Hymn, the Internationale, ASEAN's and the EU's are not). A piece not
# listed here is a national anthem (Catalonia, Puerto Rico, Scotland and Wales count: each is its nation's anthem).
TYPES = {  # key: (one, the home page's heading for the group)
    'anthem': ('National anthem', 'National anthems'),
    'official': ('Official song', 'Official songs of organisations'),
    'political': ('Political song', 'Political songs'),
    'patriotic': ('Patriotic song', 'Patriotic songs'),
}
SONG_TYPE = {
    'asean-anthem': 'official', 'european-union-anthem': 'official', 'olympic-anthem': 'official',
    'internationale-anthem': 'political',
    'friendly-father': 'patriotic',
}


def song_type(slug: str) -> str:
    """'anthem' (a national anthem), or the kind of song for the others (TYPES)."""
    return SONG_TYPE.get(slug, 'anthem')
