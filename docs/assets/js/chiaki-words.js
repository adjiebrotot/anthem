/* Anthem Madness: how CHiAKi (chiaki.js) says the words. The site's syllables are in IPA (build/vocal.mjs); the
   voicebank knows its own sounds, one set per language ("de/ch", "ja/r" ...). This turns a syllable into those sounds.
   A language the voicebank was recorded in uses its own set (BASE), any other the nearest one, and a sound that set does
   not have is borrowed from a language that has it (ANY). build/check-g2p.mjs checks that no sound of any anthem's words
   is left out. No DOM here: Node runs it too. */

/* the sounds every language can fall back on: IPA to the voicebank's symbols (more than one: sung one after the other) */
var ANY = {
  // consonants
  p: 'es/p', b: 'es/b', t: 'es/t', d: 'es/d', k: 'es/k', g: 'es/g', q: 'es/k', 'ɢ': 'es/g', 'ʔ': 'cl', '’': '', 'ʕ': 'ar/e',
  'ʈ': 'id/t', 'ɖ': 'id/d', c: 'ru/kj', 'ɟ': 'ru/gj',
  m: 'es/m', 'ɱ': 'es/m', n: 'es/n', 'ɳ': 'es/n', 'ɴ': 'ja/N', 'ŋ': 'en/ng', 'ɲ': 'it/gn',
  f: 'es/f', v: 'fr/v', s: 'es/s', z: 'fr/z', 'ʃ': 'it/sh', 'ʒ': 'fr/j', 'ʂ': 'ru/sh', 'ʐ': 'ru/zh', 'ɕ': 'ja/sh', 'ʑ': 'pl/Z',
  'ç': 'de/ch', 'ʝ': 'es/y', x: 'id/x', 'ɣ': 'ar/gh', 'χ': 'de/xh', 'ʁ': 'fr/r', 'ʀ': 'fr/r', h: 'ja/h', 'ɦ': 'ja/h', 'ħ': 'ar/h',
  'θ': 'en/th', 'ð': 'en/dh', 'β': 'es/B', 'ɸ': 'ja/f', 'ʋ': 'es/B', 'ɬ': 'en/th', 'ɮ': 'es/l',
  l: 'es/l', 'ɫ': 'ru/l', 'ɭ': 'es/l', 'ʎ': 'it/gl', r: 'es/rr', 'ɾ': 'es/r', 'ɹ': 'en/r', 'ɻ': 'zh/r',
  j: 'es/y', w: 'es/w', 'ɥ': 'fr/uy', 'ɰ': 'es/G',
  'ˢ': '', ts: 'it/ts', dz: 'it/dz', 'tʃ': 'it/ch', 'dʒ': 'it/j', 'tɕ': 'ja/ch', 'dʑ': 'ja/j', 'tʂ': 'zh/zh', 'dʐ': 'pl/dX', pf: 'de/pf',
  // vowels
  i: 'es/i', y: 'fr/uh', 'ɨ': 'ru/y', 'ɯ': 'ko/eu', u: 'es/u', 'ɪ': 'en/ih', 'ʊ': 'en/uh', e: 'es/e', 'ø': 'fr/oe', 'ɤ': 'zh/e',
  o: 'es/o', 'ə': 'id/ax', 'ɛ': 'it/ee', 'œ': 'fr/oe', 'ɜ': 'en/ah', 'ʌ': 'ko/eo', 'ɔ': 'it/oo', 'æ': 'en/ae', 'ɐ': 'es/a', a: 'es/a',
  'ɑ': 'es/a', 'ɒ': 'en/ao', 'ɚ': 'en/er', 'ɝ': 'en/er', 'ʅ': 'zh/ir', 'ɿ': 'zh/iz',
  'a~': 'pt/an', 'ɐ~': 'pt/an', 'ɑ~': 'fr/en', 'ɛ~': 'fr/in', 'œ~': 'fr/in', 'e~': 'pt/en', 'i~': 'pt/in', 'o~': 'pt/on', 'ɔ~': 'fr/on',
  'u~': 'pt/un', 'ʌ~': 'pt/an', 'ə~': 'pt/an'
};
// with a mark: ʰ aspirated, ʲ soft, ʱ breathy
Object.assign(ANY, {
  'pʰ': 'th/p', 'tʰ': 'th/t', 'kʰ': 'th/k', 'qʰ': 'th/k', 'ʈʰ': 'th/t', 'tʃʰ': 'zh/q', 'tɕʰ': 'zh/q', 'tʂʰ': 'zh/ch', 'tsʰ': 'zh/c', 'cʰ': 'ru/kj',
  'sʰ': 'es/s', 'bʱ': 'es/b ja/h', 'dʱ': 'es/d ja/h', 'gʱ': 'es/g ja/h', 'ɖʱ': 'es/d ja/h',
  'bʲ': 'ru/bj', 'dʲ': 'ru/dj', 'fʲ': 'ru/fj', 'gʲ': 'ru/gj', 'kʲ': 'ru/kj', 'lʲ': 'ru/lj', 'mʲ': 'ru/mj', 'nʲ': 'ru/nj', 'pʲ': 'ru/pj',
  'rʲ': 'ru/rj', 'ɾʲ': 'ru/rj', 'sʲ': 'ru/sj', 'tʲ': 'ru/tj', 'vʲ': 'ru/vj', 'xʲ': 'ru/hj', 'zʲ': 'ru/zj', 'ɮʲ': 'ru/lj', 'tsʲ': 'ru/cj',
  'ʃʲ': 'ja/sh', 'tʃʲ': 'ja/ch', 'tɕʲ': 'ja/ch'
});

