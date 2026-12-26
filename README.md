# Anthem Madness by adjiebrotot

Free sheet music (PDF) and MIDI of national anthems in full orchestral arrangements, at
[anthem.adjiebrotots.com](https://anthem.adjiebrotots.com/). Each score is drawn in the browser and plays along with a
recording of the orchestra, the notes lighting up as they sound. Turn on Vocal and a synthesized voice
([CHIMERA](https://github.com/jamesondh/chimera-vocal-synth), MIT) sings the melody and its words with the orchestra,
the words shown under a Voice staff. The menu beside it has a second singer, [CHiAKi](https://chiaki.ch/en/character/chiaki)
(a neural voice, DiffSinger), which also runs entirely in the browser: 112 MB the first time, then kept there.
Vocal: CHiAKi (DiffSinger), voicebank version 1.8.3, [terms of use](https://chiaki.ch/en/character/chiaki#chiaki-terms).
Learn how vocals are generated using Chimera and Chiaki in [here ↗](https://anthem.adjiebrotots.com/chiaki-chimera-vocal-generator/)

- `docs/` is the published site (GitHub Pages: branch `main`, folder `/docs`, custom domain anthem.adjiebrotots.com).
- `build/` generates it from an [anthem-orchestra](https://github.com/adjiebrotot/anthem-orchestra) checkout.
  How to rebuild and add anthems: [CLAUDE.md](CLAUDE.md).
