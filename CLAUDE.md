# CLAUDE.md

**Anthem Madness by adjiebrotot**: anthem.adjiebrotots.com, a static GitHub Pages site (folder `docs/`) with free
sheet music and MIDI of national anthems in full orchestral arrangements. The score is drawn in the reader's browser
by Verovio and plays along with the orchestra MIDI in a SoundFont synth, the notes lighting up as they sound (like
MuseScore). The Vocal button adds a synthesized voice singing the melody and its words (the default, CHIMERA, or CHiAKi,
picked in the menu beside it; both run in the browser), and a Voice staff with the words in the score.
`/<country>/` is the full orchestra score, `/<country>/melody/` the lead sheet, `/<country>/<instrument>/` the parts.
Every page is generated from an **adjiebrotot/anthem-orchestra** checkout by `build/`; never edit `docs/` pages by
hand (rebuild instead). **At the end of every run, append new lessons to the log below.**

## What is where

| Path | What |
|---|---|
| `build/build.py` | the build: per arrangement, MusicXML per part, converted to compact MEI (`*.mei.xml`, the file the page draws), A4 page counts for the PDF buttons, the player's data (MIDI, its SoundFont files, tempo map, gain, each part's synth channel), per-part MIDI, one share image, the HTML pages; then `sitefiles.py`. `--no-render` keeps the share images |
| `build/synth.mjs` + `build/package.json` | Node: splits the orchestra app's `Pawchestra.sf3` (adjiebrotot/orchestra `assets/soundfont/`) into `docs/assets/sf/<bank>/<program>.sf3` for the presets the MIDI files use (+ `index.json`), measures each orchestra MIDI's loudness as the synth plays it (`loudness.json`), bundles spessasynth_lib 4.4.5 + core 4.4.7 into `docs/assets/js/vendor/` |
| `build/vocal.mjs` + `build/g2p.mjs` | the voice: per anthem `docs/<country>/<title>-vocal.json` (melody notes in beats, each with a CHIMERA syllable: onset, nucleus, coda in IPA; the voice, female or male an octave down, from the melody's range). g2p.mjs reads the lyrics: `LANGS` (slug -> language, per line where it changes), English and Russian through CHIMERA's dictionary / Cyrillic reader then shared over the score's syllables (`align()`), pinyin through CHIMERA with tone 1, the rest by spelling rules `L.<code>` ([regex, IPA], matched on the whole word, a match kept inside its syllable). build.py runs it once for all anthems (`build/.cache/vocal.json`); `--show <slug>|all` prints the readings |
| `build/wiki_ipa.py` + `build/ipa/` | the sung words in IPA copied from Wikipedia: per anthem `build/ipa/<slug>.tsv` (score line, tab, IPA as written; source article and CC BY-SA in the first line). It matches each lyric line to the article's lyrics-table columns (parallel `<poem>` blocks: text, romanisation, IPA) by letters, else to the IPA read as Latin letters. g2p.mjs reads these lines before its rules: `ipaSyllables()` (the transcription's dots and liaisons are the syllable breaks) and `readIpaLine()` (a dynamic programme gives each note one IPA syllable, two for an elision, or none: that note is read by its spelling; consonants between notes split where they match the notes' letters). Not for China/Taiwan (pinyin) or India (the article is Bengali). 57 anthems |
| `build/chimera.sh` + `build/chimera/` | builds CHIMERA (github.com/jamesondh/chimera-vocal-synth, MIT) at a pinned commit to `docs/assets/js/vendor/chimera/chimera.wasm` (rebuilt byte-identical with rustc 1.97; needs `rustup target add wasm32-unknown-unknown`); `build/chimera/cmudict.txt.gz` is its English dictionary (build only) |
| `build/chiaki.py` | packs the second singer: the official CHiAKi voicebank (Chiaki.zip, 1.8.3, from huggingface.co/chiakic/chiaki-diffsinger; hash checked) into `docs/assets/chiaki/`: 12 ONNX models cut and rounded to 8 bits, gzipped in 20 parts of at most 8 MB (112 MB), `manifest.json` (parts with hashes, phonemes, languages, settings), its terms and the vocoder's licence. Only to update the voicebank (about 1 min; needs onnx, pyyaml) |
| `build/data.py` | reads one arrangement from anthem-orchestra (`work/<slug>/song.json`, `analysis.json`, `guide.json`, `lyrics-map.json` (a syllable's `shown`: its own script, printed over the romanised text; `shown_end: false`: its word goes on; Russian words, sung from the Cyrillic, are romanised here), `output/orchestra/<slug>.mid`, `work/youtube/anthems.py`, `DESCRIPTIONS.md`); staff abbreviations |
| `build/engrave.py` | song.json notes to MusicXML: quantising (32nd and triplet grids), voices, ties, triplets, beams, rolls, let-ring, keys, dynamics, tempo and rehearsal marks |
| `build/instruments.py` | which instrument page a part goes on, its clef and transposition, the percussion key map |
| `build/support.py` | the note beside the support button (Buy Me a Coffee, or Trakteer for a reader in Indonesia) per page folder: a snack, dish or café drink of that country, in English; a new anthem needs a row (else `DEFAULT`) |
| `build/songs.py` | pieces that are not anthems (`SONGS`: an anthems.py-style entry + `page` folder, `desc` name in DESCRIPTIONS.md, region `songs`): "Song from <country>" copy, the country's flag (`FLAGS` by page slug), the library's last section "Other songs" (a heading per country, `group()`; ASEAN, the EU, the Olympic Hymn and the Internationale under International), never in "More national anthems"; key changes from form.txt when the source MIDI has none. A Chinese song has its English title and a `zh` row (traditional characters, other names, its writers in characters, two facts in Chinese): the title, headings, facts, FAQ, JSON-LD, search, llms.txt and share image then carry the characters and the pinyin, and the page a card in Chinese (`zh_card()` in pages.py) |
| `build/i18n.py` | search words in each anthem's language (`LANG_OF`, `WORDS`) |
| `build/pages.py` | HTML of the country (full score), melody and instrument pages, the player bar, the `/full-score/` redirect (SEO head, JSON-LD, ad slots) |
| `build/letters.py` | the letters of the PDFs. The words are real text in an embedded font (`docs/assets/fonts/pdf/`, made by `--fonts`: Tinos, the widths Verovio lays the words out with; licences in its `OFL.txt`) where it holds them: Latin, Greek, Cyrillic, Hebrew. Every other script needs shaping, which the PDF library gets wrong (Khmer and Sinhala make it throw), so HarfBuzz shapes those words here with a Noto font and the score gets their outlines beside its MEI: `<score>.letters.json`, {"word": [width, "svg path"]}. build.py calls `write()` per score; without arguments the command does all of `docs/`. A new script needs a row in `SCRIPTS`; `TEXT` = `DRAWN` in pdf.js (`check.py site` compares them) |
| `build/lyrics/<slug>.<code>.txt` | the words in another language, for the Lyrics picker (format in `data.read_translation`): `name:`, `credit:`, `source:` (required) and `original:` (the original entry's label when the anthem's language names several, or to say which version came first); then `N words` per lyrics-map line, "-" between syllables (one a note), "_" holds the syllable before over the next note, "‿" sings two syllables on one note (printed as a space); `N= 字字` gives the Chinese characters, shown with the sung pinyin under them. Each line must fill exactly the notes of its lyrics-map line |
| `build/voices.py` + `build/samples.json` + `build/voice-samples.mjs` | `/chiaki-chimera-vocal-generator/`: how the two singers make a voice, their pros and cons, and the same lines of four anthems sung by both. voices.py writes the page and its share image (its copy is in there); samples.json names the lines (`beats` of the arrangement) and holds what the last render measured (seconds, work per second of song, shown on the page); voice-samples.mjs renders the MP3s in `docs/chiaki-chimera-vocal-generator/audio/` with the site's own vocal.js and chiaki.js in Chromium, in real time, and the orchestra with spessasynth_core. The page's own style sheet and player are `docs/assets/css/voices.css` and `docs/assets/js/voices.js` |
| `build/voice-figures.mjs` + `build/voice_art.py` + `build/voice-figures.json` | the pictures of that page, all from the two engines (nothing drawn by hand but the head around the mouth): voice-figures.mjs reads CHIMERA's mouth outlines, moves and tubes from the wasm (`frame`, `planSong`, `engine_telemetry`) and CHiAKi's lengths, curves and spectra from its Worker, for one line of the Australian anthem; and CHIMERA's mouth 25 times a second through the four samples (raw in `build/.cache/voices/`). voice_art.py draws them as inline SVG for voices.py, and as a command packs the moving mouth into `docs/chiaki-chimera-vocal-generator/mouth/` (needs numpy) |
| `build/game.py` + `docs/assets/js/game.js`, `css/game.css` | `/national-anthem-guessing-game/`: an anthem plays, the reader picks its country from four flags, ten a game. game.py writes every national anthem of the manifest into the page (not the songs, nor `ORGS`) from the anthem pages' player data, so a new anthem joins with the next sitefiles.py, at the Hard level unless its page slug is in `EASY` (well-known) or `BIG` (Medium: 25 million people or a million km2 and up). Options: Chorus only (the `-orchestra-chorus.mid`), Show flag only (names hidden until the answer), Play with vocal (CHIMERA sings the words; `v`, and `cb`: the beats of the chorus in the full anthem), pause and rewind (all four off by default), score by speed (on; locked off while pause is allowed). It starts where the singing starts (`at`), and countries with one tune (`same`, compared by the melodies' intervals: South Africa, Tanzania, Zambia) are never in one question |
| `build/sitefiles.py` + `docs/assets/js/home.js`, `css/home.css` | home (the search, region chips, cards to the library, the game and the singers' page), `/library/` (`LIBRARY_URL`: every piece by region, the ItemList JSON-LD; `#asia` shows one region, `?q=` a search), `ALIASES` (other names the search finds a country by), 404, privacy redirect, sitemap (with share images), robots.txt, llms.txt, ads.txt, CNAME, .nojekyll |
| `build/share.py` + `build/render.cjs` | the share image (og:image, sitemap), 1200 x 630: flag, country, the anthem's name (two lines at most, shrunk to fit) and the first sung bars of the melody page with their words, light on the night palette, so it reads in a ~400 px chat preview. Drawn from `docs/` (melody MEI, flag) + `manifest.json`, so `$PY build/share.py [slug ...]` redraws them without anthem-orchestra; build.py calls the same `job()`/`finish()`, so a new anthem gets its card with no extra step. render.cjs is Playwright Chromium. The file name `<title>-orchestra-score.png` is kept (sitemap, og:image) |
| `build/check.py` | `notes`: every note of the shipped MEI vs the arrangement; `site`: links, JSON-LD, sitemap, score files, player files, the PDF's fonts and outlines, no PDF or WebP; `sync`: every score file vs the MIDI it lights up with (tempo map, melody, each part, barlines), from `docs/` alone |
| `build/check-sync.cjs` | the player on the real page, in Chromium with the processor slowed 4 times: how far the lit notes are behind the synth (it says where it is from the audio thread), and the frames a second; from the top, after a jump, after a move while paused, at another speed. Fails over 40 ms (clock), 150 ms (lit notes) or under 10 frames a second |
| `build/check-background.cjs` | the player with its tab really hidden (it drives Chromium itself, as Playwright keeps pages visible): the music, Repeat and the voice go on, the lock screen's name and buttons, the system's own pause, an audio context taken away and given back |
| `build/add.py` | one command to add or update anthems: preflight (anthem-orchestra files, RIGHTS, FLAGS + file, LANG_OF/WORDS), `check.py notes --only`, `build.py --only` (+ `synth.mjs` on a new MIDI), `check.py site`, `check.py sync --only`, `check-sync.cjs` |
| `build/manifest.json` | what is on the site (one row per anthem); partial builds merge into it |
| `docs/assets/` | design system copied from adjiebrotot/tool (fonts, dark/light tokens, theme.js, dropdown) + `site.css`, `site.js` (theme, menus, ads, the Saved dialog of a download), `img/flags/` (one SVG flag per country, from the flag-icons npm package, MIT; `FLAGS` in pages.py maps a country slug to its file), `score.js` (viewer, player, the PDF buttons), `pdf.js` (the worker that makes a PDF file, loaded on the first click), `vocal.js` (the voice's planner and the Voice staff merge, imported on the first Vocal), `voice-worklet.js` (one file, two places: CHIMERA's Workers, and the AudioWorklet that plays their samples), `chiaki.js` + `chiaki-worker.js` + `chiaki-words.js` (the second singer: when it sings and what is kept; the models in a Worker; its sounds for the IPA), `chiaki/` (its files), `bmc.js` (the support button, the same file as the blog's `assets/js/bmc.js` and the tool site's: change all three together), `js/vendor/` (spessasynth, `chimera/` wasm + LICENSE), `sf/` (SoundFont per preset), the logo |

## Commands

```bash
python3 -m venv ~/.anthem-venv && ~/.anthem-venv/bin/pip install verovio==6.4.1 mido Pillow uharfbuzz fonttools brotli   # once
PY=~/.anthem-venv/bin/python
$PY build/check.py notes                         # every note of every arrangement (about 10 min, must say 0 mismatches)
(cd build && npm install)                        # once: spessasynth + esbuild, pinned (Node 24)
node build/synth.mjs --soundfont ../adjiebrotot/orchestra/assets/soundfont/Pawchestra.sf3   # new MIDI or SoundFont (about 3 s per new MIDI)
bash build/chimera.sh                            # only to update the voice engine (Rust + wasm32 target, 30 s)
node build/vocal.mjs build/.cache/vocal.json --show <slug>   # after a build: how the voice reads an anthem's words
$PY build/chiaki.py Chiaki.zip                   # only to update the second singer's voicebank ($PY -m pip install onnx pyyaml)
$PY build/build.py --orchestra ../anthem-orchestra            # all anthems (about 8 min); --only <slug> ... for some
$PY build/sitefiles.py                           # home, sitemap ... again (build.py runs it)
$PY build/check.py site                          # must say "site ok"
$PY build/check.py sync                          # scores and MIDI in step (30 s; --only <page folder> ... for some)
node build/check-sync.cjs [page folder ...]      # the cursor keeps up with the music (20 s a page; none: the two biggest scores). After any change to score.js
node build/check-background.cjs [page folder ...] # the music plays on out of sight (50 s a page). After any change to play, pause or the audio in score.js
$PY build/build.py --no-render                   # no Chromium: keeps the share images
$PY build/share.py [slug ...]                    # redraw share images from docs/ (about 1 s each)
$PY build/voices.py                              # the page about the two singers (sitefiles.py writes it too; --no-render keeps its share image)
$PY build/game.py                                # the guessing game (sitefiles.py writes it too; --no-render keeps its share image)
node build/voice-samples.mjs [slug ...]          # its sound files again (about 1 min each, on a quiet machine; --orchestra: only the orchestra)
node build/voice-figures.mjs && $PY build/voice_art.py       # the data of its pictures and the moving mouth (about 1 min; again after a new sample, engine or voicebank), then voices.py
$PY build/letters.py [country folder ...]        # the PDFs' word outlines again from docs/ (build.py does it; --fonts: the fonts)
```

**How a page works** (`docs/assets/js/score.js`). Verovio's JS toolkit (jsDelivr, `verovio@6.4.1`, the version the
Python build uses: keep the two equal) loads the page's MEI and lays it out as one continuous line of music
(`breaks: 'none'`, no header) that scrolls sideways, the instrument names pinned at the left (zoom buttons, the words
get more room on a phone). Play loads spessasynth (an AudioWorklet SoundFont synth, the core the orchestra app
runs) with only the presets the page's orchestra MIDI uses, then plays that MIDI through the anthem's gain (to -16
LUFS, as the app does) and a limiter. `#amPlayer` holds the MIDI's tempo map ([beat, second, bpm]), which turns the
sequencer's time into beats, and Verovio's timemap gives every note's start and end in beats: notes sounding get the
class `playing`, a band behind the notes follows them (it covers the measure while the part rests), Follow scrolls the
score's line sideways with the music (never the page), a click on a note plays from there, speed 0.5 to 1.25. Instrument pages highlight their part and
offer the full orchestra, the part alone or the orchestra without it (channel mute; a part's channel is port * 16 +
channel, spessasynth's multi-port numbering).
Two rules keep the lit notes with the music. **One clock:** `now()` runs on the audio clock from the moment of our last play, jump or speed
change (`anchor()`), checked against the synth's reports by the time they were made (`listen()`); never read `seq.currentTime` or
`seq.currentHighResolutionTime`. **Little to draw:** only the measures around the part in view are in the drawing (`showBars()`), as lighting
one note makes the browser lay out and paint all of the SVG again; read a measure's place on the page only while it is on.

**In the background** (the section of that name in score.js). A phone stops Web Audio, all our sound, when it cannot see the page. Two things keep it
playing: `navigator.audioSession.type = 'playback'` (iPhone, works since iOS 17.5) and an `<audio>` element that plays with the orchestra (`hold()`: a 20 Hz hum
at -66 dB, 20 s in a loop, made in the page), which makes the page a media player to Android. `navigator.mediaSession` gives the lock screen the anthem's name (from the
`<h1>` and `<title>`), the flag, the buttons and the seek bar. The system pauses the element for a call or another player, and the orchestra follows
(`pause`/`play` events of `hum`). On pause the AudioContext sleeps after 3 s (`rest()`): a context suspended by the page is no player to iOS, so the lock screen's Play
reaches our handler. Every way to stop goes through `pause()` or `rest()`, every way to go on through `start()`. While hidden, `listen()` feeds the voice.

**Vocal** (the `Vocal` button, off by default, remembered as `am-vocal`). score.js imports `vocal.js`, which
compiles CHIMERA (1.2 MB wasm, 425 KB gzipped) once per AudioContext. On the main thread, `planSong` fits the
`-vocal.json` syllables to the notes at the current tempo and playback speed. Pronunciation comes from Wikipedia's
IPA where `build/ipa/` has the line, otherwise from spelling. Two Workers running `voice-worklet.js` sing ahead of the
music (up to 20 s, in quarter-second blocks): the lead, and the opposite register an octave away. The AudioWorklet of the
same file only mixes their samples: **never render CHIMERA on the audio thread**, the orchestra's synth needs it. If the
second singer is unavailable or falls behind, only the lead continues until playback restarts; if the lead falls behind,
it skips to a later line and the music goes on. Both share the vowel envelopes and stereo room in `vocal.js`.
The lead takes a short breath in the available silence. The quieter octave leaves the lead's consonants clear.
`perform()` shapes the air pressure, mouth opening, approach to pitch and vibrato in the gesture plan.
With Vocal on, Play loads and warms up the voice together with the orchestra, and the music starts when both are there
and the audio clock runs at its normal pace (`allReady()`, `settled()` in score.js). Within a line the singer connects short gaps up to 160 ms
at score tempo. Runs over 24 notes split at a line ending or a long note, with up to 150 ms for a breath.
Both singers also leave space at marked phrase ends after 3.5 seconds of singing (3 seconds in English)
if the last note lasts at least 450 ms at score tempo. Both registers open sustained English and Japanese vowels and
allow time for sibilants and final consonants. Written beat positions and the source syllables stay intact.
The engine takes at most 4,000 gestures per call. For synchronization, score.js
sends the voice an `anchor` in the same task as the sequencer's play, jump or speed change, and the worklet counts from
the next render quantum, so both start on the same one; every block of samples has its frame from that anchor. The voice follows the player's own clock (`now()`). The mixed vocal gain is -14 dB
at the midpoint. The slider beside Vocal (`.pl-vvol`, stored as
`am-vocal-vol`) scales it by (2v)^2, +12 dB at the top and silent at 0. With Vocal on, `withVoice()` merges the
melody page's MEI (multi-measure rests written out, ids `v-`, its key changes kept for a transposing part) into the
page's as a Voice staff on top, so the words show and light up; the melody page is its own lead sheet. PDFs are
made from the page's own MEI (no Voice staff). EU and Spain have no words: the voice sings their tune on "ah" and "lo".

**CHiAKi, the second singer** (`.pl-singer`, the menu beside Vocal, kept as `am-singer`; the default is CHIMERA). A neural voice
(DiffSinger) that also runs only in the browser: static files, no server. `chiaki.js` has the methods of vocal.js's voice (play, tick,
stop, close, setVolume); `chiaki-worker.js` runs the models with onnxruntime-web 1.31.1 (jsDelivr), on the graphics card (WebGPU) or, without
one, on the processor with up to 3 more Workers for the sound. It sings a line (`phrasesOf()` in vocal.js) at a time, about 0.17 s before its beat
(`lead`) and with each vowel on its beat. What keeps it smooth:
- Nothing waits for the 112 MB. They are fetched in parts when the reader picks CHiAKi (not before), kept in Cache Storage
  (`chiaki-voice`, each part checked against its hash, a lost connection costs one part), with the progress over the seek bar.
- Until CHiAKi can keep ahead to the end of the song (`onTime()`, from the pace measured on this device, `am-chiaki-pace`) the
  orchestra plays with no vocal, and the player's line says why. CHIMERA never sings for it and is not loaded (the user's rule: a reader
  who picked CHiAKi hears CHiAKi or nobody). It comes in between two lines. On a slow device that is the next time around (Repeat is on by default).
