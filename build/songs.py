"""Pieces on the site that are not anthems (arranged in anthem-orchestra like the anthems, but with no entry in its
work/youtube/anthems.py). Each takes the fields of an anthems.py entry, plus:

    page     the site folder (/<page>/): the country's own folder belongs to its anthem
    flag     the country slug whose flag the piece shows (FLAGS in pages.py)
    desc     its name in DESCRIPTIONS.md (the anthems are found there by country)
    region   'songs': the library's last section, "Other songs", under its country (group())
    ask_first  True for a published song in copyright: the licence answer sends readers to its rights holders, where
               an anthem's says what its owner usually allows

`adopted` holds the release ("16 April 2024"); the pages call a piece "a song from <country>". They introduce the
release as "First broadcast" / "It was first broadcast on ..."; a song that came out another way says so in `release`:
(the label in the facts, the sentence under "Who wrote ...?").

A song known by a Chinese title goes by its English title here (the user, 28 Dec 2026), and its pages carry the Chinese one for readers
who know only that: `native` is [simplified characters, pinyin], and `zh` holds what the Chinese search words and the Chinese card need:

    trad     the title in traditional characters
    also     other names it is searched by: (English or '', characters or '')
    people   its writers' names in characters
    about    who wrote it and when, in Chinese (the facts of `about`)
"""
from __future__ import annotations

import unicodedata