var SLAVIC = { p: 'ru/p', b: 'ru/b', t: 'ru/t', d: 'ru/d', k: 'ru/k', g: 'ru/g', m: 'ru/m', n: 'ru/n', f: 'ru/f', v: 'ru/v', 'ʋ': 'ru/v',
  s: 'ru/s', z: 'ru/z', 'ʃ': 'ru/sh', 'ʂ': 'ru/sh', 'ʒ': 'ru/zh', 'ʐ': 'ru/zh', x: 'ru/h', 'ɣ': 'ru/gh', 'ɦ': 'ru/gh', l: 'ru/l', 'ɫ': 'ru/l',
  r: 'ru/r', 'ɾ': 'ru/r', j: 'ru/j', ts: 'ru/c', 'tʃ': 'ru/ch', 'tɕ': 'ru/ch', 'ɕ': 'ru/shj', 'ɲ': 'ru/nj', 'ʎ': 'ru/lj', w: 'es/w',
  i: 'ru/i', 'ɨ': 'ru/y', u: 'ru/u', 'ʊ': 'ru/u', o: 'ru/o', 'ɔ': 'ru/o', e: 'ru/e', 'ɛ': 'ru/e', a: 'ru/a', 'ɑ': 'ru/a', 'ɐ': 'ru/A', 'ə': 'ru/A', 'ɪ': 'ru/E' };
var LATIN = { p: 'it/p', b: 'it/b', t: 'it/t', d: 'it/d', k: 'it/k', g: 'it/g', m: 'it/m', n: 'it/n', f: 'it/f', v: 'it/v', s: 'it/s', z: 'it/z',
  l: 'it/l', r: 'it/r', 'ɾ': 'it/r', j: 'it/y', w: 'it/w', a: 'it/a', 'ɑ': 'it/a', e: 'it/e', 'ɛ': 'it/ee', i: 'it/i', o: 'it/o', 'ɔ': 'it/oo',
  u: 'it/u', h: 'it/h', 'ʃ': 'it/sh', 'tʃ': 'it/ch', 'dʒ': 'it/j' };
var MALAY = { p: 'id/p', b: 'id/b', t: 'id/t', d: 'id/d', k: 'id/k', g: 'id/g', m: 'id/m', n: 'id/n', 'ŋ': 'id/ng', 'ɲ': 'id/ny', f: 'id/f',
  s: 'id/s', z: 'id/z', 'ʃ': 'id/sh', h: 'id/h', 'ɦ': 'id/h', x: 'id/x', l: 'id/l', r: 'id/r', 'ɾ': 'id/r', j: 'id/j', w: 'id/w', 'tʃ': 'id/ch',
  'dʒ': 'id/dj', a: 'id/a', 'ɐ': 'id/a', 'ɑ': 'id/a', e: 'id/e', 'ɛ': 'id/e', 'ə': 'id/ax', i: 'id/i', 'ɪ': 'id/i', o: 'id/o', 'ɔ': 'id/o', u: 'id/u', 'ʊ': 'id/u' };
// Hindi, Bengali, Urdu, Nepali, Sinhala: the plain stops and vowels of Malay, the dental and breathy ones as near as it gets
var INDIC = Object.assign({}, MALAY, { v: 'es/B', 'ʋ': 'es/B', 'ə': 'en/ah', 'ʌ': 'en/ah', 'ɔ': 'it/oo', 'ɪ': 'en/ih', 'ʊ': 'en/uh', 'æ': 'en/ae', 'ɛ': 'it/ee',
  'bʱ': 'id/b id/h', 'dʱ': 'id/d id/h', 'gʱ': 'id/g id/h', 'tʃʰ': 'th/ch' });
