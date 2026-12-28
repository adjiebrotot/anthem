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
    'halo-halo-bandung': dict(
        country='Indonesia', page='halo-halo-bandung', flag='indonesia', desc='Halo-Halo Bandung',
        title='Halo-Halo Bandung', english='Hello, Hello Bandung', native=['Halo-Halo Bandung'],
        music='Ismail Marzuki', words='Ismail Marzuki',
        adopted='1946', release=('First made public', 'It was first made public on 1 May 1946, according to the newspaper Kompas.'),
        language='Indonesian',
        about='"Halo-Halo Bandung" is an Indonesian patriotic song about the burning of southern Bandung, which Indonesian fighters set on fire as they left the city on 24 March 1946. '
              'It is commonly credited to Ismail Marzuki (1914 to 1958), but the authorship is disputed: others have named a soldier, Lumban Tobing, or the fighters of Bandung together. '
              'Earlier versions of the words, one of them in Sundanese, were a song of longing for the city, and the last lines were changed after the fire.',
        orch='A sea of fire: a solo flute turns over harp and plucked strings, and flickering sixteenths spread from the clarinets to the whole orchestra. The word "Halo" becomes a call between a near '
             'and a far trumpet. The tune comes three times, lean at first, then as a fast march over galloping low strings, then a tone higher. After a sudden silence everybody hammers out the last line '
             'once more, and it is cut off.',
        region='songs', ask_first=True),
    'hari-merdeka': dict(
        country='Indonesia', page='hari-merdeka', flag='indonesia', desc='Hari Merdeka',
        title='Hari Merdeka', english='Independence Day',
        native=['Hari Merdeka'],
        music='Husein Mutahar', words='Husein Mutahar',
        adopted='1946', release=('Written', 'It was written in 1946, the year after Indonesia proclaimed its independence.'),
        language='Indonesian',
        about='"Hari Merdeka" ("Independence Day"), also known as "17 Agustus Tahun 45", is a national song of Indonesia with music and words by Husein Mutahar. '
              'Mutahar wrote it in 1946 as an adjutant of President Sukarno, who had asked for a song for the morning. '
              'Its first line gives the date of the Proclamation of Independence, 17 August 1945.',
        orch='A street parade that grows from one drum to a whole city: a side drum and a piccolo start alone, and a wind band without strings plays the '
             'first verse. The strings run in for the second, claps, bells and plucked strings carry a quiet middle part, and the last verse is a tone '
             'higher, with trumpets against trombones, a piccolo descant and the choir.',
        region='songs', ask_first=True),
    'berkibarlah-benderaku': dict(
        country='Indonesia', page='berkibarlah-benderaku', flag='indonesia', desc='Berkibarlah Benderaku',
        title='Berkibarlah Benderaku', english='Fly, My Flag',
        native=['Berkibarlah Benderaku'],
        music='Ibu Sud (Saridjah Niung)', words='Ibu Sud (Saridjah Niung)',
        adopted='1947', release=('Written', 'It was written in 1947, during the war for Indonesia\'s independence.'),
        language='Indonesian',
        about='"Berkibarlah Benderaku" is an Indonesian patriotic song about the red and white flag, with words and music by Ibu Sud, the pen name of Saridjah Niung. '
              'It was written in 1947 and is linked to Jusuf Ronodipuro of Radio Republik Indonesia, who refused when Dutch soldiers ordered the flag at the radio building '
              'to be taken down. In 1963 it was listed by the education ministry among seven compulsory national songs.',
        orch='The flag climbs the pole: the tune starts in the double basses and moves up through cellos, violas and violins, a key higher in each verse, while a turning figure pulls '
             'it up like a rope. After a silence a solo trumpet plays a flag call, answered by timpani. Then ripples in woodwinds, violins and harp move against the tune with no bass '
             'below them, and the low instruments return only for the last verse, with the choir, trumpets and piccolo at the top.',
        region='songs', ask_first=True),
    'maju-tak-gentar': dict(
        country='Indonesia', page='maju-tak-gentar', flag='indonesia', desc='Maju Tak Gentar',
        title='Maju Tak Gentar', english='Advance Without Fear',
        native=['Maju Tak Gentar'],
        music='Cornel Simanjuntak', words='Cornel Simanjuntak',
        adopted='1945', release=('Written', 'Its present words were written in 1945, at the start of Indonesia\'s war of independence, to a tune of 1944.'),
        language='Indonesian',
        about='"Maju Tak Gentar" is a struggle song from Indonesia, with music and words by Cornel Simanjuntak (1921 to 1946). '
              'The tune began in 1944, during the Japanese occupation, as the propaganda song "Maju Putra-Putri Indonesia"; Simanjuntak gave it its present title and words during the revolution. '
              'He was shot in the thigh in fighting in Jakarta, and died of tuberculosis in Yogyakarta on 15 September 1946.',
        orch='Bamboo spears against guns: frame drums and slit drums open the piece, trombones and tuba growl the first two notes of the tune, and the men sing with cellos and double basses '
             'in bare octaves, without chords. After the first refrain everything stops for a heartbeat, a solo cello and a bassoon. Trombones and trumpets then pile up entries of the '
             'tune\'s first notes, and the last pass moves up to C major with the brass on the tune, violins in repeated notes and one last blow.',
        region='songs', ask_first=False),
    'ibu-kita-kartini': dict(
        country='Indonesia', page='ibu-kita-kartini', flag='indonesia', desc='Ibu Kita Kartini',
        title='Ibu Kita Kartini', english='Our Mother Kartini',
        native=['Ibu Kita Kartini'],
        music='Wage Rudolf Supratman', words='Wage Rudolf Supratman',
        adopted='1929', release=('Written', 'It was written in 1929, after the first Indonesian Women\'s Congress of December 1928.'),
        language='Indonesian',
        about='"Ibu Kita Kartini" (Our Mother Kartini) is an Indonesian national song by Wage Rudolf Supratman, who also wrote the national anthem, "Indonesia Raya". '
              'It honours Raden Ajeng Kartini (1879 to 1904), who argued for the education of Javanese women, and its first title was "Raden Adjeng Kartini". '
              'Supratman wrote it after the first Indonesian Women\'s Congress in Yogyakarta in December 1928, and the second congress, in December 1929, recognised it.',
        orch='A solo viola opens over a slow gong cycle, as if someone were writing letters at night, and the first verse is an oboe answered by viola and violin. '
             'The women of the choir sing the second verse while harp, soft mallets and plucked strings interlock like a gamelan and then double their speed. '
             'The third verse rises from C major to E major with full strings, the men join the women, and the trumpets and the only cymbal crash wait for the last refrain. '
             'Then the solo viola and the gong return.',
        region='songs', ask_first=False),
    'garuda-pancasila': dict(
        country='Indonesia', page='garuda-pancasila', flag='indonesia', desc='Garuda Pancasila',
        title='Garuda Pancasila', english='Garuda of the Five Principles',
        native=['Garuda Pancasila'],
        music='Prahar and Sudharnoto', words='Prahar and Sudharnoto',
        adopted='1956', release=('Written', 'It was written in 1956, when Sudharnoto headed the music section of Radio Republik Indonesia in Jakarta.'),
        language='Indonesian',
        about='"Garuda Pancasila" is a national song of Indonesia, written in 1956 and first called "Mars Pancasila" (Pancasila March). '
              'Printed scores credit it to Prahar and Sudharnoto (1925 to 2000), though some writers name Sudharnoto alone. '
              'Its title is also the name of the national emblem: the Garuda, a mythical bird, with a shield for Pancasila, the five principles of the Indonesian state.',
        orch='Five separate chords open the piece, one for each principle, in low strings, woodwinds, choir, trumpets and then the whole orchestra. '
             'A wing-beat of triplets then swings up and down through cellos, violas and violins under the tune, which comes three times. '
             'The second time has a trumpet counter-melody and harp runs; after three still bars for the choir, the last verse is a tone higher over a diving line of trombones and tuba. '
             'The five chords return as the ending.',
        region='songs', ask_first=True),
    'bagimu-negeri': dict(
        country='Indonesia', page='bagimu-negeri', flag='indonesia', desc='Bagimu Negeri',
        title='Bagimu Negeri', english='For You, My Country',
        native=['Bagimu Negeri'],
        music='Kusbini', words='Kusbini',
        adopted='1942', release=('Written', 'It was written in 1942, during the Japanese occupation.'),
        language='Indonesian',
        about='"Bagimu Negeri" (For You, My Country) is an Indonesian national song of four lines by Kusbini (1910 to 1991), written in 1942 during the Japanese occupation. '
              'According to Tirto, Kusbini discussed its text with Sukarno, and the composer Saridjah Niung (Ibu Sud) first sang it in a broadcast of the Japanese military radio. '
              'It became a national song in 1960; a rival claim to it, made by R. J. Semedi in 1978, was later withdrawn.',
        orch='The basses of the choir hold one B flat, the tenors join them, and the choir sings the first pass alone in four parts. '
             'In the second pass a solo cello has the tune over trombones, tuba, bassoons and clarinets, the strings enter one section at a time and the men of the choir join in. '
             'The third pass is a slow procession with a kettledrum on every bar and a violin line above the choir. '
             'Trumpets and trombones then play the last line four times as slowly, the choir sings it once more, and the piece ends on the B flat it began with.',
        region='songs', ask_first=True),
    'tanah-airku': dict(
        country='Indonesia', page='tanah-airku', flag='indonesia', desc='Tanah Airku',
        title='Tanah Airku', english='My Homeland',
        native=['Tanah Airku'],
        music='Ibu Sud (Saridjah Niung)', words='Ibu Sud (Saridjah Niung)',
        adopted='1927', release=('Written', 'It was written in 1927.'),
        language='Indonesian',
        about='"Tanah Airku" (My Homeland) is an Indonesian national song by Ibu Sud, the name used by Saridjah Niung (1908 to 1993), who also wrote "Berkibarlah Benderaku" and many songs for children. '
              'She wrote it in 1927. The singer promises not to forget the homeland, however far the journey and however beautiful other countries are.',
        orch='A ship going home, told by a piano and an orchestra. The piano opens alone, with waves in the left hand, and sings the first verse with a solo cello answering. The second verse is a gentle '
             'keroncong, with plucked strings between the beats and the violins on the tune. A stormy bridge and a short cadenza lead from G to B flat major, where strings in octaves, choir and full piano '
             'chords bring the first verse back. The piano ends the piece alone with the first phrase, under high violins.',
        region='songs', ask_first=True),
    'dari-sabang-sampai-merauke': dict(
        country='Indonesia', page='dari-sabang-sampai-merauke', flag='indonesia', desc='Dari Sabang Sampai Merauke',
        title='Dari Sabang Sampai Merauke', english='From Sabang to Merauke', native=['Dari Sabang Sampai Merauke'],
        music='R. Soerarjo', words='R. Soerarjo',
        adopted='1942', release=('Written', 'It was written on 20 May 1942, according to the newspaper Radar Kediri.'),
        language='Indonesian',
        about='"Dari Sabang Sampai Merauke" is an Indonesian patriotic song that names the country from Sabang in the far west to Merauke in the far east. '
              'Raden Soerarjo (1915 to 1993), a teacher at a Taman Siswa school in Nganjuk, wrote it in 1942 as "Dari Barat Sampai ke Timur" (From West to East), and President Sukarno asked for the '
              'present title in a speech in Makassar in 1963. The authorship is disputed: the W. R. Soepratman foundation says that Soepratman wrote the song in 1926.',
        orch='A flight over the islands from west to east. Each half of the tune is a place with its own rhythm, written in the manner of its music: frame drums and oboes for Aceh, bells and a tuned '
             'riff for Minangkabau and Batak country, an interlock with a gong for Java, offbeat syllables of the men and sudden stops for Bali, flutes in thirds for Sulawesi and Maluku, log drums under low '
             'voices for Papua. A rising signal of three notes crosses the orchestra between them. At the end the whole tune comes over all the rhythms in layers.',
        region='songs', ask_first=True),
    'satu-nusa-satu-bangsa': dict(
        country='Indonesia', page='satu-nusa-satu-bangsa', flag='indonesia', desc='Satu Nusa Satu Bangsa',
        title='Satu Nusa Satu Bangsa', english='One Homeland, One Nation',
        native=['Satu Nusa Satu Bangsa'],
        music='Liberty Manik', words='Liberty Manik',
        adopted='1947', release=('First broadcast', 'It was first broadcast in 1947 by the radio station RRI Yogyakarta.'),
        language='Indonesian',
        about='"Satu Nusa Satu Bangsa" (One Homeland, One Nation) is an Indonesian national song by Liberty Manik (1924 to 1993), a composer and music teacher from North Sumatra. '
              'He wrote it in Semarang, and RRI Yogyakarta first broadcast it in 1947. It takes its idea from the Youth Pledge of 28 October 1928, in which young people from across the islands '
              'named one homeland, one nation and one language.',
        orch='Many voices that become one. The strings open with a fugue on the first two bars of the tune, one section after another. The cellos and violas sing the first verse while an oboe and a bassoon '
             'converse around them, and the choir takes the second over a canon in the woodwinds. The last verse is broad, with a walking bass and the head of the tune at half speed in the brass, '
             'until the whole orchestra and choir join in one unison and the last cadence opens into full harmony.',
        region='songs', ask_first=True),
    'keranamu-malaysia': dict(
        country='Malaysia', page='keranamu-malaysia', flag='malaysia', desc='Keranamu Malaysia',
        title='Keranamu Malaysia', english='Because of You, Malaysia', native=['Keranamu Malaysia'],
        music='Pak Ngah (Suhaimi Mohd Zain)', words='Siso Kopratasa',
        adopted='2000', release=('Released', 'It was released in 2000 and was the official National Day song of Malaysia until 2006.'),
        language='Malay',
        about='"Keranamu Malaysia" is a Malaysian patriotic song with music by Pak Ngah and words by Siso Kopratasa. '
              'It came out in 2000 and was the official song of the National Day from 2000 to 2006. '
              'Pak Ngah was the name used by the composer Suhaimi Mohd Zain (1958 to 2018).',
        orch='The engine of a nation: a sixteenth-note figure starts almost unheard in the cellos and drives the whole piece, with five hammer strokes as its pillars and a great frame drum, '
             'the rebana ubi, calling across the stage. The verses are dark and lean, and the chorus opens with trumpets and full choir. Then the engine runs down and stops, voices sing half a chorus '
             'alone, and it starts again for a last chorus a tone higher and a hammered ending.',
        region='songs', ask_first=True),
    'malaysia-madani-rakyat-disantuni': dict(
        country='Malaysia', page='malaysia-madani-rakyat-disantuni', flag='malaysia', desc='Malaysia Madani Rakyat Disantuni',
        title='Malaysia Madani Rakyat Disantuni', english='Malaysia Madani, the People Cared For', native=['Malaysia Madani Rakyat Disantuni'],
        music='Affan Mazlan', words='Affan Mazlan',
        adopted='2025', release=('Released', 'It was made public on 27 July 2025 in Muar, Johor, at the launch of the National Month.'),
        language='Malay',
        about='"Malaysia Madani Rakyat Disantuni" is the theme song of Malaysia\'s National Day and Malaysia Day in 2025, sung by Siti Nurhaliza. '
              'The music is by the young composer Affan Mazlan, who took the Malay folk song "Kurik Kundi" as an inspiration, and one page that quotes the broadcaster RTM credits the words to Affan Mazlan too. '
              'Some reports name Mokhzani Ismail as the composer and Affan Mazlan as the arranger.',
        orch='An open house: one clarinet over plucked strings with the lilt of a joget opens the door, and more people come in with every section. Four guests bring a line and a colour each: hand drums and '
             'oboes, lion-dance drums and flutes, kompang and violins, gongs and a plucked pattern like a sape. Then all of them play at once around the refrain. A slow chorale with new chords follows, '
             'and the dance comes back a tone higher. Only the first part of a printed score was at hand, so the bridge and the four guests\' lines were transcribed from the recording.',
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
    'halo-halo-bandung': 'patriotic', 'hari-merdeka': 'patriotic', 'berkibarlah-benderaku': 'patriotic',
    'maju-tak-gentar': 'patriotic', 'ibu-kita-kartini': 'patriotic', 'garuda-pancasila': 'patriotic',
    'bagimu-negeri': 'patriotic', 'tanah-airku': 'patriotic', 'dari-sabang-sampai-merauke': 'patriotic',
    'satu-nusa-satu-bangsa': 'patriotic', 'keranamu-malaysia': 'patriotic', 'malaysia-madani-rakyat-disantuni': 'patriotic',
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