SONGS = {
    'friendly-father': dict(
        country='North Korea', page='friendly-father', flag='north-korea', desc='Friendly Father',
        title='Friendly Father', english=None,
        native=['친근한 어버이', "Ch'in'gŭnhan Ŏbŏi"],
        music='Jong Chun Il', words='An Pun Hui',
        adopted='16 April 2024, on Korean Central Television',
        language='Korean',
        about='"Friendly Father" (친근한 어버이) is a North Korean song in praise of the country\'s leader, Kim Jong Un, '
              'with music by Jong Chun Il and words by An Pun Hui. It was first broadcast with a music video on '
              'Korean Central Television in April 2024, and its bright, upbeat tune was soon shared widely online '
              'far beyond North Korea. This arrangement has all three verses, with a horn solo in D major as an interlude '
              'before the last.',
        orch='A warm and epic climb through four key changes (A, D, B-flat and B major), each a step up in weight: '
             'a flute and oboe opening over pizzicato strings, verses for violins, cellos and a horn solo, and a '
             'final chorus with the choir on the tune.',
        region='songs', ask_first=True),
    'home': dict(
        country='Singapore', page='home-singapore', flag='singapore', desc='Home',   # not /home/: `/` is the home page
        title='Home', english=None,
        native=['Home'],
        music='Dick Lee', words='Dick Lee',
        adopted='1998', release=('National Day Parade', 'It was a song of the National Day Parade of 1998.'),
        language='English',
        about='"Home" is a National Day song from Singapore, with music and words by Dick Lee, first sung by Kit Chan. It '
              'was written for the Sing Singapore festival and became a song of the National Day Parade of 1998; Kit '
              'Chan sang it at the parade again in 2010. This arrangement has the first verse and the refrain, then the '
              'refrain once more a tone higher.',
        orch='River to skyline: a line of rippling chord tones starts on a lone harp, spreads to the clarinets and ends '
             'as racing violins under the full orchestra and choir. A horn calls the refrain before anyone sings it, the '
             'cellos and violins take the verse, and the last refrain returns a tone higher with trumpets, horns and choir.',
        region='songs', ask_first=True),
    'the-road-ahead': dict(
        country='Singapore', page='the-road-ahead', flag='singapore', desc='The Road Ahead',
        title='The Road Ahead', english=None,
        native=['The Road Ahead'],
        music='Linying and Evan Low', words='Linying and Evan Low',
        adopted='2021', release=('National Day Parade', 'It was the theme song of the National Day Parade of 2021.'),
        language='English',
        about='"The Road Ahead" is a National Day song from Singapore, written by Linying and Evan Low and first sung by '
              'Linying, Sezairi Sezali, Shabir Sulthan and Shye. It was the theme song of the National Day Parade of 2021. '
              'This arrangement plays the whole song: two verses, a bridge and four choruses.',
        orch='Footsteps to a parade: plucked cellos and basses walk alone at first, with a far horn call on the first notes '
             'of the chorus. Clarinets, violins and cellos take turns at the tune, a running string figure becomes the road '
             'under it, the choir sings one chorus softly over harp chords, and the last chorus is a march for the full '
             'orchestra and choir.',
        region='songs', ask_first=True),
    'i-am-australian': dict(                       # /australia/ is the national anthem's folder
        country='Australia', page='i-am-australian', flag='australia', desc='I Am Australian',
        title='I Am Australian', english=None,
        native=['I Am Australian'],
        music='Bruce Woodley and Dobe Newton', words='Bruce Woodley and Dobe Newton',
        adopted='1987', release=('First released', 'It was first released in 1987, on Bruce Woodley\'s album '
                                                   'Roaring Days / I Am Australian.'),
        language='English',
        about='"I Am Australian" is an Australian song written in 1987 by Bruce Woodley of the Seekers and Dobe Newton of the '
              'Bushwackers. The version most people know is the 1997 single by Judith Durham, Russell Hitchcock and Mandawuy '
              'Yunupingu, and the song is often heard on Australia Day and at sporting events. This arrangement plays the '
              'whole song: five verses, and the refrain three times.',
        orch='One voice, then many: a bare open fifth is held under a far horn call, and the cellos have the first verse '
             'alone. Clarinets, an oboe, violins, a flute and horns take the tune in turn, each verse bringing in more of the '
             'orchestra. The choir enters in the second refrain, sings the third alone at first, and the full orchestra joins it.',
        region='songs', ask_first=True),
    'we-are-singapore': dict(
        country='Singapore', page='we-are-singapore', flag='singapore', desc='We Are Singapore',
        title='We Are Singapore', english=None,
        native=['We Are Singapore'],
        music='Hugh Harrison', words='Hugh Harrison',
        adopted='1987', release=('National Day', 'It was the National Day song of 1987.'),
        language='English',
        about='"We Are Singapore" is a National Day song from Singapore, with music and words by Hugh Harrison, who had already written '
              '"Stand Up for Singapore" and "Count On Me, Singapore". It was the song of the National Day Parade of 1987. This '
              'arrangement plays the whole song: the verse, two choruses with the bridge between them, and the refrain three times, '
              'the last a tone higher.',
        orch='The call and the growl: a far horn and a trumpet call the first line of the refrain over a drum heartbeat, and the '
             'cellos start the verse alone. Trumpets march through the bridge and the choir enters in the second chorus. The refrain '
             'then grows from an oboe over plucked strings to the full orchestra and choir, and low brass and timpani growl '
             'closer each time under the line about the lion.',
        region='songs', ask_first=True),
    'where-i-belong': dict(
        country='Singapore', page='where-i-belong', flag='singapore', desc='Where I Belong',
        title='Where I Belong', english=None,
        native=['Where I Belong'],
        music='Tanya Chua', words='Tanya Chua',
        adopted='2001', release=('National Day Parade', 'It was the theme song of the National Day Parade of 2001.'),
        language='English',
        about='"Where I Belong" is a National Day song from Singapore, written and first sung by Tanya Chua. It was the theme '
              'song of the National Day Parade of 2001. This arrangement plays the whole song: two verses, and the refrain twice.',
        orch='One voice, then everyone: a lone harp climbs the first three notes of the tune under a far horn call. An oboe, '
             'violins and horns take the verses in turn, and woodwinds answer with the song\'s own backing voice. The choir '
             'hums under the first refrain and opens the second one alone over harp chords, before the full orchestra joins it.',
        region='songs', ask_first=True),
    'pla-march': dict(                             # /china/ is the national anthem's folder
        country='China', page='pla-march', flag='china', desc='PLA March',
        title='PLA March', english='Military Anthem of the People\'s Liberation Army',
        native=['中国人民解放军军歌', 'Zhōngguó Rénmín Jiěfàngjūn jūngē'],
        zh=dict(trad='中國人民解放軍軍歌',
                also=[('March of the Eighth Route Army', '八路军进行曲'), ('March of the Chinese People\'s Liberation Army', '中国人民解放军进行曲'),
                      ('', '解放军军歌')],
                people={'Zheng Lücheng': '郑律成', 'Gong Mu': '公木'},
                about='《中国人民解放军军歌》由郑律成作曲、公木作词，1939年创作，原名《八路军进行曲》，1988年7月25日由中央军委正式定为中国人民解放军军歌。'),
        music='Zheng Lücheng', words='Gong Mu',
        adopted='25 July 1988', release=('Official army anthem', 'It was written in 1939 and became the official anthem of the People\'s Liberation '
                                                                 'Army on 25 July 1988.'),
        language='Chinese (Mandarin)',
        about='"PLA March" (中国人民解放军军歌, Zhōngguó Rénmín Jiěfàngjūn jūngē) is the official anthem of the People\'s Liberation Army, the armed forces of China, with music by '
              'Zheng Lücheng and words by Gong Mu. It was written in 1939 as the "March of the Eighth Route Army", its words were revised in 1951, and '
              'an order of the Central Military Commission made it the army\'s anthem on 25 July 1988. This arrangement sings the words twice, as '
              'the score\'s repeat asks.',
        orch='The column comes closer: a far field drum and plucked basses keep the step of the opening call while a distant horn plays the bugle. '
             'Horns and violas start the verse, violins and trumpets join, and the strings turn into wind under the lines that say "listen". The choir '
             'enters with the refrain, the men begin the second verse alone over the drum, and the full orchestra and choir end it.',
        region='songs', ask_first=True),
    'wo-he-wo-de-zuguo': dict(
        country='China', page='wo-he-wo-de-zuguo', flag='china', desc='Wo he wo de zuguo',
        title='My Motherland and I', english=None,
        native=['我和我的祖国', 'Wǒ hé wǒ de zǔguó'],
        zh=dict(trad='我和我的祖國',
                also=[('Me and My Motherland', ''), ('I and My Motherland', ''), ('My People, My Country', '')],
                people={'Qin Yongcheng': '秦咏诚', 'Zhang Li': '张藜'},
                about='《我和我的祖国》由秦咏诚作曲、张藜作词，1985年由李谷一首唱。'),
        music='Qin Yongcheng', words='Zhang Li',
        adopted='1985', release=('First sung', 'The singer Li Guyi was the first to sing it, in 1985.'),
        language='Chinese (Mandarin)',
        about='"My Motherland and I" (我和我的祖国, Wǒ hé wǒ de zǔguó), also known as "Me and My Motherland" and "My People, My Country", is a patriotic song '
              'from China, with music by Qin Yongcheng and words by Zhang Li, first sung by Li Guyi. It is a different song from "My Motherland" (我的祖国). This arrangement plays the whole song: two verses, and the refrain '
              'after each.',
        orch='The sea and the wave, after the picture the song itself draws: a lone harp rolls up and down the chords under a far horn call. Flutes '
             'and violins sing the first verse, cellos the second over waves of violas, and the choir takes the tune halfway through it. In the '
             'refrains two tunes sound at once, the voice\'s and a higher one in the violins, and the full orchestra ends the song slowly.',
        region='songs', ask_first=True),
    'without-the-communist-party': dict(
        country='China', page='without-the-communist-party', flag='china', desc='Without the Communist Party, There Would Be No New China',
        title='Without the Communist Party, There Would Be No New China', english=None,
        native=['没有共产党就没有新中国', 'Méiyǒu Gòngchǎndǎng jiù méiyǒu xīn Zhōngguó'],
        zh=dict(trad='沒有共產黨就沒有新中國',
                also=[('No Communist Party, No New China', ''), ('Without the Communist Party, There Would Be No China', '没有共产党就没有中国')],
                people={'Cao Huoxing': '曹火星'},
                about='《没有共产党就没有新中国》由曹火星作词作曲，1943年创作于今北京市房山区堂上村，原名《没有共产党就没有中国》。'),
        music='Cao Huoxing', words='Cao Huoxing',
        adopted='1943', release=('Written', 'It was written in 1943 in a village in the hills west of Beijing.'),
        language='Chinese (Mandarin)',
        about='"Without the Communist Party, There Would Be No New China" (没有共产党就没有新中国, Méiyǒu Gòngchǎndǎng jiù méiyǒu xīn Zhōngguó) is a political song from China, with music and words by '
              'Cao Huoxing. He wrote it in 1943, during the war with Japan, as an answer to the book "China\'s Destiny" by Chiang Kai-shek. The word '
              '"new" was added to its title later, and the song is part of the film "The East Is Red" of 1965. This arrangement sings the words twice, '
              'as the tune comes twice in the score.',
        orch='From one village to the whole country: the song was made for a dance with rattling sticks, and their rhythm runs from a tambourine and '
             'violas at the start to all the strings and brass at the end. Horns and the men of the choir sing it softly first; the second time it is '
             'a chorale, then a quiet verse over a harp, and one long climb to the full orchestra.',
        region='songs', ask_first=True),
    'learn-from-lei-feng': dict(
        country='China', page='learn-from-lei-feng', flag='china', desc='Learn from Lei Feng\'s Good Example',
        title='Learn from Lei Feng\'s Good Example', english=None,
        native=['学习雷锋好榜样', 'Xuéxí Léi Fēng hǎo bǎngyàng'],
        zh=dict(trad='學習雷鋒好榜樣', also=[],
                people={'Sheng Mao': '生茂', 'Hong Yuan': '洪源'},
                about='《学习雷锋好榜样》由生茂作曲、洪源作词，1963年为“向雷锋同志学习”活动而作。'),
        music='Sheng Mao', words='Hong Yuan',
        adopted='1963', release=('Written', 'It was written in 1963, for the campaign that asked people in China to learn from the soldier Lei Feng.'),
        language='Chinese (Mandarin)',
        about='"Learn from Lei Feng\'s Good Example" (学习雷锋好榜样, Xuéxí Léi Fēng hǎo bǎngyàng) is a political song from China, with music by Sheng Mao and words by Hong Yuan. It was '
              'written in 1963 for the campaign "Learn from Comrade Lei Feng", named after a young soldier held up as a model of helping others. '
              'This arrangement sings all four verses.',
        orch='One soldier, then everybody: a bugle signal on a single note opens the piece, and the choir calls the first line alone. The men and '
             'horns march through the first verse, bells, plucked strings and a cowbell turn the second into a small machine, cellos and harp warm the '
             'third, and the whole orchestra and choir sing the fourth.',
        region='songs', ask_first=True),
    'wo-de-zuguo': dict(                          # not wo-he-wo-de-zuguo, "My Motherland and I"
        country='China', page='wo-de-zuguo', flag='china', desc='Wo de zuguo',
        title='My Motherland', english=None,
        native=['我的祖国', 'Wǒ de zǔguó'],
        zh=dict(trad='我的祖國', also=[('A Big River', '一条大河')],
                people={'Liu Chi': '刘炽', 'Qiao Yu': '乔羽'},
                about='《我的祖国》是1956年电影《上甘岭》的插曲，由刘炽作曲、乔羽作词，郭兰英首唱，原名《一条大河》。'),
        music='Liu Chi', words='Qiao Yu',
        adopted='1956', release=('Film song', 'It was written in 1956 for the film "Shangganling" ("Battle on Shangganling Mountain").'),
        language='Chinese (Mandarin)',
        about='"My Motherland" (我的祖国, Wǒ de zǔguó) is a song from China, with music by Liu Chi and words by Qiao Yu, written in 1956 for the film '
              '"Shangganling" and first sung by Guo Lanying. Qiao Yu\'s own title for it was "A Big River" (一条大河). It is a different song from '
              '"My Motherland and I" (我和我的祖国). This arrangement plays the whole song: three verses, each with its refrain.',
        orch='The river widens: one violin sings the first verse over a rippling harp, and flutes and plucked basses join it. The boatmen\'s '
             'long, short, short starts in the low strings. The choir enters with the refrain, which grows each time it returns: trumpets and running '
             'violins, then piccolo, bells and full drums. The last verse opens as a quiet chorale and turns dark before the full orchestra ends the song.',
        region='songs', ask_first=True),
    'gechang-zuguo': dict(
        country='China', page='gechang-zuguo', flag='china', desc='Gechang Zuguo',
        title='Ode to the Motherland', english=None,
        native=['歌唱祖国', 'Gēchàng zǔguó'],
        zh=dict(trad='歌唱祖國', also=[],
                people={'Wang Shen': '王莘'},
                about='《歌唱祖国》由王莘作词作曲，创作于1950年9月，1951年9月15日发表于《人民日报》。'),
        music='Wang Shen', words='Wang Shen',
        adopted='1950', release=('Published', 'It was written in 1950 and published in the "People\'s Daily" on 15 September 1951.'),
        language='Chinese (Mandarin)',
        about='"Ode to the Motherland" (歌唱祖国, Gēchàng zǔguó) is a patriotic song from China with words and music by Wang Shen (also spelled Wang Xin). '
              'He began it in September 1950, after he saw the flags on Tiananmen Square. This arrangement plays the whole song: four refrains and '
              'three verses. The choir sings the refrains and the first verse, and the orchestra plays the other two verses alone.',
        orch='Mountains and rivers: far horns play the first line and trumpets answer. The men begin the first refrain and everybody joins, with a peak '
             'in the brass on each long note. A harp runs like a river under a verse for horn, woodwinds and violins. The third refrain starts as a '
             'hush, the last verse gallops in D minor over a climbing bass, and choir, bells and full orchestra end the song.',
        region='songs', ask_first=True),
}