- Every line sung is kept (`chiaki-sung`, the newest 150 MB): an anthem heard before starts at once and loads no model.
  `REV` in chiaki.js is part of the key: raise it when the same line would sound different.
- When it fails, the player says so and there is no vocal; a graphics card that fails is followed by the processor (`am-chiaki-nogpu`). A tab that
  died while the models started (`am-chiaki-try`) opens with Vocal off, and says why. Vocal off or the other singer stops its download and its work.
Its terms ask for the credit "Vocal: CHiAKi (DiffSinger)", the voicebank version and a link to the terms (the FAQ, `chiaki_answer()` in
pages.py; `check.py site` looks), and forbid giving the voicebank away by itself or using its portrait here.
The voicebank takes both a phone ID and a language ID. Malay and Indonesian share phone IDs but use different
language IDs. Languages without a `BASE` row in chiaki-words.js use the common sounds (`ANY`).
On multilingual tracks a syllable's optional `lang` overrides the track language, including on held notes.
The Worker reserves vowel time in fast clusters, shortens prolonged noisy consonants in English, Malay and Mandarin,
limits deep pitch scoops, reduces excess air in vowels and interpolates pitch between frames.
The player fades held open syllables at phrase ends.

**PDFs are not stored, and a click downloads the file** (no print dialog). A PDF button (`data-pdf`, `data-src`,
`data-full`, `data-print`, `data-footer`) sends its score to `pdf.js` in a worker, so the page and its music keep going:
Verovio draws it at A4 (`print_options()` in build.py = `printOptions()` in pdf.js, plus the button's `data-print`
overrides), `clean()` turns Verovio's SVG into what pdfmake's SVG reader takes (its style sheet as attributes, words of
other scripts as the outlines of `<score>.letters.json`), and pdfmake 0.2.12 (jsDelivr) sets the pages: vectors, real
text, the anthem.adjiebrotots.com watermark BEHIND the notes, a footer with a link. A melody takes 1 to 3 s, a 46-page full
score about 8 s and 0.9 MB. Where a browser starts no worker, score.js loads pdf.js into the page and runs the same `make()`.
score.js tags pdf.js's address (`data-pdf-js` on its own script tag, with the `?v=` hash).