var GERMAN = { p: 'de/p', b: 'de/b', t: 'de/t', d: 'de/d', k: 'de/k', g: 'de/g', m: 'de/m', 'ɱ': 'de/m', n: 'de/n', 'ŋ': 'de/ng', f: 'de/f', v: 'de/v',
  'ʋ': 'de/v', s: 'de/s', z: 'de/z', 'ʃ': 'de/sh', 'ʒ': 'de/zh', 'ç': 'de/ch', x: 'de/xh', 'χ': 'de/xh', h: 'de/h', 'ɦ': 'de/h', l: 'de/l', r: 'de/rr',
  'ɾ': 'de/rr', 'ʁ': 'de/r', j: 'de/j', ts: 'de/ts', 'tʃ': 'de/tsh', pf: 'de/pf', 'ð': 'de/dh', 'θ': 'de/th',
  a: 'de/a', 'ɑ': 'de/a', e: 'de/eh', 'ɛ': 'de/e', 'æ': 'de/e', i: 'de/ih', 'ɪ': 'de/i', o: 'de/oh', 'ɔ': 'de/o', u: 'de/uh', 'ʊ': 'de/u',
  y: 'de/ue', 'ʏ': 'de/ueh', 'ø': 'de/oeh', 'œ': 'de/oe', 'ə': 'de/ex', 'ɐ': 'de/er', 'aɪ': 'de/ei', 'aʊ': 'de/au', 'ɔɪ': 'de/eu' };
var AFRICAN = Object.assign({}, MALAY, { p: 'sw/p', b: 'sw/b', t: 'sw/t', d: 'sw/d', k: 'sw/k', g: 'sw/g', m: 'sw/m', n: 'sw/n', 'ŋ': 'sw/ng', 'ɲ': 'sw/ny',
  f: 'sw/f', v: 'sw/v', s: 'sw/s', z: 'sw/z', 'ʃ': 'sw/sh', h: 'sw/h', l: 'sw/l', r: 'sw/r', 'ɾ': 'sw/r', j: 'sw/j', w: 'sw/w', 'tʃ': 'sw/ch',
  'dʒ': 'sw/dj', 'ɟ': 'sw/dj', 'θ': 'sw/th', 'ð': 'sw/dh', 'ɣ': 'sw/gh', x: 'sw/x', a: 'sw/a', 'ɑ': 'sw/a', e: 'sw/e', 'ɛ': 'sw/e', i: 'sw/i', 'ɪ': 'sw/i',
  o: 'sw/o', 'ɔ': 'sw/o', u: 'sw/u', 'ʊ': 'sw/u', 'ə': 'id/ax' });
var TURKIC = { p: 'id/p', 'pʰ': 'en/p', b: 'id/b', t: 'id/t', 'tʰ': 'en/t', d: 'id/d', k: 'id/k', 'kʰ': 'en/k', g: 'id/g', c: 'ru/kj', 'cʰ': 'ru/kj', m: 'id/m',
  n: 'id/n', f: 'id/f', v: 'de/v', s: 'id/s', z: 'id/z', 'ʃ': 'id/sh', 'ʒ': 'fr/j', h: 'id/h', 'ɦ': 'id/h', x: 'id/x', 'χ': 'de/xh', l: 'id/l', r: 'id/r', 'ɾ': 'es/r',
  j: 'id/j', w: 'id/w', 'tʃ': 'id/ch', 'dʒ': 'id/dj', 'ɯ': 'ko/eu', y: 'de/ue', 'ø': 'de/oeh', 'œ': 'de/oe', 'ə': 'id/ax', 'æ': 'fi/ae', a: 'id/a', 'ɑ': 'id/a',
  'ɐ': 'id/a', e: 'id/e', i: 'id/i', 'ɪ': 'en/ih', o: 'id/o', u: 'id/u', 'ʊ': 'en/uh', 'ɔ': 'it/oo', 'ɒ': 'it/oo' };