def is_song(slug: str) -> bool:
    return slug in SONGS


def toneless(pinyin: str) -> str:
    """'Wǒ de zǔguó' -> 'Wo de zuguo', as most people type it."""
    return ''.join(ch for ch in unicodedata.normalize('NFD', pinyin) if not unicodedata.combining(ch))


def chinese_names(slug: str) -> list[str]:
    """Every name a song with a Chinese title is known or typed by, besides its English title: characters (simplified,
    traditional), pinyin with and without tone marks, `also`. [] for the other pieces."""
    s = SONGS.get(slug, {})
    if not s.get('zh'):
        return []
    hanzi, pinyin = s['native']
    return [hanzi, s['zh']['trad'], pinyin, toneless(pinyin)] + [x for pair in s['zh']['also'] for x in pair if x]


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
    'friendly-father': 'patriotic', 'home': 'patriotic', 'the-road-ahead': 'patriotic',
    'i-am-australian': 'patriotic', 'we-are-singapore': 'patriotic',
    'where-i-belong': 'patriotic', 'pla-march': 'official', 'wo-he-wo-de-zuguo': 'patriotic', 'wo-de-zuguo': 'patriotic', 'gechang-zuguo': 'patriotic',
    'without-the-communist-party': 'political', 'learn-from-lei-feng': 'political',
}


INTERNATIONAL = 'International'


def group(slug: str, country: str) -> str:
    """Where a piece that is not a national anthem stands in the library's "Other songs" (the user, 28 Dec 2026): under its country, or
    International for those of a union or a movement (ASEAN, the EU, the Olympic Hymn, the Internationale)."""
    return country if is_song(slug) else INTERNATIONAL


def song_type(slug: str) -> str:
    """'anthem' (a national anthem), or the kind of song for the others (TYPES)."""
    return SONG_TYPE.get(slug, 'anthem')