**The Saved dialog** (`AnthemSaved` in site.js, `.dl-note` in site.css; the tool site's `SharedSaved`, kept alike) opens on the
click with the progress (`.pdf-work`), then says what was saved, its size and what to do with it, with Download again and
Close. Close, Esc and a click outside wait until the file is saved or has failed (or stood still for 60 s). It carries one ad
(Display 2) under Close, never beside or above a button, labelled, filled once per page view and only on the live domain; the
file never waits for it. A MIDI link (`a[download]`) gets the same dialog after its own download. The licence line under the
download buttons is `.dl-licence`.

`node build/check-g2p.mjs` checks the spelling, IPA and pronunciation timing rules offline, and that CHiAKi has a sound for every
syllable of every anthem. With the preview server running, `node build/check-vocal.cjs` checks both registers, the audio thread's mixer,
playback after a seek, CHiAKi's scheduling with a stand-in Worker and a page where CHiAKi is not ready (`check-vocal.cjs <base URL> chiaki` for those alone), and on a real page
that the voice is loaded before the first note and the audio clock keeps its pace. Run it on a quiet machine: a busy one makes the voice late.
Set `CHROMIUM_PATH` for a system Chromium.

Node with Playwright (pre-installed in cloud sessions) runs `build/render.cjs`. Local preview:
`python3 -m http.server -d docs 8765`; off the live domain the ad slots show as labelled boxes. In headless tests route `cdn.jsdelivr.net` to local copies (`npm pack verovio@6.4.1 pdfmake@0.2.12`).

## A new arrangement in anthem-orchestra

Use the **add-anthem** skill (`.claude/skills/add-anthem/SKILL.md`): `$PY build/add.py <slug> ... --preflight` lists
what is missing, then `$PY build/add.py <slug> ...` checks the notes, builds, measures loudness and checks the site.

1. It needs `work/<slug>/song.json`, `analysis.json`, `guide.json` and an entry in `work/youtube/anthems.py`
   (country, title, native, music, words, adopted, language, about, orch, region) and a DESCRIPTIONS.md row.
2. Add its language to `LANG_OF` in `build/i18n.py` (and a `WORDS` table if the language is new).
3. `$PY build/check.py notes --only <slug>`, `$PY build/build.py --only <slug>` (it asks for `node build/synth.mjs`
   when the MIDI is new: its loudness, or an instrument with no SoundFont file yet), then `check.py site`.
4. Open a few pages in a browser: beams, rolls, harp, percussion; press play and click a note.

## Rules

- **Notes are the arrangement's notes.** `check.py notes` must report 0 mismatches before shipping.
- **URLs are kept.** `/<country>/`, `/<country>/melody/`, `/<country>/<instrument>/` and the file names are indexed by
  search engines: never rename a country slug, instrument slug or part key once published. `/<country>/full-score/`
  is a redirect to `/<country>/` (the full score moved there): keep it.
- **No PDF or page images in `docs/`** (`check.py site` fails on one): the score is drawn, and its PDF made, in the browser.
- **Ads:** AdSense `ca-pub-8730116101825381`, slot ids in `build/pages.py` (Display 2 sits under the score card, not
  inside the score, which re-lays itself out). Never put a unit right beside or under a download button (accidental clicks get the account flagged). Auto ads (anchor, vignette) are set in AdSense.
- Brand: "Anthem Madness by adjiebrotot", logo from adjiebrotot/personal-website `logos/anthem-madness*`.
- Page copy: plain English, no em-dashes (`check.py site` flags them).
- Rights: the tunes are public national anthems; the arrangements are adjiebrotot's own. Lyrics are shown under
  the melody only where the anthem's words are sung (from `lyrics-map.json`).

## Lessons Learned log

Append new entries at the top. Format: `YYYY-MM-DD: lesson (context / fix)`.

- 2026-12-29: The music stopped when the browser was minimized on a phone (user). Read in the engines' source, not in forums: WebKit interrupts an AudioContext in the background unless
  the page's audio session type is 'playback' (`AudioContext::shouldOverrideBackgroundPlaybackRestriction`), and Chrome counts only media elements over 5 s as a player. A MediaStream in an
  `<audio>` element, the usual advice, is "one-shot" to Chrome: no notification. Firefox wants more than -72 dB, so a silent file does not do there.
- 2026-12-29: Not tried on a real phone from here. What was: Chromium with a D-Bus of its own (`xvfb-run dbus-run-session`, `gdbus call` on `org.mpris.MediaPlayer2...`) shows the page as the
  system sees it. The old player was not there at all; the new one has its name and flag, and the system's Pause, Play and +10 s work. (Seek takes an `int64`, else Chrome drops it and says nothing.)
- 2026-12-29: The game and the page about the two singers still stop in the background: they have players of their own.
- 2026-12-29: In the library's "Other songs" a song with no other name shows its title alone, not "Patriotic song" (user); one with a name in its own script keeps it, and the
  international ones name whose they are (ASEAN, European Union ...). The kind of song still counts in the search. A change to `row(grouped=True)` touches `/library/` only:
  write `sitefiles.library()` alone and no other page changes.
- 2026-12-28: Two Malaysian songs (Keranamu Malaysia, Malaysia Madani Rakyat Disantuni; `/malaysia/` stays the anthem's). `L.ms` now names the Malay words with a full e (merdeka, megah, desa, selesa,
  berkereta, membezakan, generasi, ekonomi), the schwa in men- before a consonant, and spells out "IT". `L.id` ends with `L.ms`, so Indonesian gets them too, after its own rules.
- 2026-12-28: The bridge and the four calls of Malaysia Madani Rakyat Disantuni were transcribed from the recording, not from a score; its page says so. The uncertain notes are listed by bar in anthem-orchestra
  `work/malaysia-madani-rakyat-disantuni/sources.md`. A complete angklung score is on sale at Ria Music Store: with it, correct `HEARD` in that folder's score.py, export, and run add.py again.
- 2026-12-28: Ten Indonesian songs in one go (Halo-Halo Bandung ... Satu Nusa Satu Bangsa; `/indonesia/` stays the anthem's). Copy the new MIDIs to `docs/<page>/<title>-orchestra(-chorus).mid` first, put
  `docs/assets/sf/loudness.json` in `build/.cache/`, run synth.mjs once (55 s), then `build_one()` in a pool of 4: 67 s for all ten. `check.py notes --only` runs four at a time in 8 s. Only check-sync.cjs has to run alone.
- 2026-12-28: The voice read Indonesian "dengan", "menjadi" and "gentar" with a full e: the schwa rule of `L.ms` looks for one consonant after the e. `L.id` now has the schwa before n and a consonant, and names
  the words with a full e (merah, bela, bendera, beta, pendekar). List every word with an e from `vocal.mjs --show all` when a new Indonesian or Malay song comes. Indonesia Raya gets the new reading when it is built again.
- 2026-12-28: After a title changes in songs.py, `import-anthems.ts` has to run in the orchestra app too: three Chinese songs kept their pinyin titles there until this run.
- 2026-12-28: Chinese songs go by their English titles (user): My Motherland, My Motherland and I, Ode to the Motherland. Only the title changed: page folders and file names keep the
  pinyin (`TITLE_SLUG` in build.py), as they are published, and `desc` still names the row in DESCRIPTIONS.md. A new Chinese song needs a `zh` row in songs.py, or its page has no Chinese card.
  The search finds a song by characters (both kinds), pinyin with or without tone marks or spaces, and `also`.
- 2026-12-28: `native_phrase()` puts the title first in Chinese ("我的祖国 五线谱"), the order people type; /china/ gets it when it is built again. Say 五线谱 (staff notation): most Chinese
  searches are for 简谱 (numbers), which this site does not have, so the page says so.
- 2026-12-28: Six songs in one minute, not three: `build_one()` per song in a `multiprocessing.Pool(4)`, its result pickled, then `finish_jobs`, `registry` and `write_all` once. With the pickles a change
  to page text alone takes seconds.
- 2026-12-28: Two branches that each add songs conflict in every generated file. Merge main in, join the rows of songs.py, pages.py, i18n.py and g2p.mjs, join manifest.json and
  loudness.json by key (not by line), take main's docs/index.html, library, llms.txt and sitemap.xml, copy loudness.json to `build/.cache/`, then run add.py for the new songs: it writes the
  rest and puts the present `?v=` hashes in their pages. Wo de zuguo and Gechang Zuguo missed that last step: their 40 pages still ask for `score.js?v=bfcf1563` (the present one is 5c67c8ae).
- 2026-12-28: `check-sync.cjs` can fail on frames alone where the machine is slow (5 to 6 a second after a jump, clock and lit notes in step): run it on a page that is live too. PLA March
  and Gechang Zuguo failed alike, and `--slow 2` passed for all, so it was the machine and not the new pages.
- 2026-12-28: Without the Communist Party and Learn from Lei Feng (China, 1943 and 1963; type 'political' in songs.py). `TITLE_SLUG` takes a short file name where the title is long
  or has an apostrophe: set it before the first build, as file names are never renamed. `add.py` still stops when a second new MIDI has no loudness: run synth.mjs and build.py again.
- 2026-12-28: A quarter before a rest was drawn as an eighth tied to a tiny dotted note (it is played 0.85 to 0.95 beat long): `quantise()` in engrave.py now writes the whole length
  when a rest follows and at most 0.16 beat is missing. The 32nd notes of these two scores fell from 346 to 45, the note check stays at 0 mismatches. The other pages get it when they are built again.
- 2026-12-28: `cdn.jsdelivr.net` answers 403 on the cloud machine: in Playwright, `page.route` it to `npm pack verovio@6.4.1` or the score never draws and no page error says so.
- 2026-12-28: Found, not fixed: a small black mark at the top left of every full score, where the pinned names end (a piece of a sign cut by the pinned copy's edge).
- 2026-12-28: The cursor lagged behind the orchestra, most of all on the newest songs (user). Nothing was wrong with those songs: score, MIDI and tempo map agree in all 131 pieces
  (`check.py sync`). They are the biggest scores (PLA March 8,449 notes, the middle one 2,397), and lighting one note made Chromium lay out, paint and layer the whole SVG again
  (160,000 elements, half of them a full copy made for the pinned names): 2 frames a second with a processor 4 times slower. The page then read the synth's once-a-second
  reports late and set its clock back by them: 437 ms behind. The filter of 2026-12-26 for late reports let them through, as on a busy page all of them are late. Now: one clock
  of our own, and only the measures in view in the drawing (3 ms, 37 frames a second). `check-sync.cjs` fails on the old player; add.py runs it on every new piece.
- 2026-12-28: The move made while paused, then Play (spessasynth lands on the next MIDI event), is fixed in score.js too: `start()` plays, then jumps again (`moved`).
- 2026-12-28: Measuring sync: a synth message's `currentTime` is the synth's own clock, about 0.1 s behind the audio clock on some runs (it starts when the processor does), so the two
  must not be compared directly. Verovio's timemap lists tied-over notes as onsets too: leave out the `endid` of every `<tie>`. In a full score some note is always near, so a lost bar shows only in the barlines.
- 2026-12-28: Wo he wo de zuguo, the first piece whose meter changes (6/8 with single 9/8 bars). `data.py` now reads the bars from the exported MIDI's time signatures
  (song.json has one meter only: this one is arranged on a grid of 3/8 bars), and `engrave.py` writes 6/8, 9/8 and 12/8 in dotted quarters: beams, rests and the tempo mark.
  Before that a 6/8 piece came out as 6/4: Bangladesh, Kuwait and Nepal still show 6/4, with two bars of music in one, empty bars at the end and rehearsal letters in the
  wrong places, until they are built again. The MusicXML of the other 126 pieces is the same as before, byte for byte (hash `build_score()` of every part with the old and the new code).
- 2026-12-28: A roll in 6/8 ends on its eighth (`data.end_rolls`): its last stroke fell inside a sixteenth, was written as a triplet under a beam, and Verovio then
  played the next notes early (`check.py notes` found it). Pinyin with tone marks: g2p.mjs takes the marks off before it asks the Mandarin reader (it read "zǔ" as "z").
  DM Sans has no ǎ ǐ ǒ ǔ: a share picture drawn with Pillow needs the caron added by hand; a browser takes them from the next font.
- 2026-12-28: PLA March, the first song with Chinese words that is not an anthem (`region='songs'`, own folder: `/china/` is the national anthem's). The voice sings only the first of two pinyin
  syllables on one note, so the arrangement strikes such a note again for the second one. Where the machine cannot reach cdn.jsdelivr.net, `build/letters.py` finds its font in `build/.cache/fonts/`:
  `npm pack @expo-google-fonts/noto-serif-sc@0.4.4` has the same file (`400Regular/NotoSerifSC_400Regular.ttf`, saved as `NotoSerifSC-0.4.4_400Regular.ttf`).
- 2026-12-28: Gechang Zuguo on a new machine: synth.mjs measures all 133 MIDIs again when `build/.cache/loudness.json` is missing. Copy `docs/assets/sf/loudness.json`
  there first (same keys and hashes) and only the new MIDI is rendered. With `--no-render` a new piece needs its share picture before the build ends: draw it, then run add.py again.
- Wo de zuguo's source text stops at bar 59. Until the full text is supplied, data.adjust_song_lyrics reprises the first refrain's closing line
  in bars 59–61 for the melody and optional voice. The high octave in bar 62 remains instrumental. A complete lyrics-map.json supersedes the reprise.
  The same function fills the matching repeats in Maju Tak Gentar and Bagimu Negeri and applies spelling and syllable corrections before engraving and vocal synthesis.
- 2026-12-27: Play with vocal in the guessing game (off by default, CHIMERA only). vocal.js is used as it is, a new voice per question. A voice leaves out a note that comes
  less than about 0.75 s after its start: the full anthem starts 0.9 s before the singing, and a chorus MIDI gets that much silence in front (`delayed()` in game.js). A chorus MIDI is a
  slice of the full one, so `chorus_at()` in game.py finds its beats by comparing notes. Spain has no words: the orchestra plays alone and nothing says why, as that would tell the answer.
- 2026-12-27: spessasynth, paused and told to jump, lands on the next MIDI event (80 ms too far in Japan and Hungary, heard as a late voice): play first, then jump. Found by recording
  the orchestra and comparing it with a run from 0. Not fixed in score.js: a seek made while paused, then Play, has it too.
- 2026-12-27: No accent ring around the search field of Home and the library when it has the focus (user): its dark border, shadow and the caret are enough. `outline` is transparent in home.css, not deleted, or the browser draws its own ring.
- 2026-12-26: Home is "search first" (the user's pick of three mockups) and the list moved to `/library/`. All pieces are still links in the home page's HTML (`.an-row`, hidden until
  the search finds them), so the search fetches nothing and search engines keep the links. The words "national anthem" are left out of a search (`words()` in home.js): in every
  song's text they matched everything. Names and `ALIASES` come before the `|` in `data-search` and rank first ("us" is the United States, not Lebanon's "all of us"). Old home
  addresses (`?type=`, `?country=`, `?q=`) go to the library. One ad on each (seven on the old home page). home.css and home.js are for these two pages only.
- 2026-12-26: The menu of every page is Library, Game, Vocal synthesiser, About, and the "Anthems" breadcrumb goes to the library. Shipped without anthem-orchestra: a script put `pages.header()`,
  the new `?v=` hashes and the breadcrumb (HTML and JSON-LD) in every page, and changed nothing the second time. On a phone the theme button stands at the top right, or the four links do not fit at 360 px.
- 2026-12-26: The Easy level is the user's own list (Mongolia in; Egypt, Wales, Taiwan, Denmark, Scotland, Switzerland, Cuba, Chile, Austria and Pakistan out): do not add
  to `EASY` by feel. A country taken out goes to `BIG` only if it meets that rule (Egypt, Pakistan), else it is in Hard alone. Show flag only needs flags that differ:
  no two in the game are the same now (Indonesia and Singapore, Egypt and Iraq are the closest), but Monaco (Indonesia's) or Chad (Romania's) would be.
- 2026-12-26: Levels and options in the guessing game (user). Speed points count the seconds since the music sounded, on one scale for all (100 up to 3 s, 20 from
  30 s: `worth()` in game.js), never a share of the anthem or its time left, which would favour long anthems; pause and rewind lock them off (user),
  as pausing would be free thinking time. A game can be left while its music loads: `cue()` runs one at a time and drops what is no longer wanted (`turn`), else
  two of them give the synth the same emptied SoundFont buffer. All 129 pieces have a chorus MIDI, with no instrument the full one lacks.
- 2026-12-26: A thin blue line stayed in the score after the playback band had moved on (user's screenshot): it stood exactly where the band's right edge had been, so a
  paint leftover, not notation. The band was moved by fractions of a pixel (`left`) inside the score's own layer. It now has a layer of its own (`will-change: transform`) and
  moves by `transform` in whole pixels. Headless Chromium (software drawing) never showed the line, old code or new: judge it on a real screen.
- 2026-12-26: The guessing game (`/national-anthem-guessing-game/`). The -16 LUFS gain is for a whole piece: where the singing starts, anthems are 35 dB
  apart (Hungary and Japan seem silent on a phone), so game.js puts a compressor before its limiter, which leaves 9 dB. One spessasynth plays all songs:
  pause, `addSoundBank` for the missing presets, `loadNewSongList`, seek, `settled()`, play; `addSoundBank` empties the buffer it is given. Its only ad
  is 170 px below the buttons, as a game is clicked fast (`.ad-preview .ad-slot` and the filled-ad rule outrank a one-class margin). No link to it from the home page yet.
- 2026-12-26: Paragraphs in a card run its full width, as on every other page (user): the `max-width: 76ch` in voices.css left the right third of
  `/chiaki-chimera-vocal-generator/` blank. Do not cap a `p` in `ch`; `text-wrap: pretty` avoids a last line of one word.
- 2026-12-26: Links to `/chiaki-chimera-vocal-generator/`: a sentence on the home page under "Showing N songs." (`VOICES_LINK` in pages.py; only "here ↗" is the link) and in the README, and a ? (`.pl-help`)
  after the singer menu, in `singers()`. Both open a new tab, so the music plays on. The ? hides with the menu by CSS alone
  (`.pl-singer[hidden] + .pl-help`): keep it right after the select. One more button in `.pl-tools` breaks the phone row: measure it at 360 px with Vocal on
  (a select's padding and arrow there go through `--sel-pad` and `--sel-chev`, dropdown.css outranks a plain `padding`).
- 2026-12-26: Pictures for `/chiaki-chimera-vocal-generator/` and a mouth that moves while CHIMERA sings a sample. The site's own chimera.wasm gives the mouth's
  outlines (`frame` with the articulation from its telemetry), so no Rust build is needed. vocal.js planned the samples for stand-in Workers and the moves were
  sung again in Node: the loudness matches the MP3 within 20 ms, which is the check that mouth and sound belong together. 360 points a picture became 16
  numbers with an SVD (40 KB a song). A mouth drawn from the engine needs its air in a solid colour (`--card-bg` is see-through in the dark theme) and `overflow: hidden`.
- 2026-12-26: The page about the two singers (`/chiaki-chimera-vocal-generator/`). The samples are three files per song (each singer, the orchestra) that
  start at the same moment and play on one clock, so switching singers only changes gains. spessasynth_core needs `await BasicSoundBank.isSF3DecoderReady`
  before it renders an sf3, else the orchestra is near silent and nothing fails. Kimigayo's first verse is a quiet solo by design: its sample is the second verse.
  A page's own CSS and JS go in files of their own: one byte in site.css or site.js changes the `?v=` of every page.
- 2026-12-26: I Am Australian has its words (from the user) and so the Vocal button. Words added to a song that was "instrumental": a LANGS row in
  g2p.mjs, `language` and the "without its words" sentence in songs.py, then add.py. `--show` found words the CMU dictionary lacks or splits unlike
  the score (Australian as three syllables, bushie, waltzed, Namatjira): `EN_WORDS` in g2p.mjs gives their IPA, a dot between syllables, used only
  where the score has as many pieces (tested in check-g2p.mjs). `ipaSyllables()` returns lists of segments: `shape()` them before use.
- 2026-12-26: CHIMERA no longer sings while CHiAKi is not ready (user): the orchestra plays without a voice instead, also when CHiAKi fails. With no
  voice to hand over to, a line is decided as late as its start, not 1.6 s before it. Shipped without anthem-orchestra: the new `?v=` of
  chiaki.js and score.js and the FAQ sentence in every page, each page's answer compared with `pages.chiaki_answer()`.
- 2026-12-26: CHiAKi, a second singer (DiffSinger, 112 MB) that runs in the browser. What it took: cut the diffusion loops out of the ONNX graphs and
  step them in JS (a jump stops it, a second-order solver needs a third of the steps); 8-bit weights with a scale per channel, unfolded again
  for the heavy models (`session.disable_quant_qdq`), else WebGPU and wasm run them slowly; clear `graph.value_info` after cutting, or the browser
  refuses the model where Python does not. ONNX Runtime gets one thread here (more need COOP and COEP, which the ads do not allow): on the processor, Workers that
  each make a stretch of the sound gave the speed back. Measured on 4 cores with no graphics card: 3 to 4 s of work for 1 s of song, so CHIMERA sings the first
  time through and CHiAKi from the next; on SwiftShader WebGPU gives the same numbers as wasm. A real graphics card was not at hand to time.
- 2026-12-26: A big download is smooth when nothing waits for it: decide who sings per line from the measured pace, never from "loaded". Keep what was
  sung, not only the models: a song heard before then needs neither. Speech recognition does not grade singing (it also misheard the voicebank's own reference render):
  rank the true line's likelihood against the song's other lines instead, and check the sounds against the voicebank's rules.
- 2026-12-26: CHiAKi sang some notes 1 to 4.5 semitones low. More solver steps change nothing (it is the pitch model's own expression), and its `expr` input below 0.5
  takes the vibrato away. `inTune()` in chiaki-worker.js holds only the slow drift in the middle of a note: no note over 0.5 semitone off, the vibrato stays.
- 2026-12-26: `check-vocal.cjs` fails ("check phrase timing") when another job uses every core: run it alone before looking for a bug.
- 2026-12-27: Ghana uses the English dictionary. The second column on Wikipedia is a Twi translation. `wiki_ipa.py` skips that
  page and keeps verified IPA lines for New Zealand and South Africa, where adjacent verses use different languages.
  `check-g2p.mjs` checks every missed sound including capitals.
- 2026-12-26: Pages changed without anthem-orchestra: a script that calls pages.py's own functions on the published HTML and writes nothing the second
  time it runs is the proof that a rebuild would write the same.
- 2026-12-26: The player "suddenly fast forwarded" (user, after the choir PR). An overloaded audio thread does not drop time: Chrome
  queues it, so the music dragged at 0.6 to 0.8 speed while CHIMERA sang on the orchestra's thread, then raced at 3x once it stopped.
  CHIMERA renders at only about 2x real time on a cloud core; the PR's effects and second singer took it over the edge. Now both
  singers render in Workers and the worklet only mixes. The same rush came at the start (reading the samples holds the thread 0.4 s):
  wait for the clock to settle. Second cause: spessasynth's once-a-second `sync` report, read late by a page redrawing the score (each
  Vocal click), set its clock back by up to a second and pulled the lit notes and the voice with it: score.js skips late reports.
  To reproduce: `taskset -c 0` on the browser, a probe AudioWorklet comparing `Date.now()` with `currentTime`, `ctx.playbackStats`.
  Playwright's `page.route` does not see worklet or worker files: serve each version on its own port.
- 2026-12-25: Where I Belong (the fourth National Day song, `/where-i-belong/`). Its tune has naturals, and the drawn melody sheet showed none: the MusicXML
  named no `<accidental>`, Verovio prints only the signs a file names, and `check.py notes` compares pitches, so no check saw it. `written_accidentals()` in
  engrave.py now writes the signs (against the key and the bar's earlier signs, per staff; none on a tied-over note). Pages built before this keep their
  scores without them until they are built again. Seen by drawing the melody MEI with the Python Verovio and cairosvg, which needs no browser.
- 2026-12-25: `synth.mjs` measures every MIDI again when `build/.cache/loudness.json` is missing (a fresh clone): copy `docs/assets/sf/loudness.json` there first
  (same keys and hashes), and one new song takes seconds.
- 2026-12-25: I Am Australian, a song from a country whose anthem is here too: its own `page` folder (`i-am-australian`), `flag` for the country. It has no
  words: `language` starts with "instrumental" and there is no lyrics-map.json, so the melody page has no words and there is no Vocal button.
  Its score mixes 4/4 with single 2/4 bars; the arrangement (and so every page) is in 2/4.
- 2026-12-25: Playwright's own Chromium is missing on the cloud machine: a small `playwright` module that launches `@sparticuz/chromium` through
  `playwright-core`, found by `NODE_PATH`, lets `render.cjs` and add.py run unchanged. The same browser has WebGL 2.
- 2026-12-25: We Are Singapore (the third National Day song; page folder `we-are-singapore`, `/singapore/` is the anthem's). Read `vocal.mjs --show` before
  the PR: `mi+ly` on one note in lyrics.txt reached the page as "fa-mi ly" and the voice as "mlai"; `fa-mily` prints and reads right (two syllables of one
  word on one note need no `+`). Song entries in songs.py name the parade in `release`; the rights holder is only on Wikipedia, so it stays None.
- 2026-12-25: A PDF button downloads the file (the user's call: no print dialog, no "Save as PDF" tip) and the Saved dialog
  from the tool site carries an ad. pdfmake's SVG reader (SVG-to-PDFKit) reads attributes only: inline what Verovio keeps
  in its style sheet (bold, italic, hidden, the stroke of every line). pdfmake also trims each text node, and Verovio
  writes a leading space as U+00A0, so "= 60" ran into its note: the space is now a `dx`. Its shaping misplaces Arabic, Thai,
  Lao and Burmese marks and throws on Khmer and Sinhala: outlines from HarfBuzz (letters.py). A "_" in the words becomes
  Verovio's elision arc (U+E551, font Leipzig), seen only by making every PDF (Germany, Uruguay), not by reading the MEI.
  Verovio 6.4.1's module has no `calledRun`: on a page that has drawn its score, wait on `_vrvToolkit_constructor` instead.
  A DM Sans instance needs its opsz axis set too (12 for the footer, 40 for the watermark). Shipped without
  anthem-orchestra: letters.py over `docs/`, then the new `?v=` hashes, `data-pdf-js` and `.dl-licence` in every page.
- 2026-12-24: Every anthem not written in Latin letters shows its own script over the romanised words (43 anthems, and the Russian Internationale).
  `own_script()` in data.py: hyphens between the syllables where the script takes them, joined letter forms kept in a split Arabic word (a
  zero-width joiner on both sides), the comma of an Arabic or Hebrew word on its left (a right-to-left mark). Verovio takes every character it
  has no width for (all but Latin) as half an em, so wide letters ran together: `reserve_width()` adds zero-width spaces, half an em each to
  Verovio and nothing on the page. Burmese and Khmer reach into the line below: `lyricHeightFactor` 1.3 (score.js `tallWords`, a4_pages()).
  Only the melody files, the pages and nothing of the voices changed: rebuilt files whose notes and words are the same were put back.
- 2026-12-24: Chromium on the cloud machine: `npm i @sparticuz/chromium playwright-core` (the browser comes in the npm package), args without
  `--single-process`; `apt-get install fonts-noto-core fonts-noto-cjk` for the scripts. Verovio's npm package stands in for jsDelivr.
- 2026-12-24: Friendly Father has its words (three verses in Korean, from the user). A `shown` on a lyrics-map syllable (anthem-orchestra's
  `= ...` lines in lyrics.txt) prints the words in their own script with the romanised words under them, on the original words as
  build/lyrics does for a translation; the voice reads the romanised line. Hangul carries no hold line (Verovio takes the letter for half its
  width and starts the line inside it). Two syllables on one note were read as one ("ŭi ch'ŏn" lost its first): for Korean
  the voice now sings each on half the note (`twoOnANote()` in g2p.mjs; the notes of the score stay as they are). In ko-MR a k inside a word is tense, not g.
  A song whose `language` says "instrumental" hides its lyricist: change that field when the words come. The share image without Chromium:
  DM Sans has o and u with a breve only in dm-sans-ext.woff2, and WenQuanYi Zen Hei (on the cloud machine) has the Hangul.
- 2026-12-24: The Road Ahead (a pop song, words in copyright): `licence_answer()` tells readers what an anthem's owner usually allows, which is
  not so for a published song; `ask_first=True` in songs.py sends them to the rights holders instead (Home has it too).
- 2026-12-24: Two machine savers. On a fresh clone, `git show HEAD:docs/assets/sf/loudness.json > build/.cache/loudness.json` before synth.mjs makes
  it measure only the new MIDI (9 s, not 6 min). With no Chromium, cairosvg turns `share.melody_svg()` into the share image's music.
- 2026-12-24: Home (Singapore, 1998), the first song (songs.py) with words. Its page folder is `home-singapore`: `/home/` reads as the home
  page, and its breadcrumb would have been "Home > Home" (pages.py names it "Home (Singapore)"). A song's release line was fixed to "First
  broadcast on": `release` in songs.py holds the label and the sentence for one that came out another way. synth.mjs measures every MIDI again on
  a machine with no `build/.cache/loudness.json` (6 min) and writes loudness.json without spaces: the values were the same.
  No Chromium: `build.py --no-render` stops while a new piece has no share image; the one for Home was drawn with Pillow from card_html's
  measures (Pillow opens dm-sans.woff2 with its weight and optical size axes). `$PY build/share.py home` redraws it with Chromium.
- 2026-12-12: `--only` takes the slug with its suffix (`kenya-anthem`, `internationale-anthem`); a bare country name matches
  nothing and the build still prints its home line, so it looks done (pages unchanged / check a page's time after a rebuild).
- 2026-12-12: Fitting a translation to a melisma: read each note's length from `docs/<country>/<title>-vocal.json` "notes"
  ([start, dur, midi, syllable]), indexed by lyrics-map note number minus the first one (Ireland starts at 80), and put "_" on
  the long or tied notes (the original's own holds are the guide).
- 2026-12-12: WebFetch will not quote song lyrics, even public-domain ones; read the text on the source page in a browser
  and note the page in `source:` (Lyrics picker translations).
- 2026-12-12: "‿" printed under a note overlapped the next syllable in Verovio; two syllables on one note now print with
  a space (`data.read_translation`).
- 2026-12-12: The Internationale had no share image on main, so `--no-render --only internationale-anthem` stops at
  `finish_jobs`; rebuild its pages with a wrapper that stubs `build.finish_jobs`, or render once with Chromium.
- 2026-12-12: Lyrics picker label: the original entry is `<language> (original)`; where the anthem's language names several
  (Switzerland) or the sung words are not the first version (Cameroon, Ireland), set `original:` in the translation file.
- 2026-12-09: Support button on every anthem page (country, melody, instrument; not home, 404 or the full-score
  redirect), as on the blog's posts (the user's call): the Buy Me a Coffee widget + `bmc.js` copied byte for byte from
  the blog (Trakteer for a reader whose time zone is WIB, WITA or WIT; `?tip=trakteer` / `?tip=bmc` forces either).
  `support()` in pages.py writes the two scripts, `footer(bmc)` takes the note from `build/support.py` (one treat per
  country, English even for Indonesia, under 90 characters). Shipped without anthem-orchestra by inserting
  `pages.support(...)` before `</body>` in the 1,715 pages that have the player, so a rebuild writes the same HTML.
- 2026-12-09: 23 anthems added in one run (Angola ... Wales; 102 in all, 1,818 pages, `check.py notes` 79,535 notes 0
  mismatches, `check.py site` ok). The manifest, not the folder list, says what is missing (compare anthem-orchestra's
  `output/orchestra/*-anthem.mid` with `build/manifest.json`). New WORDS tables hr, cy, pap, ne, si and g2p tables
  `L.hr/pap/si/cy` (`L.ne = L.hi`), all unreviewed by a speaker: listen before trusting them. Flags came from
  `npm pack flag-icons@7.5.0` (`gb-sct`, `gb-wls`, `cw`, `ps` exist). `add.py` on a batch again stopped at the first MIDI
  with no loudness: `build.py --only <slug>` once per slug (copies the MIDI, then fails), `synth.mjs` once, then `add.py`.
  A rebuild with `--only` left other pages untouched (no `.mei.xml` churn to restore). Cameroon's sung text is the
  English version (`en`); Ghana and Scotland `en`; Cape Verde and Mozambique `pt`.
- 2026-12-09: Share images redesigned (the user's rules: one subject, bold text, strong contrast, readable at chat
  preview size): the top of an A4 page was mostly white with unreadable notes. `build/share.py` draws flag + name +
  the first sung bars with words on the night palette. Verovio selects bars by their place in the file, not their
  `n` (multi-rests make them differ); staff lines have no stroke of their own (they inherit black from the SVG), so
  colour `.staff > path` explicitly; Verovio spaces lyrics for its own serif font, so DM Sans 600 needs
  `lyricWordSpace` 2.6 or words collide ("ciousKing"). Same file names, so no page changed.
- 2026-12-02: Google Tag Manager (GTM-KGM2M2GV, `GTM` in pages.py) loads right after the existing gtag block in
  `head()`: it shares that `dataLayer`, its consent defaults and its `gtag('js')` (the GTM start event), so the
  pasted snippet's own dataLayer/gtag lines were not repeated. Shipped by inserting the line into every page that has
  the gtag block (1,311; redirect stubs have neither).
- 2026-12-01: Follow also scrolled the window vertically to keep the playing system in view, which fought the
  reader scrolling the page (user): `placeCursor()` now only scrolls the score's own line sideways (`keepInLine`);
  the vertical `scrollByPx` is gone. Shipped by swapping score.js's `?v=` hash in every page.
- 2026-12-01: Non-anthem pieces (the user's call: publish them in a section of their own, with the country's flag):
  Friendly Father (North Korea, Jong Chun Il / An Pun Hui, 2024, CC BY) at `/friendly-father/` (the country folder
  is its anthem's), metadata in `build/songs.py` so anthem-orchestra's anthems.py (YouTube copy) stays anthems
  only; it was in build.py's `SKIP` before. Its source piano MIDI has no key signatures: data.py reads the keys of
  form.txt for songs.py pieces only (Qatar and UAE also have none and would have changed). DESCRIPTIONS.md finds an
  anthem by country, so a song would have taken North Korea's anthem row: `desc` names its row. Morocco's
  DESCRIPTIONS row has no closing pipe and its key, length and tempo were blank: the row regex now accepts that.
  synth.mjs keeps measured MIDIs in `build/.cache/loudness.json` and writes them back: a renamed file's old entry
  must go from the cache too.
- 2026-12-01: 19 anthems added (Pakistan ... Oman batch; 78 in all, 1,370 pages). New WORDS tables hu, kk, uz, sw,
  am, bn, ur and g2p tables `L.hu/kk/am/bn/ur/uz/sw`; IPA for 16 (wiki_ipa `ARTICLE` rows where the article is not the
  title). `add.py` on a batch still stops at the first MIDI with no loudness: run `build.py --only <slug>` per slug
  (each copies its MIDI, then fails), `synth.mjs` once, then the full build. slugify() drops Kazakh ı ("Menıñ" ->
  "menn"): `TITLE_SLUG` in build.py overrides a file name before it is published (Turkey's lossy `istiklal-mars` is
  published, so slugify stays). Voice bugs found with `--show`: a phrase bar written `ǀ` (U+01C0, a click letter) was
  sung as k at line ends in 6 published anthems; a Wikipedia line that runs into the next sung line (Tanzania's
  "mu.ᵑɡu" before "I-ba-ri-ki") forced its extra syllables onto the first note: readIpaLine may now drop IPA
  syllables before the first note or after the last. JSON-LD composer/lyricist were the raw anthems.py text with years
  ("Calixa Lavallée (1880)"): `agents_ld()` uses rights.py's credit names (Person list, Organization for a body,
  none for "an unknown composer"). Kuwait, Oman, Yemen are region "asia" in anthems.py (as Iraq): the home page files
  them under Asia, not Middle East.
- 2026-11-30: The voice pronounces from Wikipedia's sung IPA (user's call: copy what exists, keep rules only for
  regular spellings): `build/wiki_ipa.py` -> `build/ipa/<slug>.tsv`, 41 anthems, 579 of 889 lines. Wikimedia answers
  429 to quick requests: fetch slowly with backoff and cache (`build/.cache/wiki`). Wikitext traps: `{{!}}` is a
  literal pipe inside the IPA (protect it before splitting template arguments), `{{efn|...}}` nests templates (remove
  with brace counting), `{{music repeat|...}}` wraps lines; columns are only parallel once those are handled. Many
  tables have no romanisation column (Khmer, Burmese, Korean, Arabic): match the romanised lyric to the IPA read as
  Latin letters. Splitting IPA over the notes: dots and liaisons (‿) are the syllable breaks; adjacent vowels are one
  nucleus in a dotted transcription but only a falling diphthong in an undotted one (Maori "a.tu.a"), and always one
  in one-syllable-word languages (Vietnamese is undotted); a "non-syllabic" ɐ̯ after a consonant is a syllable
  (German "ˈbʁyːdɐ̯lɪç"); NFD splits ç into c + cedilla; plain p t k in IPA are unaspirated. Word-count alignment broke
  on liaisons that join words ("du‿i.pi.ɾɐ̃.ɡɐ‿az"): a dynamic programme over notes (1 syllable, 2 merged, or none
  = read by spelling) scored by letters fixed it, plus a letter-guided consonant split between notes. A gate drops
  IPA whose syllable count cannot fit the line (wrong matches: South Africa's English/Afrikaans lines). The voice was
  too loud (user): -10 dB default (about -22 LUFS) and a volume slider; the orchestra no longer steps back.

- 2026-11-29: Vocal: CHIMERA (Rust physical voice model, MIT) sings every anthem in the browser. Its own lyric
  front ends re-syllabify words (and English pads with "~" melismas), so read whole words and share the phonemes
  over the score's syllables yourself; toneless pinyin reads as English unless a tone number is added. Most
  anthems' words are romanised, so ~35 spelling-rule tables (g2p.mjs) cover them; review with `--show all`: watch
  vowels split by a consonant on one note (two syllables the lyrics put on one note), the German vocalised r, French
  silent endings, doubled letters. Sync: never anchor the voice on spessasynth's main-thread `currentTime` (stale
  for a few frames after a seek, then only fixed when 50 ms off; the voice was 90-160 ms late): anchor both
  worklets in the same task (voice 12-39 ms early vs the sequencer, measured with a forced-sync reference).
  `withVoice()` was checked on all 1,148 score files: the Voice staff's timemap onsets equal the melody page's.
  Test audio headless with an AnalyserNode on the voice's AudioWorkletNode (wrap the constructor in an init script)
  and a wrapper module around spessasynth.js to reach the Sequencer.

- 2026-11-24: Six anthems added (Indonesia, Russia, Myanmar, South Sudan, Iraq, Israel; 59 in all, 1,024 pages):
  `build.py --only` for a NEW country failed copying its MIDI (no `docs/<country>/` yet): build_one now makes the
  folder. New WORDS tables: id, ru, he, my (Iraq uses ar; South Sudan is English). The FAQ's "How does X compare
  with the other anthems here?" was removed (the user's call: it changed every page whenever an anthem was added).
  The id-only `.mei.xml` churn also rewrites `#id` references (`plist`, `startid`): normalise those too, or no file
  looks unchanged; all 1,062 existing files then restored. A full build re-renders every share PNG: restore them.
  `build/add.py` + the add-anthem skill make the whole addition one command.
- 2026-11-24: The player repeats by default: on spessasynth's `songEnded`, `ended()` in score.js plays again from
  0 while `repeat` is on; the Repeat button (`.pl-repeat`, next to Follow, styled the same) turns it off and the
  choice is stored (`am-repeat`). Shipped without a rebuild by adding the button to every page and swapping `?v=`.
- 2026-11-23: AdSense auto ads (side rail, anchor) carry inline `!important` styles that no print style sheet hides,
  and one landed on a PDF: score.js now writes the A4 pages into a frame of their own (`#pdfFrame`, `PDF_CSS`) and
  prints that frame, always black on white. The screen score follows the theme: `--paper`, `--score-ink`,
  `--score-play`, `--score-band` in site.css (night default, `body.light` for day); Verovio's black (`color="black"`
  on the inner svg, `fill="#000000"` glyphs) is overridden in CSS. Home: search under the top ad; a banner
  (`.ad-cell`, Display 2) after each region but the last, inside its grid: `fitRegionAds()` in site.js spans it over
  the last row's empty cells (2+), else a row of its own, before the ads are filled. With no anthem-orchestra
  checkout, an asset-only change is shipped by swapping the `?v=` hashes in every page (what a rebuild would do).
- 2026-11-23: "More national anthems" ships 12 cards; `fitMore()` in site.js shows whole rows only, round(8 / columns)
  rows (7 columns: 7, 3 columns: 9, 4: 8), again on resize. Page JS must sit above site.js's off-domain ad-preview
  `return`, or it never runs in local tests. `.an-card[hidden]` needs its own `display: none` (the card is flex).
- 2026-11-23: The screen score is one continuous system (`breaks: 'none'`, `adjustPageWidth`) in a sideways
  scroller; Verovio's `svgViewBox` SVG has no width/height, so score.js sets them from the viewBox (1 unit = 1 px).
  The pinned names are a copy of the SVG (ids stripped, so `getElementById` still finds the real notes) cut where the
  first measure's staff lines start; single-staff pages have no label and pin nothing. Playback scrolls the line
  sideways (`keepInLine`). Footer is only "Made in Australia ..." with the Australian flag and Indonesian badge (as
  on tool.adjiebrotots.com); the licences live in the FAQ. Prose and home title run the full width.
- 2026-11-23: PDF footer over the notes: Verovio's auto page breaks can overfill an A4 page (India's full score
  page 6 ran past the paper), and `a4_pages()` let the content reach into the bottom margin. Now print uses
  `adjustPageHeight` (the SVG is as tall as its music), `a4_pages()` fits content plus both margins inside A4, the
  bottom margin is 14 mm, and score.js draws each page from the top with `preserveAspectRatio="xMidYMin meet"`, so an
  overfilled page is scaled down rather than cut or run under the footer. Test with `page.pdf()` + `pdftoppm`.
- 2026-11-23: The sample credits (simple and standard) live in the FAQ answer `#credit`; the download card's note only
  links there. Names come from `composer()` / `lyricist()` in rights.py (anthems.py's music and words text with
  years stripped, `COMPOSER` / `LYRICIST` where it does not read as a name). "More national anthems" is a random
  8 per page, seeded by the page URL (stable across rebuilds). No ads between the about sections and the FAQ.
  site.css, site.js and score.js load as `?v=<content hash>` (`v()` in pages.py): a CSS change once sat behind
  readers' caches. Nav is Home + About.

- 2026-11-23: Licence per anthem (the user's rule): a public-domain melody makes the arrangement CC BY-SA 4.0; a
  melody still in copyright (composer died under 70 years ago, or a state or body holds it, like ASEAN) belongs to
  its owner, used as they permit, and the arrangement asks only for credit (CC BY 4.0). `build/rights.py` holds
  status, owner (None = "its rights holders in <country>") and the tune's year per slug; a new anthem needs a row.
  The FAQ answers real questions (licence and credit, who wrote it, what inspired the orchestration, how it ranks
  among the site's anthems), not "can I play the MIDI". Nav was Home + About me (now About); no watermark talk in page copy.

- 2026-11-23: Rebuilt after the music audit of anthem-orchestra (every arrangement made playable by a symphony
  orchestra and its voicing cleaned: `output/orchestra/AUDIT.md` there): 53 MIDIs, 53 chorus cuts, 356 scores
  changed; `check.py notes` 98,250 notes, 0 mismatches; `check.py site` ok. `build.py` copies a MIDI and then stops
  at its missing loudness, so for a batch of new MIDIs copy them over the old `docs/<country>/*-orchestra.mid` first
  and run `synth.mjs` once (SoundFont: a shallow clone of the public adjiebrotot/orchestra, real file, no LFS). The
  id-only `.mei.xml` rewrites also differ in a generation timestamp: compare with ids and `YYYY-MM-DDT...` stripped
  before `git checkout` (706 of 1,062 were unchanged).

- 2026-11-22: Flags beside country names (home and "more anthems" cards, the country page title, the melody and
  instrument leads) are SVG files, never emoji (Windows draws flag emoji as two letters). Wikimedia answers 429 to
  this container, so they come from the flag-icons npm package (`npm pack flag-icons@7.5.0`, `flags/4x3/`: drawn
  from the Wikipedia SVGs, and it has ASEAN and EU). A new country needs a `FLAGS` row and its file (`check.py site`
  fails without). A rebuild rewrites every `.mei.xml` with new random Verovio ids only: `git checkout -- '*.mei.xml'`
  when the notes did not change.

- 2026-11-22: The score moved from WebP page images (a watermark across the notes, no way to follow playback) to
  Verovio in the browser: the build ships compact MEI (`getMEI({removeIds})` + whitespace closed up: the full score
  is 200 KB, 9 KB gzipped; `.mei.xml` so GitHub Pages gzips it) and the page lays it out per screen width. Verovio
  drops MusicXML credit font sizes, so the title and subtitle collided: build.py writes the MEI `pgHead` itself
  (x-large title, `lb`, small subtitle; part left and arranger right on a line of their own).
- 2026-11-22: Verovio turns one part's key change into a score-wide `scoreDef`, giving percussion staves a key
  signature: `pitched_key_changes()` rewrites it as staffDefs of the pitched staves. A full score's first page (every
  staff) was taller than A4 at scale 28 (the bottom staves fell off the page and under the footer): `a4_pages()`
  closes up `spacingStaff` until every page fits and passes it to the PDF button (`data-print`).
- 2026-11-22: Sound: play the MIDI in the browser, not a rendered recording (the user's call: rendering 53 anthems
  with the music skill took 2 min and 2-5 GB of cache each and filled the disk; 75 MB of audio to store). spessasynth
  with the orchestra app's SoundFont split per preset: 20 presets, 13 MB, a page loads its own (5-9 MB) on the first
  play and the browser caches them across anthems. The export MIDI starts at beat 0 and its tempo map (rubato ramps
  included) syncs sequencer and score. Raw synth output is quiet (-27 to -32 LUFS): synth.mjs renders each MIDI in
  Node with spessasynth_core and BS.1770-measures it; the page gains it to -16 LUFS into a limiter.
- 2026-11-22: spessasynth reports a new channel's settings before the channel (the second MIDI port, parts 17+):
  score.js skips reports for channels the page does not have yet, else every one throws. A part on port 1 is synth
  channel 16 + its channel. When testing a part's level, measure over several seconds: long notes leave gaps.
- 2026-11-22: Clicks rarely hit a note's glyphs (the SVG between head and stem is transparent): the player picks the
  nearest notehead within 30 px. The cursor is a band BEHIND the notes (the SVG has no background), so the red notes
  stay visible. Lyrics at phone width collided until `lyricSize` 3.6 and `spacingLinear` 0.35.

- 2026-11-22: Stored PDFs were 71 of 170 MB: the PDF is now made in the browser from the page images through the
  print pipeline (mdtopdf's approach; no PDF library, no extra files), so `docs/` is 100 MB and a rebuild changes
  PDFs and pages together. Test it headless: stub `window.print`, click the button, then `page.emulateMedia('print')`
  and `page.pdf({preferCSSPageSize: true})` (A4, one page per image, watermark aligned with the image's own).

- 2026-11-22: DESCRIPTIONS.md names a piece without "the" ("Philippines", "UAE") while anthems.py writes "the
  Philippines": match the overview row on the plain name, or the facts go blank and an anthem with no key signature
  in its source (UAE) falls back to C (it was engraved in C for F). Full build: 53 anthems, 858 pages, 1,062 PDFs,
  170 MB, about 25 minutes.

- 2026-11-22: Engrave from `song.json`, not the exported MIDI: the export is humanised (onsets off the grid), while
  song.json has every onset on the beat grid with articulation-shortened lengths (a half note lasts 1.9 beats):
  join an end to the next onset when the gap is under 0.2 beat or 16 %, then snap to the 32nd or triplet grid.
- 2026-11-22: Verovio does not beam MusicXML by itself: write `<beam>` per beat (levels for 16ths/32nds, hooks).
  Rolls (6+ strokes of one pitch at <= 0.26 beat) become one tremolo note; a long last stroke is its own note.
  Harp, piano and timpani notes ring over the next onsets: cut them at the next onset (one voice of chords).
- 2026-11-22: Verovio's `renderToMIDI` plays a tremolo as repeated strokes and unpitched notes at their display
  position: the note check accepts strokes inside a roll and compares drum onsets only. 98,606 notes, 0 mismatches.
- 2026-11-22: Key changes come from `analysis.json` `key_signatures` (source bars): the i-th note of
  `analysis.melody.notes` is the i-th note of `guide.json`, which maps a source barline to the arrangement bar.
- 2026-11-22: A build module named `site.py` clashes with Python's `site`: it is `sitefiles.py`.