/* the languages: what differs from ANY */
var BASE = {
  en: { p: 'en/p', b: 'en/b', t: 'en/t', d: 'en/d', k: 'en/k', g: 'en/g', m: 'en/m', n: 'en/n', f: 'en/f', v: 'en/v', s: 'en/s', z: 'en/z', 'ʃ': 'en/sh',
    'ʒ': 'en/zh', h: 'hh', l: 'en/l', 'ɹ': 'en/r', r: 'en/r', 'ɾ': 'en/dx', j: 'en/y', w: 'en/w', 'tʃ': 'en/ch', 'dʒ': 'en/jh',
    // Final clusters in "its" and "friends" are two English consonants.
    ts: 'en/t en/s', dz: 'en/d en/z',
    i: 'en/iy', 'ɪ': 'en/ih', e: 'en/eh', 'ɛ': 'en/eh', 'æ': 'en/ae', a: 'en/aa', 'ɑ': 'en/aa', 'ɔ': 'en/ao', o: 'en/ao', 'ʊ': 'en/uh', u: 'en/uw',
    'ʌ': 'en/ah', 'ə': 'en/ax', 'eɪ': 'en/ey', 'aɪ': 'en/ay', 'aʊ': 'en/aw', 'oʊ': 'en/ow', 'ɔɪ': 'en/oy' },
  de: GERMAN,
  fr: { p: 'fr/p', b: 'fr/b', t: 'fr/t', d: 'fr/d', k: 'fr/k', g: 'fr/g', m: 'fr/m', n: 'fr/n', f: 'fr/f', s: 'fr/s', 'ʃ': 'fr/sh', 'ʁ': 'fr/r', 'ɣ': 'fr/r',
    l: 'fr/l', j: 'fr/y', w: 'fr/w', 'ɲ': 'fr/n fr/y', a: 'fr/ah', 'ɑ': 'fr/ah', e: 'fr/eh', 'ɛ': 'fr/ae', i: 'fr/ih', o: 'fr/oh', 'ɔ': 'fr/oo', u: 'fr/ou',
    'ə': 'fr/ee', 'ø': 'fr/ee', 'œ': 'fr/oe', 'a~': 'fr/en', 'o~': 'fr/on' },
  es: { 'ɣ': 'es/G', 'ʝ': 'es/y', 'ð': 'es/D', 'θ': 'es/T', x: 'es/h', 'ʎ': 'es/jh', 'ɲ': 'es/nJ', 'ŋ': 'es/N', 'tʃ': 'es/ch', 'ɛ': 'es/e', 'ɔ': 'es/o', 'ə': 'es/e',
    z: 'es/z', 'ɱ': 'es/m' },
  ca: Object.assign({}, LATIN, { 'ɾ': 'ca/r', r: 'ca/rr', 'ʒ': 'fr/j', 'ɲ': 'ca/ny' }),
  it: Object.assign({}, LATIN, { r: 'it/rr' }), la: LATIN,
  pt: { p: 'pt/p', b: 'pt/b', t: 'pt/t', d: 'pt/d', k: 'pt/k', g: 'pt/g', m: 'pt/m', n: 'pt/n', 'ɲ': 'pt/nh', f: 'pt/f', v: 'pt/v', s: 'pt/s', z: 'pt/z', 'ʃ': 'pt/sh',
    'ʒ': 'pt/j', 'ʁ': 'pt/rr', x: 'pt/rr', 'ɾ': 'pt/r', l: 'pt/l', 'ɫ': 'pt/w', 'ʎ': 'pt/lh', j: 'pt/y', w: 'pt/w', 'j~': 'pt/y', 'w~': 'pt/w', 'tʃ': 'pt/ch',
    'dʒ': 'pt/dj', a: 'pt/a', 'ɐ': 'pt/ax', e: 'pt/e', 'ɛ': 'pt/eh', i: 'pt/i', 'ɨ': 'pt/i', o: 'pt/o', 'ɔ': 'pt/oh', u: 'pt/u', 'ɛ~': 'pt/en', 'ɔ~': 'pt/on' },
  ro: Object.assign({}, LATIN, { 'ɨ': 'ru/y', 'ʒ': 'fr/j' }), pap: LATIN,
  ru: Object.assign({}, SLAVIC, { 'æ': 'ru/a', y: 'ru/u', 'ø': 'ru/o' }), be: SLAVIC,
  uk: Object.assign({}, SLAVIC, { 'ɪ': 'uk/y', 'ɐ': 'uk/a', 'ɦ': 'uk/gh' }),
  pl: Object.assign({}, SLAVIC, { p: 'pl/p', b: 'pl/b', t: 'pl/t', d: 'pl/d', k: 'pl/k', g: 'pl/g', m: 'pl/m', n: 'pl/n', 'ɲ': 'pl/N', f: 'pl/f', v: 'pl/w', w: 'pl/ll', s: 'pl/s',
    z: 'pl/z', 'ʂ': 'pl/sz', 'ʐ': 'pl/X', 'ɕ': 'pl/S', 'ʑ': 'pl/Z', x: 'pl/h', l: 'pl/l', r: 'pl/r', j: 'pl/j', ts: 'pl/c', dz: 'pl/dz', 'tʂ': 'pl/cz', 'dʐ': 'pl/dX',
    'tɕ': 'pl/C', 'dʑ': 'pl/dZ', 'ŋ': 'pl/ng', a: 'pl/a', e: 'pl/e', 'ɛ': 'pl/e', i: 'pl/i', o: 'pl/o', 'ɔ': 'pl/o', u: 'pl/u', 'ɨ': 'pl/y', 'ɔ~': 'pl/A', 'ɛ~': 'pl/E' }),
  hr: Object.assign({}, SLAVIC, { 'tʃ': 'hbs/ch', 'tɕ': 'pl/C', 'ə': 'hbs/ax', w: 'hbs/w' }),
  cs: Object.assign({}, SLAVIC, { 'tʃ': 'hbs/ch', l: 'es/l' }), hu: Object.assign({}, LATIN, { r: 'it/rr', 'ɒ': 'it/oo', 'ø': 'de/oeh', y: 'de/ue', 'ɟ': 'ru/dj', ts: 'it/ts' }),
  fi: { p: 'fi/p', t: 'fi/t', d: 'fi/d', k: 'fi/k', m: 'fi/m', n: 'fi/n', s: 'fi/s', l: 'fi/l', r: 'fi/rr', h: 'fi/h', 'ʋ': 'fi/v', j: 'fi/j', 'ŋ': 'fi/ng', a: 'fi/a', 'ɑ': 'fi/a',
    'æ': 'fi/ae', e: 'fi/e', i: 'fi/i', o: 'fi/o', u: 'fi/u', y: 'fi/y', 'ø': 'fi/oe' },
  nl: Object.assign({}, GERMAN, { x: 'de/xh', 'ɣ': 'de/xh', 'ɫ': 'en/l', w: 'es/w', 'ʌ': 'en/ah', 'ɥ': 'fr/uy' }),
  sv: Object.assign({}, GERMAN, { 'ɖ': 'de/d', 'ʈ': 'de/t', 'ɳ': 'de/n', 'ʂ': 'de/sh', 'ɕ': 'de/ch', 'æ': 'fi/ae' }),
  da: Object.assign({}, GERMAN, { 'ʌ': 'en/ah', 'ɒ': 'en/ao', 'ð': 'en/dh', 'ɐ': 'en/ah', 'æ': 'fi/ae' }),
  el: { 'θ': 'es/T', 'ð': 'es/D', x: 'es/h', 'ɣ': 'es/G', 'ʝ': 'es/y' },
  ar: { b: 'ar/b', t: 'ar/t', d: 'ar/d', k: 'ar/k', q: 'ar/q', f: 'ar/f', 'θ': 'ar/th', 'ð': 'ar/dh', s: 'ar/s', z: 'ar/z', 'ʃ': 'ar/sh', 'ʒ': 'ar/j', 'dʒ': 'ar/jh', x: 'ar/kh', 'χ': 'ar/kh',
    'ɣ': 'ar/gh', 'ħ': 'ar/h', h: 'ja/h', 'ʕ': 'ar/e', m: 'ar/m', n: 'ar/n', l: 'ar/l', 'ɫ': 'ar/l', r: 'ar/r', 'ɾ': 'ar/r', j: 'ar/y', w: 'ar/w', a: 'ar/a', 'æ': 'ar/a', 'ɑ': 'es/a',
    i: 'ar/ii', 'ɪ': 'ar/i', u: 'ar/uu', 'ʊ': 'ar/u' },
  he: { x: 'de/xh', 'χ': 'de/xh', 'ʁ': 'de/r', r: 'de/r' }, fa: { 'ɢ': 'ar/q', 'ʁ': 'ar/gh', 'χ': 'ar/kh', 'æ': 'en/ae', 'ɑ': 'en/ao', 'pʰ': 'en/p', 'tʰ': 'en/t', 'kʰ': 'en/k', 'tʃʰ': 'en/ch', v: 'fr/v', 'ʋ': 'fr/v' },
  ps: { 'χ': 'ar/kh', q: 'ar/q', x: 'ar/kh' }, ur: Object.assign({}, INDIC, { q: 'ar/q', x: 'ar/kh' }), hi: INDIC, bn: INDIC, ne: INDIC, si: INDIC,
  tr: TURKIC, az: TURKIC, uz: Object.assign({}, TURKIC, { q: 'ar/q', 'ʁ': 'ar/gh', 'ʋ': 'id/w', v: 'id/w' }),
  kk: Object.assign({}, TURKIC, { q: 'ar/q', 'qʰ': 'ar/q', 'ʁ': 'ar/gh', 'ɣ': 'ar/gh', 'ɫ': 'ru/l' }), mn: Object.assign({}, SLAVIC, { q: 'ar/q', 'ɢ': 'es/g', 'ʊ': 'en/uh', 'ɔ': 'it/oo', 'ə': 'en/ax' }),
  // Malay shares phone IDs with Indonesian, but the networks also condition on a separate language ID.
  id: MALAY, ms: Object.fromEntries(Object.entries(MALAY).map(([ipa, p]) => [ipa, p.replace('id/', 'ms/')])),
  fil: Object.assign({}, MALAY, { v: 'es/B' }), mg: Object.assign({}, MALAY, { v: 'fr/v' }), my: Object.assign({}, MALAY, { 'ɴ': 'en/ng', c: 'th/j', 'cʰ': 'th/ch' }),
  mi: { p: 'mi/p', t: 'mi/t', k: 'mi/k', m: 'mi/m', n: 'mi/n', 'ŋ': 'mi/ng', h: 'mi/h', w: 'mi/w', 'ɸ': 'mi/f', 'ɾ': 'mi/r', a: 'mi/a', 'ɑ': 'mi/a', e: 'mi/e', i: 'mi/i', o: 'mi/o', u: 'mi/u' },
  sw: AFRICAN, sn: AFRICAN, ny: AFRICAN, zu: Object.assign({}, AFRICAN, { 'ɹ': 'en/r', 'ʀ': 'fr/r' }), so: Object.assign({}, AFRICAN, { q: 'ar/q' }), am: { 'ə': 'en/ax' },
  ja: { p: 'ja/p', b: 'ja/b', t: 'ja/t', d: 'ja/d', k: 'ja/k', g: 'ja/g', m: 'ja/m', n: 'ja/n', s: 'ja/s', z: 'ja/z', 'ɾ': 'ja/r', j: 'ja/y', w: 'ja/w', a: 'ja/a', e: 'ja/e', i: 'ja/i', o: 'ja/o', 'ɯ': 'ja/u', u: 'ja/u' },
  ko: { p: 'ko/b', b: 'ko/b', t: 'ko/d', d: 'ko/d', k: 'ko/g', g: 'ko/g', 'pʰ': 'ko/p', 'tʰ': 'ko/t', 'kʰ': 'ko/k', 'tɕ': 'ko/j', 'dʑ': 'ko/j', 'dʒ': 'ko/j', ts: 'ko/j', 'tɕʰ': 'ko/ch', 'tsʰ': 'ko/ch', 'tʃ': 'ko/ch',
    'β': 'ko/b', 'ɸ': 'ko/h', 'ʎ': 'ko/r', 'ɲ': 'ko/n', 'ɰ': '', s: 'ko/s', 'sʰ': 'ko/s', h: 'ko/h', 'ɦ': 'ko/h', m: 'ko/m', n: 'ko/n', 'ɾ': 'ko/r', 'ɭ': 'ko/r', j: 'ko/y', w: 'ko/w', a: 'ko/a', 'ʌ': 'ko/eo', 'ɔ': 'ko/eo', e: 'ko/e', 'ɛ': 'ko/e',
    i: 'ko/i', o: 'ko/o', u: 'ko/u', 'ʊ': 'ko/u', 'ɯ': 'ko/eu' },
  th: { p: 'th/pp', t: 'th/tt', k: 'th/kk', b: 'th/b', d: 'th/d', m: 'th/m', n: 'th/n', 'ŋ': 'th/ng', f: 'th/f', s: 'th/s', h: 'th/h', 'tɕ': 'th/j', 'tɕʰ': 'th/ch', l: 'th/l', r: 'th/r', j: 'th/y', w: 'th/w', 'ɰ': 'th/w',
    a: 'th/a', e: 'th/e', 'ɛ': 'th/A', i: 'th/i', o: 'th/o', 'ɔ': 'th/O', u: 'th/u', 'ɯ': 'th/U', 'ɤ': 'th/E', 'ə': 'th/E', ia: 'th/ia', ua: 'th/ua', 'uə': 'th/ua' },
  vi: { p: 'id/p', b: 'ja/b', t: 'th/tt', 'tʰ': 'zh/t', d: 'ja/d', k: 'ja/k', 'tɕ': 'zh/j', x: 'ru/h', 'ɣ': 'es/G', h: 'hh', 'ŋ': 'en/ng', 'ɲ': 'it/gn', s: 'en/s', z: 'en/z', v: 'en/v', l: 'en/l', m: 'ja/m',
    n: 'ja/n', w: 'ja/w', j: 'ja/y', a: 'ja/a', e: 'ja/e', 'ɛ': 'en/eh', i: 'ja/i', o: 'ja/o', 'ɔ': 'en/ao', u: 'ja/u', 'ʊ': 'en/uh', 'ɯ': 'ko/eu', 'ɤ': 'en/ax', 'ə': 'en/ax', 'ɨ': 'ko/eu', 'iɛ': 'ja/i en/ax' },
  km: { p: 'th/pp', t: 'th/tt', k: 'th/kk', c: 'th/j', 'ʋ': 'es/B' }, cy: { l: 'en/l', 'θ': 'en/th', 'ð': 'en/dh', h: 'hh', 'ɨ': 'en/ih', 'ɬ': 'en/th en/l' }, ga: { x: 'de/xh', 'ə': 'en/ax' }
};
BASE['pt-PT'] = Object.assign({}, BASE.pt, { 'ɫ': 'ru/l', 'ɨ': 'fr/ee', 'ʁ': 'fr/r', r: 'es/rr' });
BASE['ko-MR'] = BASE['ko-RR'] = BASE.ko;
BASE.st = Object.assign({}, BASE.zu, { 'ɦ': 'sw/h' });
BASE.af = GERMAN;
BASE.sr = Object.assign({}, BASE.hr); BASE.nb = BASE.sv; BASE.lo = Object.assign({}, BASE.th, { k: 'th/kk' });
BASE.zh = {};      // read by its pinyin

// the last consonant of a syllable, where a language has sounds of its own for it (unreleased stops, final nasals)
var FINAL = {
  ko: { p: 'ko/P', t: 'ko/T', k: 'ko/K', n: 'ko/N', m: 'ko/M', 'ŋ': 'ko/NG', l: 'ko/L', 'ɭ': 'ko/L', 'ɾ': 'ko/L', 'ʎ': 'ko/L', 'ɲ': 'ko/N' },
  th: { p: 'th/B', t: 'th/D', k: 'th/K', j: 'th/Y', w: 'th/W', 'ʔ': '' },
  km: { p: 'th/B', t: 'th/D', k: 'th/K', c: 'th/D', 'ʔ': '', j: 'th/Y', w: 'th/W' }, my: { 'ʔ': 'th/K', 'ɴ': 'en/ng', j: 'th/Y' },
  vi: { p: 'th/B', t: 'th/D', k: 'th/K', 'ʔ': 'th/K' }, ja: { n: 'ja/N', 'ɴ': 'ja/N' }, es: { j: 'es/I', w: 'es/U', n: 'es/n' }
};
FINAL['ko-MR'] = FINAL['ko-RR'] = FINAL.ko;
FINAL.lo = FINAL.th;

var SHORT = { 'ɪ': 'i', 'ʊ': 'u' };          // the closing half of a diphthong, where a language has no such vowel of its own
function clean(s) { return s.normalize('NFD').replace(/[\u0300-\u036f\u02d0\u02d1]/g, function (c) { return c === '\u0327' ? c : ''; }).normalize('NFC'); }
var AFFRICATE = { 'tɕ': 1, 'tʃ': 1, ts: 1, 'dʒ': 1, 'dʑ': 1, dz: 1, 'tʂ': 1, 'dʐ': 1, pf: 1 };

/* one IPA sound in a language: its symbols, or null when nothing is known for it */
function look(lang, ipa, marks, final) {
  var maps = [(final && FINAL[lang]) || {}, BASE[lang] || {}, ANY];
  var tries = marks ? [ipa + marks, ipa] : [ipa];
  for (var t = 0; t < tries.length; t++) {
    for (var m = 0; m < maps.length; m++) {
      if (Object.prototype.hasOwnProperty.call(maps[m], tries[t])) return maps[m][tries[t]].split(' ').filter(Boolean);
    }
  }
  return null;
}
function consonants(lang, list, final, missed) {
  var out = [], i, seq = [];
  // "t" + "ʃ" on their own are one sound
  (list || []).forEach(function (c) {
    var p = seq[seq.length - 1], ipa = clean(c.ipa);
    if (p && !p.marks && AFFRICATE[p.ipa + ipa]) { p.ipa += ipa; p.marks = c.aspirated ? 'ʰ' : ''; return; }
    seq.push({ ipa: ipa, marks: c.palatalized ? 'ʲ' : c.breathy ? 'ʱ' : c.aspirated ? 'ʰ' : c.nasalized ? '~' : '' });
  });
  for (i = 0; i < seq.length; i++) {
    var s = look(lang, seq[i].ipa, seq[i].marks, final && i === seq.length - 1);
    if (s) out = out.concat(s);
    else missed.push(seq[i].ipa + seq[i].marks);
  }
  return out;
}
/* a vowel: {before, vowel, after}: gliding vowels that the voicebank has no single sound for are sung as a glide and the
   vowel that is held (wa, ye, ai): only the held one takes the note's length */
function nucleus(lang, n, missed) {
  var ipa = clean(n.ipa), marks = n.nasalized ? '~' : '';
  var one = look(lang, ipa, marks);
  if (one) return { before: one.slice(0, -1), vowel: one[one.length - 1], after: [] };
  var parts = Array.from(ipa.replace(/[^\p{L}]/gu, ''));
  if (parts.length < 2) { missed.push(ipa + marks); return { before: [], vowel: look(lang, 'a')[0], after: [] }; }
  // which of the parts is held: the most open
  var OPEN = { a: 5, 'ɑ': 5, 'æ': 5, 'ɐ': 5, 'ɔ': 4, 'ɛ': 4, 'ə': 2.5, 'ɤ': 3.5, 'ʌ': 4, o: 3, e: 3 }, best = 0;
  parts.forEach(function (p, i) { if ((OPEN[p] || 1) > (OPEN[parts[best]] || 1)) best = i; });
  if (parts.length === 2 && !OPEN[parts[0]] && !OPEN[parts[1]]) best = 0;    // iu, ui: the first
  var GLIDE = { i: 'j', 'ɪ': 'j', u: 'w', 'ʊ': 'w', y: 'ɥ' };
  var before = [], after = [];
  parts.forEach(function (p, i) {
    if (i < best) before = before.concat(look(lang, GLIDE[p] || p, '') || []);
    if (i > best) {
      var own = BASE[lang] || {};
      after = after.concat(look(lang, own[p] ? p : SHORT[p] || p, '') || []);
    }
  });
  var held = look(lang, parts[best], marks) || look(lang, parts[best], '');
  if (!held) { missed.push(ipa); held = look(lang, 'a'); }
  return { before: before, vowel: held[held.length - 1], after: after };
}

/* Sounds that go together: a Slavic consonant and the "y" after it (or before "i") are one soft consonant, an African "n"
   is made where the "g" after it is */
var SOFT = { ru: 1, be: 1, uk: 1, pl: 1 }, HARD_ONLY = /^ru\/(c|ch|sh|zh|shj|j)$/;
function join(lang, on, vowel) {
  var slavic = BASE[lang] && (SOFT[lang] || /^(hr|sr|cs)$/.test(lang)), out = [];
  for (var i = 0; i < on.length; i++) {
    var s = on[i], next = on[i + 1];
    if (slavic && /^ru\/[a-z]+$/.test(s) && !HARD_ONLY.test(s)) {
      var soft = /j$/.test(s), all = SOFT[lang] || /^ru\/[ln]$/.test(s);
      if (/^(ru|pl)\/j$/.test(next || '') && (soft ? lang === 'pl' : all)) { out.push(soft ? s : s + 'j'); i++; continue; }
      if (!next && !soft && vowel === 'ru/i' && SOFT[lang]) s += 'j';
    }
    if (s === 'sw/n' && /^sw\/[kg]$/.test(next || '')) s = 'sw/ng';
    out.push(s);
  }
  return out;
}

var TONES = /[\u0300-\u0304\u030c1-5]/g;
/* Chinese: the voicebank's own reading of a pinyin syllable */
function pinyinOf(text, dict) {
  var t = String(text || '').normalize('NFD').replace(TONES, '').normalize('NFC').toLowerCase().replace(/[^a-zü]/g, '');
  return dict[t] || dict[t.replace(/ü/g, 'v')] || dict[t.replace(/^([jqxy])ü/, '$1u')] || null;
}

/** A syllable of the -vocal.json as the voicebank's sounds: { onset: [...], vowel, coda: [...], missed: [ipa ...] }.
 *  `dict` is the manifest's pinyin table. */
export function soundsOf(syl, lang, dict) {
  lang = syl.lang || lang;
  var missed = [];
  if (lang === 'zh') {
    var p = pinyinOf(syl.text, dict || {});
    if (p) {
      // the voicebank's reading: an initial, the vowel, a last nasal ("y vE N", "n i", "a ng"); a vowel's name starts with a vowel
      var ph = p.split(' '), at = ph.findIndex(function (x) { return /^[aeiouv]/i.test(x); });
      var zh = function (x) { return 'zh/' + x; };
      if (at >= 0) return { onset: ph.slice(0, at).map(zh), vowel: 'zh/' + ph[at], coda: ph.slice(at + 1).map(zh), missed: missed };
    }
  }
  var n = nucleus(lang, syl.nucleus, missed);
  var on = consonants(lang, syl.onset, false, missed), co = consonants(lang, syl.coda, true, missed);
  // Keep the stop and the rhotic separate in English "tr" and "dr".
  // A composite tr/dr before another r adds a hiss to "street" and "dream".
  return { onset: join(lang, on.concat(n.before), n.vowel), vowel: n.vowel, coda: n.after.concat(co), missed: missed };
}
/** the languages this file has a table for (any other uses the common sounds alone) */
export function knows(lang) { return Object.prototype.hasOwnProperty.call(BASE, lang); }
