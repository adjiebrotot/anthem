// Lyrics to sung syllables for the CHIMERA voice (build/vocal.mjs): each score syllable (one note's lyric) becomes a
// CHIMERA `Syllable` ({text, onset, nucleus, coda, wordEnd, phraseEnd}, phonemes in IPA) that the page's planSong sings.
//
// English and Russian go through CHIMERA's own front ends (the pronouncing dictionary, the Cyrillic reader), one word
// at a time, and the word's phonemes are then shared out over the score's syllables (align()). Mandarin pinyin goes
// through CHIMERA's pinyin reader. Every other language is read here by spelling rules: an ordered list of
// [regex, phonemes] per language, tried at each letter of the whole word (so a rule can look at the letters around
// it, the word's end included), a match never running past its score syllable. The anthems' lyrics are romanised
// (Arabic, Hebrew, Persian, Thai, Lao, Khmer, Burmese, Korean, Japanese, Greek, Ukrainian, Mongolian, Hindi), so
// these are readings of the romanisations, close to how the words are sung, not dictionaries.
//
// Phoneme strings: space-separated IPA. A vowel may end in "~" (nasal); a consonant may end in "ʰ" (aspirated),
// "ʱ" (breathy) or "ʲ" (palatalised). "ʔ" is the glottal stop. Only symbols CHIMERA has are used (catalog()).

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'y', 'æ', 'ø', 'œ', 'ɐ', 'ɑ', 'ɒ', 'ɔ', 'ə', 'ɛ', 'ɝ', 'ɤ', 'ɨ', 'ɪ', 'ɯ',
  'ʊ', 'ʌ', 'u̠', 'ʊ̠', 'ɿ', 'ʅ', 'ɚ']);
// nuclei CHIMERA sings as one vowel (planner.rs expand()): falling diphthongs and rising ones (a glide into the vowel)
const NUCLEI = { 'aɪ': 'aɪ', 'ai': 'aɪ', 'aʊ': 'aʊ', 'au': 'aʊ', 'ɔɪ': 'ɔɪ', 'ɔi': 'ɔɪ', 'oi': 'ɔɪ', 'eɪ': 'eɪ', 'ei': 'eɪ',
  'ɛi': 'eɪ', 'ɛɪ': 'eɪ', 'oʊ': 'oʊ', 'ou': 'oʊ', 'ɔu': 'oʊ', 'ia': 'ia', 'iɛ': 'iɛ', 'ie': 'iɛ', 'iɑ': 'iɑ', 'iʊ': 'iʊ',
  'iu': 'iʊ', 'ua': 'ua', 'uo': 'uo', 'uɔ': 'uɔ', 'uɑ': 'uɑ', 'uə': 'uə', 'yɛ': 'yɛ', 'ye': 'yɛ', 'aɛ': 'aɪ', 'ae': 'aɪ',
  'ao': 'aʊ', 'aɔ': 'aʊ', 'ɔy': 'ɔɪ', 'oy': 'ɔɪ', 'ɔø': 'ɔɪ', 'ay': 'aɪ', 'ɛy': 'eɪ', 'ey': 'eɪ', 'œy': 'ɔɪ', 'œɪ': 'ɔɪ', 'əʊ': 'oʊ', 'əu': 'oʊ', 'ɐw': 'aʊ', 'ɐu': 'aʊ', 'ɐɪ': 'aɪ', 'ɐi': 'aɪ', 'ɑj': 'aɪ', 'ɛɪ': 'eɪ', 'ɑɪ': 'aɪ', 'ɑi': 'aɪ', 'ɑʊ': 'aʊ', 'ɑu': 'aʊ', 'æɪ': 'aɪ', 'æi': 'aɪ', 'eu': 'oʊ' };
const CLOSE = { i: 'j', ɪ: 'j', y: 'ɥ', u: 'w', ʊ: 'w', ɯ: 'ɰ', ɨ: 'j' };
const MIDOPEN_FRONT = new Set(['e', 'ɛ', 'ə']);
const MIDOPEN_BACK = new Set(['o', 'ɔ']);

function seg(tok) {
  const s = { ipa: tok };
  if (tok.endsWith('~')) { s.ipa = tok.slice(0, -1); s.nasalized = true; }
  else if (tok.length > 1 && tok.endsWith('ʰ')) { s.ipa = tok.slice(0, -1); s.aspirated = true; }
  else if (tok.length > 1 && tok.endsWith('ʱ')) { s.ipa = tok.slice(0, -1); s.breathy = true; }
  else if (tok.length > 1 && tok.endsWith('ʲ')) { s.ipa = tok.slice(0, -1); s.palatalized = true; }
  return s;
}
export const isVowel = (s) => VOWELS.has(s.ipa) || !!NUCLEI[s.ipa] && s.ipa.length === 2 && VOWELS.has(s.ipa[0]);

/* ------------------------------------------------------------------ spelling rules */

// what nearly every Latin-script reading shares; a language's own rules come first
const BASE = [
  ['([bcdfgklmnprstvz])\\1', '$1'],
  ['a', 'a'], ['b', 'b'], ['c', 'k'], ['d', 'd'], ['e', 'e'], ['f', 'f'], ['g', 'g'], ['h', 'h'], ['i', 'i'],
  ['j', 'dʒ'], ['k', 'k'], ['l', 'l'], ['m', 'm'], ['n', 'n'], ['o', 'o'], ['p', 'p'], ['q', 'k'], ['r', 'ɾ'],
  ['s', 's'], ['t', 't'], ['u', 'u'], ['v', 'v'], ['w', 'w'], ['x', 'k s'], ['y(?=[aeiou])', 'j'], ['y', 'i'],
  ['z', 'z'], ['ß', 's'], ['ç', 's'], ['ñ', 'ɲ'], ['ø', 'ø'], ['æ', 'ɛ'], ['œ', 'ø'], ['å', 'o'],
  ["[’'ʻ`´‘\\- ‐]", ''],
];
const V = '[aeiouyáéíóúàèìòùâêîôûäëïöüãõåæøœăâîəɛɔ]';     // a vowel letter, for contexts
const C = '[bcdfghjklmnpqrstvwxzßçñ]';                      // a consonant letter
const END = '(?![a-zà-ÿăâîșțşţąęłńśźżőűėūīāēōŏŭəʿʾ])';     // the word ends here
const POLY = '(?<=' + V + '[^ ]*' + C + ')';                // a vowel before in this word: not its first syllable

const L = {};
L.es = [
  ['ll', 'ʝ'], ['ch', 'tʃ'], ['qu(?=[eiéí])', 'k'], ['gu(?=[eiéí])', 'g'], ['gü', 'g w'], ['c(?=[eiéí])', 's'],
  ['z', 's'], ['rr', 'r'], ['(?<![a-zñáéíóú])r', 'r'], ['(?<=[nls])r', 'r'], ['j', 'x'], ['g(?=[eiéí])', 'x'],
  ['h', ''], ['v', 'b'], ['y(?=' + V + ')', 'ʝ'], ['y', 'i'], ['(?<=m[eé])x', 'x'], ['ü', 'u'],
  ['[áà]', 'a'], ['[éè]', 'e'], ['[íì]', 'i'], ['[óò]', 'o'], ['[úù]', 'u'],
];
L.pt = [
  ['lh', 'ʎ'], ['nh', 'ɲ'], ['ch', 'ʃ'], ['qu(?=[eiéíê])', 'k'], ['gu(?=[eiéíê])', 'g'], ['ç', 's'],
  ['c(?=[eiéíê])', 's'], ['ss', 's'], ['rr', 'x'], ['(?<![a-záéíóúâêôãõ])r', 'x'], ['r', 'ɾ'],
  ['(?<=' + V + ')s(?=' + V + ')', 'z'], ['x', 'ʃ'], ['j', 'ʒ'], ['g(?=[eiéíê])', 'ʒ'], ['h', ''],
  ['ão', 'a~ u'], ['õe', 'o~ i'], ['ãe', 'a~ i'], ['ã', 'a~'], ['õ', 'o~'],
  ['em' + END, 'e~ i'], ['[aâ][mn](?![aeiouáéíóúâêô])', 'a~'],
  ['[eê][mn](?![aeiouáéíóúâêô])', 'e~'], ['[ií][mn](?![aeiouáéíóúâêô])', 'i~'],
  ['[oô][mn](?![aeiouáéíóúâêô])', 'o~'], ['[uú][mn](?![aeiouáéíóúâêô])', 'u~'],
  ['ti', 'tʃ i'], ['di', 'dʒ i'], ['te' + END, 'tʃ i'], ['de' + END, 'dʒ i'], ['es' + END, 'i s'], ['e' + END, 'i'],
  ['os' + END, 'u s'], ['o' + END, 'u'], ['é', 'ɛ'], ['ó', 'ɔ'], ['ê', 'e'], ['ô', 'o'], ['á', 'a'], ['â', 'a'],
  ['í', 'i'], ['ú', 'u'], ['à', 'a'],
];
// European Portuguese: no ti/di affrication, the r a uvular, a final e all but gone
L['pt-PT'] = [['rr', 'ʁ'], ['(?<![a-záéíóúâêôãõ])r', 'ʁ'], ['ti', 't i'], ['di', 'd i'], ['te' + END, 't ə'],
  ['de' + END, 'd ə'], ['e' + END, 'ə'], ['es' + END, 'ə ʃ'], ['s' + END, 'ʃ']].concat(L.pt);
L.fr = [
  ['eaux?' + END, 'o'], ['eau', 'o'], ['aux?' + END, 'o'], ['au', 'o'], ['oin', 'w ɛ~'], ['oi', 'w a'], ['oy', 'w a j'],
  ['ou', 'u'], ['où', 'u'], ['oû', 'u'], ['eu[rf]', 'œ'], ['œu[rf]', 'œ'], ['eux?' + END, 'ø'], ['eu', 'ø'], ['œu', 'ø'],
  ['[aeé]i[mn](?![aeiouyéèêmn])', 'ɛ~'], ['[iy][mn](?![aeiouyéèêmn])', 'ɛ~'], ['[ae][mn](?![aeiouyéèêmn])', 'ɑ~'],
  ['o[mn](?![aeiouyéèêmn])', 'ɔ~'], ['u[mn](?![aeiouyéèêmn])', 'œ~'],
  ['ai', 'ɛ'], ['ei', 'ɛ'], ['aî', 'ɛ'], ['ill', 'i j'], ['(?<=' + V + ')il' + END, 'j'], ['gn', 'ɲ'], ['ch', 'ʃ'],
  ['ph', 'f'], ['qu', 'k'], ['gu(?=[eiyéè])', 'g'], ['g(?=[eiyéèê])', 'ʒ'], ['c(?=[eiyéèê])', 's'], ['ç', 's'],
  ['j', 'ʒ'], ['ss', 's'], ['(?<=' + V + ')s(?=' + V + ')', 'z'], ['tion', 's j ɔ~'], ['r', 'ʁ'], ['h', ''],
  ['er' + END, 'e'], ['ez' + END, 'e'], ['et' + END, 'ɛ'], ['es' + END, 'ɛ'],
  [POLY + 'es' + END, 'ə'], ['ent' + END, 'ə'], ['[stdxzp]+' + END, ''], ['e(?=' + C + C + ')', 'ɛ'], ['e(?=[rlcf]' + END + ')', 'ɛ'],
  ['e', 'ə'], ['[éë]', 'e'], ['[èê]', 'ɛ'], ['[àâ]', 'a'], ['[îï]', 'i'], ['ô', 'o'], ['[ûù]', 'y'], ['u', 'y'],
  ['y', 'i'], ['x', 'k s'], ['ÿ', 'i'],
];
L.de = [
  ['tsch', 'tʃ'], ['sch', 'ʃ'], ['(?<=[aou]|au)ch', 'x'], ['chs', 'k s'], ['ch', 'ç'], ['ck', 'k'], ['ng', 'ŋ'],
  ['nk', 'ŋ k'], ['(?<![a-zäöüß])s(?=[tp])', 'ʃ'], ['s(?=' + V + ')', 'z'], ['ß', 's'], ['tz', 't s'], ['z', 't s'],
  ['v', 'f'], ['w', 'v'], ['j', 'j'], ['ie', 'i'], ['[ae][iy]', 'a ɪ'], ['eu', 'ɔ ɪ'], ['äu', 'ɔ ɪ'], ['au', 'a ʊ'],
  ['ä', 'ɛ'], ['ö', 'ø'], ['ü', 'y'], ['qu', 'k v'], ['th', 't'], ['ph', 'f'], ['(?<=' + V + ')h', ''],
  ['ig' + END, 'ɪ ç'], ['b' + END, 'p'], ['d' + END, 't'], ['g' + END, 'k'], ['(?<=' + C + ')er' + END, 'ɐ'],
  ['e(?=[nls]?' + END + ')', 'ə'], ['r', 'ʁ'], ['y', 'y'],
  ['e', 'e'], ['i', 'ɪ'],
];
L.nl = [
  ['sch', 's x'], ['ch', 'x'], ['g', 'x'], ['ij', 'ɛ i'], ['ei', 'ɛ i'], ['ui', 'œ j'], ['oe', 'u'], ['eu', 'ø'],
  ['ou', 'a ʊ'], ['au', 'a ʊ'], ['aa', 'a'], ['ee', 'e'], ['oo', 'o'], ['uu', 'y'], ['ie', 'i'], ['ng', 'ŋ'], ['nk', 'ŋ k'],
  ['w', 'ʋ'], ['j', 'j'], [POLY + 'en' + END, 'ə'], [POLY + 'e' + END, 'ə'], ['e' + END, 'ə'], ['u', 'y'], ['e', 'ɛ'],
  ['r', 'r'], ['v', 'v'], ['z', 'z'], ['d' + END, 't'],
];
L.it = [
  ['gli', 'ʎ i'], ['gl(?=i)', 'ʎ'], ['gn', 'ɲ'], ['sc(?=[eièé])', 'ʃ'], ['sci(?=[aou])', 'ʃ'], ['ch', 'k'], ['gh', 'g'],
  ['ci(?=[aouàòù])', 'tʃ'], ['c(?=[eièéì])', 'tʃ'], ['gi(?=[aouàòù])', 'dʒ'], ['g(?=[eièéì])', 'dʒ'], ['zz', 't s'],
  ['z', 't s'], ['qu', 'k w'], ['h', ''], ['rr', 'r'], ['r', 'r'], ['(?<=' + V + ')s(?=' + V + ')', 'z'], ['è', 'ɛ'],
  ['ò', 'ɔ'], ['[éì]', 'e'], ['ì', 'i'], ['ù', 'u'], ['à', 'a'], ['j', 'j'],
];
// Church Latin, as the Vatican's anthem is sung: read much like Italian
L.la = [['ae', 'ɛ'], ['oe', 'ɛ'], ['æ', 'ɛ'], ['œ', 'ɛ'], ['ti(?=[aeiou])', 't s i'], ['ph', 'f'], ['th', 't'],
  ['x', 'k s'], ['y', 'i'], ['j', 'j'], ['c(?=[eiy])', 'tʃ']].concat(L.it);
L.da = [
  ['hv', 'v'], ['sj', 'ʃ'], ['ej', 'a ɪ'], ['eg', 'a ɪ'], ['øj', 'ɔ ɪ'], ['av(?=' + C + '|' + END + ')', 'a ʊ'],
  ['nd' + END, 'n'], ['ld' + END, 'l'], ['(?<=' + V + ')d' + END, 'ð'], ['(?<=' + V + ')d(?=e)', 'ð'],
  ['(?<=' + V + ')g' + END, ''], [POLY + 'er' + END, 'ɐ'], [POLY + 'e' + END, 'ə'], ['e', 'ɛ'], ['r', 'ʁ'], ['ø', 'ø'],
  ['æ', 'ɛ'], ['å', 'ɔ'], ['y', 'y'], ['j', 'j'], ['ng', 'ŋ'],
];
L.sv = [
  ['skj', 'ʃ'], ['stj', 'ʃ'], ['sj', 'ʃ'], ['sk(?=[eiyäö])', 'ʃ'], ['tj', 'ɕ'], ['kj', 'ɕ'], ['k(?=[eiyäö])', 'ɕ'],
  ['g(?=[eiyäö])', 'j'], ['[gdhl]j', 'j'], ['rs', 'ʂ'], ['rd', 'ɖ'], ['rt', 'ʈ'], ['rn', 'ɳ'], ['ng', 'ŋ'],
  ['å', 'o'], ['ä', 'ɛ'], ['ö', 'ø'], ['u', 'ʊ'], ['o', 'u'], ['y', 'y'], ['j', 'j'], ['r', 'r'], ['e' + END, 'ə'],
];
L.nb = [
  ['kj', 'ç'], ['tj', 'ç'], ['skj', 'ʃ'], ['sj', 'ʃ'], ['sk(?=[iyøj])', 'ʃ'], ['k(?=[iy])', 'ç'], ['g(?=[iy])', 'j'],
  ['[gh]j', 'j'], ['rs', 'ʂ'], ['rt', 'ʈ'], ['rd', 'ɖ'], ['rn', 'ɳ'], ['ng', 'ŋ'], ['ei', 'a ɪ'], ['øy', 'ɔ ɪ'],
  ['au', 'a ʊ'], ['nd' + END, 'n'], ['ld' + END, 'l'], ['et' + END, 'ə'], ['er' + END, 'ə ɾ'], ['e' + END, 'ə'],
  ['å', 'o'], ['æ', 'æ'], ['ø', 'ø'], ['u', 'ʊ'], ['y', 'y'], ['j', 'j'], ['w', 'v'],
];
L.fi = [
  ['ng', 'ŋ'], ['nk', 'ŋ k'], ['ä', 'æ'], ['ö', 'ø'], ['y', 'y'], ['j', 'j'], ['r', 'r'],
  ['(.)\\1', '$1'],
];
L.pl = [
  ['szcz', 'ʃ tʃ'], ['sz', 'ʂ'], ['cz', 'tʂ'], ['rz', 'ʐ'], ['ż', 'ʐ'], ['dż', 'dʐ'], ['dzi(?=[aeouyąęó])', 'dʑ'],
  ['dź', 'dʑ'], ['dz', 'dz'], ['si(?=[aeouyąęó])', 'ɕ'], ['ci(?=[aeouyąęó])', 'tɕ'], ['zi(?=[aeouyąęó])', 'ʑ'],
  ['ni(?=[aeouyąęó])', 'ɲ'], ['si', 'ɕ i'], ['ci', 'tɕ i'], ['zi', 'ʑ i'], ['ni', 'ɲ i'], ['ź', 'ʑ'], ['ś', 'ɕ'],
  ['ć', 'tɕ'], ['ń', 'ɲ'], ['ch', 'x'], ['h', 'x'], ['ł', 'w'], ['w', 'v'], ['c', 't s'], ['ą', 'ɔ~'],
  ['ę' + END, 'ɛ'], ['ę', 'ɛ~'], ['ó', 'u'], ['y', 'ɨ'], ['e', 'ɛ'], ['o', 'ɔ'], ['j', 'j'], ['r', 'r'],
];
L.ro = [
  ['ă', 'ə'], ['[âî]', 'ɨ'], ['[șş]', 'ʃ'], ['[țţ]', 't s'], ['che', 'k e'], ['chi', 'k i'], ['ghe', 'g e'],
  ['ghi', 'g i'], ['ce', 'tʃ e'], ['ci(?=[aou])', 'tʃ'], ['ci', 'tʃ i'], ['ge', 'dʒ e'], ['gi(?=[aou])', 'dʒ'],
  ['gi', 'dʒ i'], ['ea', 'j a'], ['oa', 'w a'], ['ie', 'j e'], ['j', 'ʒ'], ['r', 'r'], ['h', 'h'],
];
L.tr = [
  ['ç', 'tʃ'], ['ş', 'ʃ'], ['ğ', ''], ['ı', 'ɯ'], ['ö', 'ø'], ['ü', 'y'], ['c', 'dʒ'], ['j', 'ʒ'], ['y', 'j'],
  ['â', 'a'], ['î', 'i'], ['û', 'u'], ['l', 'l'], ['r', 'ɾ'],
];
// Greek as the anthem's lyrics are romanised (Greeklish, close to the sound)
L.el = [
  ['ou', 'u'], ['th', 'θ'], ['ch', 'x'], ['kh', 'x'], ['ps', 'p s'], ['gk', 'g'], ['gg', 'ŋ g'],
  ['(?<![a-z])mp', 'b'], ['mp', 'm b'], ['(?<![a-z])nt', 'd'], ['nt', 'n d'], ['g(?=[eiy])', 'ʝ'], ['g', 'ɣ'],
  ['d', 'ð'], ['h', 'x'], ['ai', 'e'], ['[eo]i', 'i'], ['y', 'i'], ['x', 'k s'], ['r', 'ɾ'], ['e', 'e'],
];
L.uk = [
  ['shch', 'ʃ tʃ'], ['sh', 'ʃ'], ['ch', 'tʃ'], ['zh', 'ʒ'], ['kh', 'x'], ['ts', 't s'], ['h', 'ɦ'], ['yi', 'j i'],
  ['ii', 'j i'], ['(?<![a-z])y(?=[aeiou])', 'j'], ['i(?=[aeuo])', 'j'], ['y', 'ɪ'], ['e', 'ɛ'], ['o', 'ɔ'], ['r', 'r'],
  ['v(?=' + C + ')', 'w'], ['g', 'g'],
];
// Arabic, romanised with macrons and the dotted letters
L.ar = [
  ['th', 'θ'], ['dh', 'ð'], ['kh', 'x'], ['ḫ', 'x'], ['gh', 'ɣ'], ['ġ', 'ɣ'], ['sh', 'ʃ'], ['š', 'ʃ'], ['ḥ', 'ħ'],
  ['ʿ', 'ʕ'], ['ʾ', 'ʔ'], ["(?<![a-zā-ū])'", 'ʔ'], ["'", 'ʔ'], ['ṭ', 't'], ['ḍ', 'd'], ['ṣ', 's'], ['ẓ', 'z'],
  ['q', 'q'], ['j', 'dʒ'], ['aw(?!' + V + '|[āīū])', 'a ʊ'], ['ay(?!' + V + '|[āīū])', 'a ɪ'], ['y', 'j'], ['w', 'w'],
  ['ā', 'a'], ['ī', 'i'], ['ū', 'u'], ['aa', 'a'], ['ii', 'i'], ['uu', 'u'], ['r', 'r'], ['h', 'h'],
];
L.fa = [
  ['kh', 'x'], ['gh', 'ɣ'], ['sh', 'ʃ'], ['ch', 'tʃ'], ['zh', 'ʒ'], ['j', 'dʒ'], ['q', 'ɢ'], ['ey' + END, 'e ɪ'],
  ['ey(?=' + C + ')', 'e ɪ'], ['ow', 'o ʊ'], ['ou', 'u'], ['y', 'j'], ["'", 'ʔ'], ['x', 'x'], ['r', 'ɾ'],
];
L.he = [
  ['ch', 'χ'], ['kh', 'χ'], ['tz', 't s'], ['ts', 't s'], ['sh', 'ʃ'], ['(?<=' + V + ')h' + END, ''], ['ei', 'e ɪ'],
  ['ai', 'a ɪ'], ['oi', 'o ɪ'], ["'", 'ʔ'], ['y', 'j'], ['r', 'ʁ'], ['j', 'dʒ'], ['h', 'h'],
];
// Japanese romaji
L.ja = [
  ['shi', 'ɕ i'], ['chi', 't ɕ i'], ['tsu', 't s ɯ'], ['fu', 'ɸ ɯ'], ['ji', 'dʑ i'], ['sh', 'ɕ'], ['ch', 'tɕ'],
  ['j', 'dʑ'], ['ts', 't s'], ['y', 'j'], ['r', 'ɾ'], ['u', 'ɯ'], ['([kstpgzdb])(?=\\1)', ''], ['g', 'g'],
];
// Korean, South (Revised Romanization) ...
L['ko-RR'] = [
  ['yeo', 'j ʌ'], ['yae', 'j ɛ'], ['ae', 'ɛ'], ['eo', 'ʌ'], ['eu', 'ɯ'], ['oe', 'w e'], ['ui', 'ɰ i'], ['wa', 'w a'],
  ['wo', 'w ʌ'], ['we', 'w e'], ['wi', 'w i'], ['ya', 'j a'], ['yo', 'j o'], ['yu', 'j u'], ['ye', 'j e'],
  ['ch', 'tɕʰ'], ['jj', 'tɕ'], ['j', 'dʑ'], ['kk', 'k'], ['tt', 't'], ['pp', 'p'], ['ss', 's'], ['k', 'kʰ'],
  ['(?<![a-z])t', 'tʰ'], ['t' + END, 't'], ['t', 'tʰ'], ['p', 'pʰ'], ['ng', 'ŋ'], ['g', 'g'], ['r', 'ɾ'],
  ['l(?=' + V + ')', 'ɾ'], ['l', 'l'], ['h', 'h'],
];
// ... and North (McCune-Reischauer)
L['ko-MR'] = [
  ["ch'", 'tɕʰ'], ["k'", 'kʰ'], ["t'", 'tʰ'], ["p'", 'pʰ'], ['kh', 'kʰ'], ['yŏ', 'j ʌ'], ['wŏ', 'w ʌ'], ['ŏ', 'ʌ'], ['ŭi', 'ɰ i'],
  ['ŭ', 'ɯ'], ['ae', 'ɛ'], ['oe', 'w e'], ['ë', 'e'], ['ya', 'j a'], ['yo', 'j o'], ['yu', 'j u'], ['ye', 'j e'],
  ['wa', 'w a'], ['ch', 'dʑ'], ['ng', 'ŋ'], ['(?<=[a-zŏŭë])k(?=' + V + '|[ŏŭë])', 'k'],   // inside a word a k is tense (mitko); lax is g
  ['k(?=' + V + '|[ŏŭë])', 'g'], ['p(?=' + V + '|[ŏŭë])', 'b'],
  ['t(?=' + V + '|[ŏŭë])', 'd'], ['r', 'ɾ'], ['l(?=' + V + ')', 'ɾ'], ['h', 'h'], ["'", ''],
];
// Thai (the Royal Thai General System)
L.th = [
  ['ph', 'pʰ'], ['th', 'tʰ'], ['kh', 'kʰ'], ['ch', 'tɕʰ'], ['ng', 'ŋ'], ['uea', 'ɯ a'], ['ue', 'ɯ'], ['oe', 'ɤ'],
  ['ae', 'ɛ'], ['ao', 'a ʊ'], ['ai', 'a ɪ'], ['oi', 'ɔ ɪ'], ['ia', 'i a'], ['ua', 'u a'], ['iu', 'i ʊ'],
  ['eo', 'e w'], ['j', 'tɕ'], ['y', 'j'], ['r', 'r'], ['o', 'o'],
];
// Lao, romanised the French way
L.lo = [
  ['x', 's'], ['oua', 'u a'], ['ou', 'u'], ['th', 'tʰ'], ['kh', 'kʰ'], ['ph', 'pʰ'], ['ch', 'tɕ'], ['ng', 'ŋ'],
  ['eu', 'ɯ'], ['oe', 'ɤ'], ['iao', 'j a ʊ'], ['ao', 'a ʊ'], ['ai', 'a ɪ'], ['ia', 'i a'], ['y', 'j'], ['[éê]', 'e'],
  ['è', 'ɛ'], ['h', 'h'],
];
// Khmer, romanised (UNGEGN-like)
L.km = [
  ['nh', 'ɲ'], ['ng', 'ŋ'], ['ch', 'tɕ'], ['kh', 'kʰ'], ['th', 'tʰ'], ['ph', 'pʰ'], ['oeu', 'ɤ'], ['oe', 'ɤ'],
  ['aeu', 'a ɤ'], ['uea', 'ɨ a'], ['ue', 'ɨ'], ['eu', 'ɤ'], ['ea', 'i ɛ'], ['ua', 'u a'], ['ao', 'a ʊ'],
  ['ei', 'e ɪ'], ['ai', 'a ɪ'], ['y', 'j'], ['r', 'r'], ['h' + END, 'h'],
];
// Burmese (MLC-like, the tones as accents: dropped; a breve marks the weak syllable)
L.my = [
  ['hny', 'ɲ'], ['hky', 'tɕʰ'], ['ky', 'tɕ'], ['gy', 'dʑ'], ['hk', 'kʰ'], ['ht', 'tʰ'], ['hp', 'pʰ'], ['hs', 's'],
  ['hm', 'm'], ['hn', 'n'], ['hl', 'l'], ['ny', 'ɲ'], ['ng', 'ŋ'], ['th', 'θ'], ['ă', 'ə'], ['ai', 'a ɪ'],
  ['au', 'ɔ'], ['ui', 'o'], ['ei', 'e ɪ'], ['ou', 'o ʊ'], ['[ptk]' + END, 'ʔ'], ['y', 'j'], ['w', 'w'], ['r', 'j'],
];
// Mongolian (Cyrillic romanised)
L.mn = [
  ['kh', 'x'], ['ts', 't s'], ['ch', 'tʃ'], ['sh', 'ʃ'], ['zh', 'dʒ'], ['j', 'dʒ'], ['z', 'd z'], ['ü', 'u'], ['ö', 'ø'],
  ['ai', 'a ɪ'], ['ei', 'e ɪ'], ['ui', 'ʊ j'], ['(.)\\1', '$1'], ['y', 'j'], ['r', 'r'], ['g', 'g'],
];
L.mi = [['wh', 'f'], ['ng', 'ŋ'], ['r', 'ɾ'], ['ā', 'a'], ['ē', 'e'], ['ī', 'i'], ['ō', 'o'], ['ū', 'u']];
// Nguni (isiXhosa, isiZulu) and Sesotho: aspirated stops, the lateral fricatives
L.zu = [
  ['tsh', 'tʃʰ'], ['ph', 'pʰ'], ['th', 'tʰ'], ['kh', 'kʰ'], ['hl', 'ɬ'], ['dl', 'ɮ'], ['ny', 'ɲ'], ['sh', 'ʃ'],
  ['ng', 'ŋ g'], ['nk', 'ŋ k'], ['hh', 'ɦ'], ['[cqx]', 'k'], ['y', 'j'], ['r', 'r'],
];
L.st = [
  ['tjh', 'tʃʰ'], ['tsh', 't sʰ'], ['tl', 't ɬ'], ['ph', 'pʰ'], ['th', 'tʰ'], ['kh', 'kʰ'], ['kg', 'x'], ['hl', 'ɬ'],
  ['ny', 'ɲ'], ['ng', 'ŋ'], ['j', 'ʒ'], ['y', 'j'], ['o', 'ɔ'], ['e', 'ɛ'], ['r', 'r'],
];
L.af = [
  ['ui', 'œ j'], ['ie', 'i'], ['oe', 'u'], ['eu', 'ø'], ['ou', 'o ʊ'], ['ei', 'ɛ i'], ['aai', 'a ɪ'], ['aa', 'ɑ'],
  ['ee', 'i ɛ'], ['oo', 'u ə'], ['sj', 'ʃ'], ['tj', 'tʃ'], ['g', 'x'], ['v', 'f'], ['w', 'v'], ['j', 'j'], ['y', 'ɛ i'],
  ['e' + END, 'ə'], ['(?<=' + C + ')e(?=[lnrs]' + END + ')', 'ə'], ['d' + END, 't'], ['r', 'r'],
];
// Hindi-style reading of the Sanskritised Bengali of Jana Gana Mana
L.hi = [
  ['chh', 'tʃʰ'], ['bh', 'bʱ'], ['dh', 'dʱ'], ['gh', 'gʱ'], ['jh', 'dʒʱ'], ['kh', 'kʰ'], ['th', 'tʰ'], ['ph', 'pʰ'],
  ['ch', 'tʃ'], ['sh', 'ʃ'], ['ai', 'ɛ'], ['au', 'ɔ'], ['n(?=g|k)', 'ŋ'], ['a', 'ə'], ['ā', 'a'], ['v', 'ʋ'],
  ['y', 'j'], ['j', 'dʒ'], ['r', 'ɾ'],
];
// Vietnamese (the tone marks are dropped before reading: the melody sings the pitch)
L.vi = [
  ['ngh', 'ŋ'], ['ng', 'ŋ'], ['nh' + END, 'ŋ'], ['nh', 'ɲ'], ['ch' + END, 'k'], ['ch', 'tɕ'], ['tr', 'tʂ'],
  ['th', 'tʰ'], ['ph', 'f'], ['kh', 'x'], ['gh', 'ɣ'], ['gi', 'z'], ['g', 'ɣ'], ['qu', 'k w'], ['đ', 'd'], ['d', 'z'],
  ['r', 'z'], ['x', 's'], ['c', 'k'], ['iê', 'i ɛ'], ['yê', 'i ɛ'], ['ia', 'i a'], ['uô', 'u o'], ['ươ', 'ɯ ɤ'],
  ['ưa', 'ɯ a'], ['oa', 'w a'], ['oe', 'w ɛ'], ['uy', 'w i'], ['ao', 'a ʊ'], ['au', 'a ʊ'], ['âu', 'ɤ w'],
  ['ay', 'a ɪ'], ['ây', 'ɤ j'], ['ai', 'a ɪ'], ['ôi', 'o j'], ['ơi', 'ɤ j'], ['oi', 'ɔ ɪ'], ['ui', 'u j'],
  ['ưu', 'ɯ w'], ['iu', 'i ʊ'], ['eo', 'ɛ w'], ['êu', 'e w'], ['ư', 'ɯ'], ['ơ', 'ɤ'], ['â', 'ɤ'], ['ă', 'a'],
  ['ê', 'e'], ['e', 'ɛ'], ['ô', 'o'], ['o', 'ɔ'], ['y', 'i'], ['s', 's'],
];
L.fil = [
  ['(?<![a-z])ng(?![a-z])', 'n a ŋ'], ['(?<![a-z])mga', 'm a ŋ a'], ['ng', 'ŋ'], ['ny', 'ɲ'], ['ay(?!' + V + ')', 'a ɪ'],
  ['aw(?!' + V + ')', 'a ʊ'], ['oy(?!' + V + ')', 'ɔ ɪ'], ['iw(?!' + V + ')', 'i w'], ['y', 'j'], ['r', 'ɾ'],
  ['j', 'dʒ'], ['c', 'k'], ['ñ', 'ɲ'],
];
// Malay and Indonesian: an e in an open syllable that is not the last is the schwa (pepet)
// Malay words with a full e where the open-syllable rule predicts a schwa, a schwa in men- before a consonant (mendakap), and the
// letters of "IT".
L.ms = [
  ['(?<=merd)e(?=ka)', 'e'], ['(?<=^m)e(?=gah)', 'e'], ['(?<=^d)e(?=sa' + END + ')', 'e'], ['(?<=^sel)e(?=sa' + END + ')', 'e'],
  ['(?<=^berker)e(?=ta)', 'e'], ['(?<=^memb)e(?=za)', 'e'], ['(?<=^g)e(?=nerasi)', 'e'], ['^e(?=konomi)', 'e'],
  ['(?<=^m)e(?=n[cdjt])', 'ə'], ['^i(?=t' + END + ')', 'a ɪ'], ['(?<=^i)t' + END, 't i'],
  ['ng', 'ŋ'], ['ny', 'ɲ'], ['sy', 'ʃ'], ['kh', 'x'], ['c', 'tʃ'], ['j', 'dʒ'], ['y', 'j'], ['ai' + END, 'a ɪ'],
  ['au' + END, 'a ʊ'], ['oi' + END, 'ɔ ɪ'], ['k' + END, 'ʔ'], ['r', 'r'], ['é', 'e'],
  ['e(?=' + C + '?' + V + ')', 'ə'], ['e(?=[rm]' + C + ')', 'ə'],
];
// Irish (an approximation of the spelling's slender and broad rules)
L.ga = [
  ['aoi', 'i'], ['ao', 'i'], ['uío', 'i'], ['uí', 'i'], ['aí', 'i'], ['ái', 'a'], ['ea(?=ll)', 'a'], ['éi', 'e'],
  ['eá', 'a'], ['ia', 'i a'], ['ua', 'u a'], ['oi(?=nn)', 'ɪ'], ['ai(?=nn)', 'a'], ['io', 'ɪ'], ['ei', 'e'],
  ['(?<![a-z])gh(?=[eéií])', 'j'], ['bh', 'v'], ['mh', 'v'], ['ch', 'x'], ['dh', 'ɣ'], ['gh', 'ɣ'], ['fh', ''],
  ['ph', 'f'], ['sh', 'h'], ['th', 'h'], ['s(?=[eéií])', 'ʃ'], ['(?<=[eéií])s', 'ʃ'], ['nn', 'n'], ['ll', 'l'],
  ['á', 'a'], ['é', 'e'], ['í', 'i'], ['ó', 'o'], ['ú', 'u'], ['e' + END, 'ə'], ['c', 'k'], ['r', 'ɾ'],
];
// These common Indonesian words use a full e where the open-syllable rule predicts a schwa; before n and a consonant (dengan,
// menjadi, gentar, engkau) and in neg'ri the e is a schwa.
L.id = [
  ['(?<=indon)e(?=sia)', 'e'], ['(?<=merd)e(?=ka)', 'e'], ['(?<=^bend)e(?=ra)', 'e'], ['(?<=^pend)e(?=kar)', 'e'],
  ['(?<=^m)e(?=rah' + END + ')', 'e'], ['(?<=b)e(?=la' + END + ')', 'e'], ['(?<=^b)e(?=ta' + END + ')', 'e'],
  ['e(?=n' + C + ')', 'ə'], ['(?<=^n)e(?=g.?ri)', 'ə'], ...L.ms,
];
// Hungarian: digraphs first; plain s is [ʃ], sz [s]; short a is the rounded [ɒ]
L.hu = [
  ['ccs', 'tʃ'], ['cs', 'tʃ'], ['dzs', 'dʒ'], ['dz', 'd z'], ['ggy', 'ɟ'], ['gy', 'ɟ'], ['lly', 'j'], ['ly', 'j'],
  ['nny', 'ɲ'], ['ny', 'ɲ'], ['ssz', 's'], ['sz', 's'], ['tty', 't j'], ['ty', 't j'], ['zs', 'ʒ'], ['s', 'ʃ'],
  ['c', 't s'], ['a', 'ɒ'], ['á', 'a'], ['e', 'ɛ'], ['é', 'e'], ['í', 'i'], ['ó', 'o'], ['[öő]', 'ø'], ['ú', 'u'],
  ['[üű]', 'y'], ['j', 'j'], ['r', 'r'],
];
// Kazakh in its Latin alphabet (ı, ñ, ğ, ş, ä, ö, ü, ū; y is the back schwa)
L.kk = [
  ['ş', 'ʃ'], ['ç', 'tʃ'], ['ñ', 'ŋ'], ['ğ', 'ʁ'], ['q', 'q'], ['ai', 'a ɪ'], ['ei', 'e ɪ'], ['oi', 'o ɪ'],
  ['ä', 'æ'], ['ö', 'ø'], ['ü', 'y'], ['ū', 'ʊ'], ['ı', 'ɪ'], ['y', 'ə'], ['i', 'i'], ['j', 'ʒ'], ['h', 'h'], ['r', 'r'],
];
// Amharic as Wikipedia romanises it: ä the central vowel, e the sixth-order vowel, ’ an ejective (or a glottal stop)
L.am = [
  ['ch', 'tʃ'], ['sh', 'ʃ'], ['zh', 'ʒ'], ['ñ', 'ɲ'], ['q', 'k'], ['(?<=[ptkscq])’', ''], ['[’ʼ]', 'ʔ'],
  ['ä', 'ə'], ['[éê]', 'e'], ['e', 'ɨ'], ['y', 'j'], ['j', 'dʒ'], ['r', 'r'],
];
// Bengali as the anthem is usually romanised (o for the inherent vowel), aspirates written with h
L.bn = [
  ['chh', 'tʃʰ'], ['bh', 'bʱ'], ['dh', 'dʱ'], ['gh', 'gʱ'], ['jh', 'dʒʱ'], ['kh', 'kʰ'], ['th', 'tʰ'], ['ph', 'pʰ'],
  ['ch', 'tʃ'], ['sh', 'ʃ'], ['ng', 'ŋ'], ['y', 'j'], ['j', 'dʒ'], ['r', 'r'],
];
// Urdu (Persianised) romanised with macrons: a short a is the schwa
L.ur = [
  ['kh', 'x'], ['gh', 'ɣ'], ['sh', 'ʃ'], ['ch', 'tʃ'], ['zh', 'ʒ'], ['bh', 'bʱ'], ['ph', 'pʰ'], ['th', 'tʰ'],
  ['dh', 'dʱ'], ['q', 'q'], ['ā', 'a'], ['ī', 'i'], ['ū', 'u'], ['ai', 'ɛ'], ['au', 'ɔ'], ['a', 'ə'], ['[vw]', 'ʋ'],
  ['y', 'j'], ['j', 'dʒ'], ['r', 'ɾ'], ["'", 'ʔ'],
];
// Uzbek in its Latin alphabet: oʻ [o], plain o [ɒ], gʻ [ʁ], x [χ]
L.uz = [
  ["o[ʻ'‘]", 'o'], ["g[ʻ'‘]", 'ʁ'], ['sh', 'ʃ'], ['ch', 'tʃ'], ['ng', 'ŋ'], ['x', 'χ'], ['q', 'q'], ['ʼ', 'ʔ'],
  ['o', 'ɒ'], ['j', 'dʒ'], ['y', 'j'], ['r', 'r'],
];
// Croatian: ije/je are one vowel in a syllable, lj and nj single sounds
L.hr = [
  ['dž', 'dʒ'], ['lj', 'ʎ'], ['nj', 'ɲ'], ['č', 'tʃ'], ['ć', 'tɕ'], ['đ', 'dʑ'], ['š', 'ʃ'], ['ž', 'ʒ'], ['c', 't s'],
  ['h', 'x'], ['j', 'j'], ['r', 'r'],
];
// Papiamentu (its own orthography: ch, sh, j [ʒ], y, ò [ɔ], ù)
L.pap = [
  ['ch', 'tʃ'], ['sh', 'ʃ'], ['j', 'ʒ'], ['y', 'j'], ['ñ', 'ɲ'], ['ò', 'ɔ'], ['[ùú]', 'u'], ['[èé]', 'e'], ['r', 'ɾ'],
  ['qu(?=[ei])', 'k'], ['c(?=[ei])', 's'], ['c', 'k'],
];
// Nepali as Wikipedia romanises it (macrons for long vowels, ũ nasal): the Hindi aspirates and schwa
L.ne = L.hi;
// Sinhala as Wikipedia romanises it (macrons, dots under retroflexes, ṃ/ṅ for the nasal)
L.si = [
  ['ch', 'tʃ'], ['kh', 'kʰ'], ['th', 't'], ['dh', 'd'], ['bh', 'b'], ['ph', 'p'], ['gh', 'g'], ['jh', 'dʒ'],
  ['ś', 'ʃ'], ['ṣ', 'ʃ'], ['[ṅṃ]', 'ŋ'], ['ñ', 'ɲ'], ['ṇ', 'n'], ['ṭ', 't'], ['ḍ', 'd'], ['ḷ', 'l'],
  ['ā', 'a'], ['ī', 'i'], ['ū', 'u'], ['ē', 'e'], ['ō', 'o'], ['ǣ', 'æ'], ['a(?=ṅ|ṃ)', 'a'], ['y', 'j'], ['j', 'dʒ'], ['r', 'r'],
];
// Welsh: ll [ɬ], ch [χ], dd [ð], f [v], ff [f], th [θ], u and y the close central vowel, w a vowel or [w]
L.cy = [
  ['ll', 'ɬ'], ['ch', 'χ'], ['dd', 'ð'], ['ff', 'f'], ['ph', 'f'], ['th', 'θ'], ['rh', 'r'], ['ng', 'ŋ'],
  ['ae', 'a ɪ'], ['ai', 'a ɪ'], ['au', 'a ɪ'], ['ei', 'ɛ ɪ'], ['eu', 'ɛ ɪ'], ['ew', 'ɛ ʊ'], ['aw', 'a ʊ'],
  ['oe', 'ɔ ɪ'], ['wy', 'ʊ ɨ'], ['iw', 'ɪ ʊ'], ['yw', 'ɨ ʊ'], ['uw', 'ɨ ʊ'], ['w(?=[aeiouyâêîôû])', 'w'], ['w', 'u'],
  ['[uyŷ]', 'ɨ'], ['f', 'v'], ['c', 'k'], ['â', 'a'], ['ô', 'o'], ['î', 'i'], ['ê', 'e'], ['ŵ', 'u'], ['r', 'r'],
];
// Swahili
L.sw = [
  ["ng[’']", 'ŋ'], ['ng', 'ŋ g'], ['ny', 'ɲ'], ['ch', 'tʃ'], ['sh', 'ʃ'], ['th', 'θ'], ['dh', 'ð'], ['gh', 'ɣ'],
  ['kh', 'x'], ['y', 'j'], ['j', 'dʒ'], ['r', 'ɾ'],
];

// Malagasy: o is [u], final y is i, tr and dr affricates, j [dz]
L.mg = [
  ['tr', 'tʃ'], ['dr', 'dʒ'], ['ts', 't s'], ['j', 'd z'], ['ao', 'o'], ['ô', 'o'], ['o', 'u'], ['y', 'i'], ['r', 'r'],
];
// Chichewa: ŵ the old bilabial w, aspirates written with h
L.ny = [
  ["ng['’]", 'ŋ'], ['tch', 'tʃʰ'], ['ch', 'tʃ'], ['ph', 'pʰ'], ['th', 'tʰ'], ['kh', 'kʰ'], ['ny', 'ɲ'], ['dz', 'd z'],
  ['ts', 't s'], ['ŵ', 'w'], ['y', 'j'], ['j', 'dʒ'], ['r', 'ɾ'],
];
// Shona: bh and dh breathy, the whistled sv and zv read as plain s v and z v
L.sn = [
  ["ng['’]", 'ŋ'], ['sh', 'ʃ'], ['zh', 'ʒ'], ['ch', 'tʃ'], ['ny', 'ɲ'], ['bh', 'bʱ'], ['dh', 'dʱ'], ['vh', 'v'],
  ['mh', 'm'], ['nh', 'n'], ['ts', 't s'], ['dz', 'd z'], ['j', 'dʒ'], ['y', 'j'], ['r', 'ɾ'],
];
// Somali in its Latin alphabet: c [ʕ], x [ħ], doubled vowels long
L.so = [
  ['dh', 'd'], ['kh', 'x'], ['sh', 'ʃ'], ['c', 'ʕ'], ['x', 'ħ'], ['q', 'q'], ['j', 'dʒ'], ['aa', 'a'], ['ee', 'e'],
  ['ii', 'i'], ['oo', 'o'], ['uu', 'u'], ['ay(?!' + V + ')', 'a ɪ'], ['ey(?!' + V + ')', 'e ɪ'], ['y', 'j'], ['r', 'r'],
];
// Czech: ě softens the consonant before it, ř read as r with ʒ, h voiced
L.cs = [
  ['ch', 'x'], ['č', 'tʃ'], ['š', 'ʃ'], ['ž', 'ʒ'], ['ř', 'r ʒ'], ['ň', 'ɲ'], ['ď', 'd j'], ['ť', 't j'], ['mě', 'm ɲ e'],
  ['ně', 'ɲ e'], ['dě', 'd j e'], ['tě', 't j e'], ['ě', 'j e'], ['ni', 'ɲ i'], ['c', 't s'], ['h', 'ɦ'], ['j', 'j'],
  ['á', 'a'], ['é', 'e'], ['[íýy]', 'i'], ['ó', 'o'], ['[úů]', 'u'], ['r', 'r'],
];
// Serbian in its Latin alphabet reads as Croatian
L.sr = L.hr;
// Belarusian in Łacinka: ł hard l, ŭ [w], i before a vowel softens the consonant
L.be = [
  ['dž', 'dʒ'], ['dz', 'd z'], ['ch', 'x'], ['č', 'tʃ'], ['š', 'ʃ'], ['ž', 'ʒ'], ['ŭ', 'w'], ['ś', 'ɕ'], ['ć', 'tɕ'],
  ['ź', 'ʑ'], ['ń', 'ɲ'], ['ł', 'l'], ['h', 'ɣ'], ['c', 't s'], ['i(?=[aeou])', 'j'], ['j', 'j'], ['y', 'ɨ'], ['e', 'ɛ'],
  ['o', 'ɔ'], ['r', 'r'],
];
// Azerbaijani in its Latin alphabet: ə [æ], ı [ɯ], q mostly [g], c [dʒ]
L.az = [
  ['ç', 'tʃ'], ['ş', 'ʃ'], ['ğ', 'ɣ'], ['ı', 'ɯ'], ['ö', 'ø'], ['ü', 'y'], ['ə', 'æ'], ['c', 'dʒ'], ['j', 'ʒ'], ['x', 'x'],
  ['q', 'g'], ['y', 'j'], ['r', 'ɾ'], ['h', 'h'],
];
// Catalan (Central): ny, ll, ix, tx, soft g and j [ʒ], v [b], silent h
L.ca = [
  ['l·l', 'l'], ['ny', 'ɲ'], ['ll', 'ʎ'], ['ix', 'ʃ'], ['tx', 'tʃ'], ['t[jg]', 'dʒ'], ['ig' + END, 'tʃ'],
  ['qu(?=[eiéèí])', 'k'], ['qu', 'k w'], ['gu(?=[eiéèí])', 'g'], ['g(?=[eiéèí])', 'ʒ'], ['j', 'ʒ'],
  ['c(?=[eiéèí])', 's'], ['x', 'ʃ'], ['v', 'b'], ['rr', 'r'], ['(?<![a-zà-ÿ])r', 'r'], ['r', 'ɾ'], ['h', ''], ['à', 'a'],
  ['è', 'ɛ'], ['é', 'e'], ['[íï]', 'i'], ['ò', 'ɔ'], ['ó', 'o'], ['[úü]', 'u'],
];
// Pashto as the anthem is romanised: ê the schwa, macrons long, ṯ and ṟ the retroflexes
L.ps = [
  ['kh', 'x'], ['gh', 'ɣ'], ['sh', 'ʃ'], ['zh', 'ʒ'], ['ch', 'tʃ'], ['ts', 't s'], ['dz', 'd z'], ['ê', 'ə'], ['ā', 'a'],
  ['ē', 'e'], ['ī', 'i'], ['ū', 'u'], ['ṟ', 'ɾ'], ['ṯ', 't'], ['ḍ', 'd'], ['ṇ', 'n'], ['q', 'q'], ['j', 'dʒ'],
  ['ay(?!' + V + '|[āīūē])', 'a ɪ'], ['y', 'j'], ['r', 'r'],
];

const compiled = {};
function rules(lang) {
  if (!compiled[lang]) {
    const own = L[lang] || [];
    compiled[lang] = own.concat(BASE).map(([re, out]) => [new RegExp(re, 'uy'), out]);
  }
  return compiled[lang];
}

// Vietnamese: drop the five tone marks, keep the marks that change a vowel (circumflex, breve, horn)
function viPrep(s) {
  return s.normalize('NFD').replace(/[̣̀́̃̉]/g, '').normalize('NFC');
}
// Burmese: the tone marks go, the breve (weak syllable) stays
function myPrep(s) {
  return s.normalize('NFD').replace(/[̣̀́̄]/g, '').normalize('NFC');
}
const PREP = { vi: viPrep, my: myPrep };

/** Read one word by rules: the pieces (its score syllables) in, one phoneme list per piece out. */
function readWord(lang, pieces) {
  const prep = PREP[lang] || ((s) => s);
  const texts = pieces.map((p) => prep(p.toLowerCase().normalize('NFC')).replace(/[.,;:!?¡¿"“”«»()…—–]/g, '')
    .replace(/\s+/g, ' '));
  const word = texts.join('');
  const R = rules(lang);
  const out = [];
  let a = 0;
  for (const t of texts) {
    const b = a + t.length, toks = [];
    let i = a;
    while (i < b) {
      let hit = false;
      for (const [re, rep] of R) {
        re.lastIndex = i;
        const m = re.exec(word);
        if (!m || m.index !== i || m[0].length === 0 || i + m[0].length > b) continue;
        const o = rep.includes('$1') ? rep.replace('$1', readOne(lang, m[1])) : rep;
        if (o) toks.push(...o.split(' ').filter(Boolean));
        i += m[0].length;
        hit = true;
        break;
      }
      if (!hit) {
        // a letter no rule knows: its base letter (é -> e), else nothing
        const base = word[i].normalize('NFD').replace(/[̀-ͯ]/g, '');
        if (base && base !== word[i] && /[a-z]/.test(base)) {
          const r = BASE.find(([re]) => new RegExp('^' + re + '$', 'u').test(base));
          if (r && r[1]) toks.push(...r[1].split(' '));
        } else if (/\p{L}/u.test(word[i])) unknown.add(lang + ':' + word[i]);
        i++;
      }
    }
    out.push(toks.filter((t, k) => k === 0 || t !== toks[k - 1] || VOWELS.has(t)).map(seg));
    a = b;
  }
  return out;
}
function readOne(lang, letter) {
  for (const [re, rep] of rules(lang)) {
    if (rep.includes('$1')) continue;
    re.lastIndex = 0;
    const m = re.exec(letter);
    if (m && m[0] === letter) return rep;
  }
  return letter;
}
export const unknown = new Set();

/* ------------------------------------------------------------------ phonemes -> one sung syllable */

/** One note's phonemes as a CHIMERA syllable: the consonants before the vowel, the vowel (a diphthong CHIMERA knows
 *  stays one nucleus; a close vowel next to another vowel becomes a glide), the consonants after. */
export function shape(segs) {
  segs = segs.filter((s) => s.ipa);
  let vi = segs.map((s, i) => (isVowel(s) ? i : -1)).filter((i) => i >= 0);
  if (!vi.length) {
    // no vowel (a lone consonant on a note): sing a schwa after the first consonant
    const k = Math.min(1, segs.length);
    segs = segs.slice(0, k).concat([{ ipa: 'ə' }], segs.slice(k));
    vi = [k];
  }
  const first = vi[0], last = vi[vi.length - 1];
  const onset = segs.slice(0, first), coda = segs.slice(last + 1);
  // vowels and anything between them (a consonant between two vowels on one note is kept with the later vowel)
  let vs = segs.slice(first, last + 1);
  const inner = [];
  vs = vs.filter((s) => (isVowel(s) ? true : (inner.push(s), false)));
  // collapse a vowel repeated (aa, ii) and the same vowel nasal or not
  const q = (v) => ({ ɛ: 'e', ɔ: 'o', ɪ: 'i', ʊ: 'u' }[v] || v);
  vs = vs.filter((s, i) => i === 0 || q(s.ipa) !== q(vs[i - 1].ipa));
  while (vs.length > 2) {
    const g = CLOSE[vs[0].ipa];
    if (g) { onset.push({ ipa: g }); vs.shift(); continue; }
    const h = CLOSE[vs[vs.length - 1].ipa];
    if (h) { coda.unshift({ ipa: h }); vs.pop(); continue; }
    vs.splice(1, 1);
  }
  let nucleus = vs[0];
  if (vs.length === 2 && inner.length) {
    // two vowels with a consonant between them on one note (two syllables the lyrics put on one note): a weak or
    // close first vowel gives way to the second (Burmese tă·yā -> [tja], Arabic ti wa-l -> [twal]); else the first
    // holds and the rest is its coda
    if (CLOSE[vs[0].ipa] || vs[0].ipa === 'ə') { onset.push(...inner); nucleus = vs[1]; }
    else coda.unshift(...inner);
  } else if (vs.length === 2) {
    const [x, y] = vs, pair = NUCLEI[x.ipa + y.ipa];
    if (pair) nucleus = { ...x, ipa: pair, nasalized: x.nasalized || y.nasalized || undefined };
    else if (CLOSE[x.ipa]) { onset.push({ ipa: CLOSE[x.ipa] }); nucleus = y; }
    else if ((y.ipa === 'ə' || y.ipa === 'ɐ') && x.ipa !== 'ə') nucleus = x;
    else if (CLOSE[y.ipa]) { nucleus = x; coda.unshift({ ipa: CLOSE[y.ipa] }); }
    else if (MIDOPEN_FRONT.has(x.ipa)) { onset.push({ ipa: 'j' }); nucleus = y; }
    else if (MIDOPEN_BACK.has(x.ipa)) { onset.push({ ipa: 'w' }); nucleus = y; }
    else nucleus = x;
  } else if (inner.length) coda.unshift(...inner);
  nucleus = { ...nucleus, stress: 1 };
  if (!nucleus.nasalized) delete nucleus.nasalized;
  return { onset: onset.map(clean), nucleus: clean(nucleus), coda: coda.map(clean) };
}
function clean(s) {
  const o = {};
  for (const [k, v] of Object.entries(s)) if (v !== undefined && v !== false) o[k] = v;
  return o;
}

// CHIMERA supplies its own aspiration when a stop has no explicit setting. In
// these readings plain stops lack the puff of air marked by ʰ. Set false after
// shape() has cleaned the segments, or it gets dropped along with unused flags.
const PLAIN_STOPS = new Set(['id', 'ms', 'fil', 'sw', 'ko-RR', 'ko-MR', 'th']);
function sungShape(lang, segs) {
  const syl = shape(segs);
  if (PLAIN_STOPS.has(lang)) {
    for (const c of [...syl.onset, ...syl.coda]) {
      if (/^(p|t|k|ts|tɕ|tʃ|c)$/.test(c.ipa) && c.aspirated == null) c.aspirated = false;
    }
  }
  // Start an aspirated Thai onset early enough for the vowel to land on
  // the beat. Limit the time taken from the preceding note in quick runs.
  if (lang === 'th' && syl.onset.some((c) => c.aspirated)) {
    syl.voiceLag = 0.05;
    syl.onsetShare = 0.45;
  }
  return syl;
}

/* ------------------------------------------------------------------ a word read by CHIMERA, shared over the pieces */

/** CHIMERA read the word as `syls` (its own syllables); the score sings it as `pieces`. Share the phonemes out:
 *  as many syllables as pieces: one each; more: neighbours merge into one note (the piece with the most vowel letters
 *  takes two); fewer: the pieces left over hold the vowel before (null: a melisma). */
export function align(syls, pieces) {
  const parts = syls.map((s) => [...s.onset, s.nucleus, ...s.coda]);
  const n = pieces.length;
  if (!parts.length) return pieces.map(() => null);
  while (parts.length > n) {
    // merge the pair whose pieces have the most vowel letters left to give
    let best = 0, bestScore = -Infinity;
    for (let k = 0; k < parts.length - 1; k++) {
      const p = pieces[Math.min(k, n - 1)] || '';
      const score = (p.match(/[aeiouyäöüåæøéèêáíóúаеёиоуыэюяіїє]/giu) || []).length + k * 1e-3;
      if (score > bestScore) { bestScore = score; best = k; }
    }
    parts.splice(best, 2, parts[best].concat(parts[best + 1]));
  }
  // the dictionary syllabifies by its own rules (Aus-tra-lians as ɔ·stɹeɪ·...): a piece that ends in a consonant
  // letter keeps a consonant, a piece that starts with a vowel letter takes none
  const VL = /[aeiouyäöüåæøéèêáíóúаеёиоуыэюяіїє]/iu;
  for (let k = 0; k + 1 < parts.length && k + 1 < n; k++) {
    const a = parts[k], b = parts[k + 1], next = pieces[k + 1] || '', here = pieces[k] || '';
    const bOn = b.findIndex(isVowel);
    if (bOn <= 0) continue;
    const endsC = here && !VL.test(here.slice(-1)) && /\p{L}/u.test(here.slice(-1));
    const aHasCoda = a.length && !isVowel(a[a.length - 1]);
    if (VL.test(next[0] || '') && !/^[еёюяє]/iu.test(next)) a.push(...b.splice(0, bOn));
    else if (endsC && !aHasCoda) {
      const same = here.slice(-1).toLowerCase() === next[0].toLowerCase();
      if (same) a.push({ ...b[0] });                       // a doubled letter: both notes sing it
      else if (bOn >= 2) a.push(b.shift());
    }
  }
  const out = parts.map(shape);
  while (out.length < n) out.push(null);
  return out;
}

/* ------------------------------------------------------------------ the anthem's languages */

// per anthem-orchestra slug: the language of its lyrics, or [[from line, language], ...] where it changes
export const LANGS = {
  'argentina-anthem': 'es', 'colombia-anthem': 'es', 'mexico-anthem': 'es', 'peru-anthem': 'es',
  'venezuela-anthem': 'es', 'brazil-anthem': 'pt', 'portugal-anthem': 'pt-PT', 'france-anthem': 'fr',
  'belgium-anthem': 'fr', 'canada-anthem': [[1, 'en'], [11, 'fr']], 'germany-anthem': 'de', 'switzerland-anthem': 'de',
  'netherlands-anthem': 'nl', 'italy-anthem': 'it', 'vatican-anthem': 'la', 'denmark-anthem': 'da',
  'sweden-anthem': 'sv', 'norway-anthem': 'nb', 'finland-anthem': 'fi', 'poland-anthem': 'pl', 'romania-anthem': 'ro',
  'turkiye-anthem': 'tr', 'greece-anthem': 'el', 'ukraine-anthem': 'uk', 'russia-anthem': 'ru', 'bahrain-anthem': 'ar',
  'qatar-anthem': 'ar', 'saudi-arabia-anthem': 'ar', 'uae-anthem': 'ar', 'iraq-anthem': 'ar', 'iran-anthem': 'fa',
  'israel-anthem': 'he', 'china-anthem': 'zh', 'taiwan-anthem': 'zh', 'japan-anthem': 'ja',
  'south-korea-anthem': 'ko-RR', 'north-korea-anthem': 'ko-MR', 'friendly-father': 'ko-MR', 'thailand-anthem': 'th', 'laos-anthem': 'lo',
  'cambodia-anthem': 'km', 'myanmar-anthem': 'my', 'vietnam-anthem': 'vi', 'malaysia-anthem': 'ms',
  'brunei-anthem': 'ms', 'singapore-anthem': 'ms', 'indonesia-anthem': 'id', 'philippines-anthem': 'fil',
  'india-anthem': 'hi', 'ireland-anthem': 'ga', 'mongolia-anthem': 'mn',
  'new-zealand-anthem': [[1, 'mi'], [9, 'en']],
  'south-africa-anthem': [[1, 'zu'], [5, 'st'], [10, 'af'], [14, 'en']],
  'asean-anthem': 'en', 'australia-anthem': 'en', 'south-sudan-anthem': 'en', 'united-kingdom-anthem': 'en',
  'united-states-anthem': 'en', 'home': 'en', 'the-road-ahead': 'en', 'where-i-belong': 'en', 'we-are-singapore': 'en',
  'i-am-australian': 'en', 'pla-march': 'zh', 'wo-he-wo-de-zuguo': 'zh', 'wo-de-zuguo': 'zh', 'gechang-zuguo': 'zh',
  'without-the-communist-party': 'zh', 'learn-from-lei-feng': 'zh',
  'halo-halo-bandung': 'id', 'hari-merdeka': 'id', 'berkibarlah-benderaku': 'id',
  'maju-tak-gentar': 'id', 'ibu-kita-kartini': 'id', 'garuda-pancasila': 'id',
  'bagimu-negeri': 'id', 'tanah-airku': 'id', 'dari-sabang-sampai-merauke': 'id',
  'satu-nusa-satu-bangsa': 'id', 'keranamu-malaysia': 'ms',
  'malaysia-madani-rakyat-disantuni': 'ms',
  'algeria-anthem': 'ar', 'egypt-anthem': 'ar', 'kuwait-anthem': 'ar', 'morocco-anthem': 'ar', 'oman-anthem': 'ar',
  'sudan-anthem': 'ar', 'yemen-anthem': 'ar', 'austria-anthem': 'de', 'dr-congo-anthem': 'fr',
  'hungary-anthem': 'hu', 'kazakhstan-anthem': 'kk', 'ethiopia-anthem': 'am', 'bangladesh-anthem': 'bn',
  'pakistan-anthem': 'ur', 'uzbekistan-anthem': 'uz', 'kenya-anthem': 'sw', 'tanzania-anthem': 'sw',
  'nigeria-anthem': 'en', 'uganda-anthem': 'en',
  'angola-anthem': 'pt', 'cameroon-anthem': 'en', 'cape-verde-anthem': 'pt', 'chile-anthem': 'es', 'croatia-anthem': 'hr', 'curacao-anthem': 'pap', 'ecuador-anthem': 'es', 'ghana-anthem': 'en', 'haiti-anthem': 'fr', 'ivory-coast-anthem': 'fr', 'jordan-anthem': 'ar', 'lebanon-anthem': 'ar', 'mozambique-anthem': 'pt', 'nepal-anthem': 'ne', 'palestine-anthem': 'ar', 'panama-anthem': 'es', 'paraguay-anthem': 'es', 'scotland-anthem': 'en', 'senegal-anthem': 'fr', 'sri-lanka-anthem': 'si', 'tunisia-anthem': 'ar', 'uruguay-anthem': 'es', 'wales-anthem': 'cy',
  'afghanistan-anthem': 'ps', 'azerbaijan-anthem': 'az', 'belarus-anthem': 'be', 'bolivia-anthem': 'es', 'burkina-faso-anthem': 'fr', 'catalonia-anthem': 'ca', 'cuba-anthem': 'es', 'czechia-anthem': 'cs', 'dominican-republic-anthem': 'es', 'guatemala-anthem': 'es', 'internationale-anthem': 'fr', 'madagascar-anthem': 'mg', 'malawi-anthem': 'ny', 'mali-anthem': 'fr', 'niger-anthem': 'fr', 'puerto-rico-anthem': 'es', 'serbia-anthem': 'sr', 'somalia-anthem': 'so', 'syria-anthem': 'ar', 'zambia-anthem': 'en', 'zimbabwe-anthem': 'sn', 'olympic-anthem': 'el',
};
export function langOf(slug, line) {
  const l = LANGS[slug];
  if (!l) return null;
  if (typeof l === 'string') return l;
  let cur = l[0][1];
  for (const [from, code] of l) if (line >= from) cur = code;
  return cur;
}

// English words the CMU dictionary lacks, or syllabifies unlike the score (Aus-tra-li-an is three syllables there): their IPA,
// a dot between syllables. Used only where the score has as many pieces.
const EN_WORDS = {
  'australian': 'ɔ.ˈstɹeɪ.li.ən', 'bushie': 'ˈbʊʃ.i', 'namatjira': 'næ.mət.ˈdʒɪ.ɹə', 'waltzed': 'wɔltst',
  // On two notes the unstressed schwa drops out. Hold the final /i/ instead of putting a /j/ after /ɚ/.
  'every': 'ˈɛ.vɹi', 'history': 'ˈhɪs.tɹi', "history's": 'ˈhɪs.tɹiz'
};

/** One word's sung syllables: `pieces` are its score syllables (text as printed). `chimera(fn, args)` calls the
 *  engine's JSON interface. Returns one {onset, nucleus, coda} per piece (null: hold the vowel before). */
export function readPieces(lang, pieces, chimera) {
  // "‿": two syllables on one note (build/lyrics); Chinese sings the first, the others read them as one
  const bare = pieces.map((p) => (lang === 'zh' ? p.split('‿')[0] : p.replace(/‿/g, '')).replace(/[.,;:!?¡¿"“”«»()…—–]/g, '').trim());
  if (lang === 'en' || lang === 'ru') {
    const word = bare.join('').replace(/[’`]/g, "'");
    const fixed = lang === 'en' && EN_WORDS[word.toLowerCase()];
    if (fixed) {
      const read = ipaSyllables(fixed);
      if (read.length === bare.length) return read.map((s) => shape([...s.onset, ...s.nucleus, ...s.coda]));
    }
    const syls = word.replace(/['\-]/g, '') ? chimera('lyricsToSyllables', { text: word }) : [];
    return align(syls.filter((s) => !s.melisma), bare);
  }
  if (lang === 'zh') {
    // pinyin, one syllable per piece, its tone marks (if any) left out: read with the first (level) tone, the melody
    // carries the pitch
    return bare.map((p) => {
      const py = p.toLowerCase().normalize('NFD').replace(/u\u0308/g, 'v').replace(/[^a-z]/g, '');
      const s = py ? chimera('lyricsToSyllables', { text: py + '1' }) : [];
      if (s.length !== 1) return shape(readWord('ms', [p])[0]);
      // Keep the pinyin reader's delay from consonant release to voicing.
      // The player still budgets onset time according to playback speed.
      const { onset, nucleus, coda, closing, nasalLead, voiceLag } = s[0];
      return { onset, nucleus, coda, closing, nasalLead, voiceLag };
    });
  }
  return readWord(lang, bare).map((segs) => sungShape(lang, segs));
}

/** Two syllables the lyrics put on one note ("na u" for 나 + 우, "norae"): both of them per piece, else null. Only for
 *  Korean, whose romanisations write one vowel a syllable (the glides are consonants in its rules), so two vowels are
 *  two syllables; vocal.mjs sings each on half the note. Elsewhere shape() makes one syllable of them. */
export function twoOnANote(lang, pieces) {
  if (!lang.startsWith('ko')) return pieces.map(() => null);
  return readWord(lang, pieces).map((segs) => {
    const v = segs.flatMap((s, i) => (isVowel(s) ? [i] : []));
    if (v.length !== 2) return null;
    const cut = Math.max(v[0] + 1, v[1] - 1);     // the consonant before the second vowel goes with it
    return [sungShape(lang, segs.slice(0, cut)), sungShape(lang, segs.slice(cut))];
  });
}

/* ------------------------------------------------------------------ a line written in IPA (build/ipa/<slug>.tsv) */

// IPA symbols CHIMERA has no target for, as the nearest it has (vowels, then consonants)
const IPA_MAP = { 'ɘ': 'ə', 'ɵ': 'ø', 'ʉ': 'y', 'ɜ': 'ə', 'ɞ': 'œ', 'ɶ': 'a', 'ʏ': 'y', 'ɚ': 'ɝ', 'ᵻ': 'ɨ', 'ɷ': 'ʊ',
  'ɡ': 'g', 'ɺ': 'ɾ', 'ɧ': 'ʃ', 'ʍ': 'w', 'ʜ': 'h', 'ʢ': 'ʕ', 'ʡ': 'ʔ', 'ǀ': 'k', 'ǁ': 'k', 'ǂ': 'k', 'ǃ': 'k',
  'ɠ': 'g', 'ʄ': 'ɟ', 'ɗ': 'd', 'ɓ': 'b', 'ʛ': 'g', 'ʟ': 'l', 'ɹ̠': 'ɹ', 'ʙ': 'b', 'ɥ': 'ɥ' };
const AFFRICATES = ['ts', 'dz', 'tʃ', 'dʒ', 'tɕ', 'dʑ', 'tʂ', 'dʐ', 'pf'];

/** One IPA line -> its syllables ({onset, nucleus, coda}): the transcription's dots, spaces and liaisons mark where
 *  syllables meet; stress, tone and length marks go; a vowel marked non-syllabic (̯) joins its neighbour's nucleus. */
export function ipaSyllables(line, oneSyllableWords = false) {
  // a click letter standing alone (ǀ ǁ) is the transcription's phrase bar (Bangladesh), not a click
  const s = line.replace(/(^|\s)[ǀǁ](?=\s|$)/gu, '$1 ').normalize('NFD').replace(/c\u0327/g, 'ç')
    .replace(/[\[\]\/¦|‖()⟨⟩«»"“”,;:!?…]/g, ' ').replace(/[ˈˌ'ːˑ˥˦˧˨˩⁰¹²³⁴⁵⁶⁷⁸⁹0-9ꜜꜛ↗↘]/g, '')
    .replace(/[̴̝̞̟̠̤̥̰̹̜̪̺̻̀́̂̄̋̌̏̆̈̊̽̚ˀʼˠˤʷ̚]/g, '')
    .replace(/[͜͡]/g, '');                 // tie bars: the affricate is read as one below
  const dotted = oneSyllableWords || /[.‿]/.test(line);
  const units = [];                                  // segments, with '.' for a syllable boundary
  const chars = [...s];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (/\s/.test(c)) { units.push(' '); continue; }
    if (c === '.' || c === '‿' || c === '-') { units.push('.'); continue; }
    let mark = '';
    while (i + 1 < chars.length && /[̀-ͯ]/.test(chars[i + 1])) mark += chars[++i];
    let base = IPA_MAP[c] || c;
    if (base === 'ʰ' || base === 'ʲ' || base === 'ʱ') {     // on the consonant before
      const prev = units[units.length - 1];
      if (prev && prev !== '.' && prev !== ' ') prev[{ 'ʰ': 'aspirated', 'ʲ': 'palatalized', 'ʱ': 'breathy' }[base]] = true;
      continue;
    }
    if (base === 'ˁ' || base === 'ˤ' || base === 'ʼ' || base === 'ʷ' || base === 'ˠ' || base === 'ⁿ' || base === 'ˀ') continue;
    const prev = units[units.length - 1];
    if (prev && prev !== '.' && prev !== ' ' && AFFRICATES.includes(prev.ipa + base)) { prev.ipa += base; continue; }
    if (prev && prev.ipa === 'ɟ' && base === 'ʝ') { prev.ipa = 'ʝ'; continue; }      // Spanish [ɟʝ]: the fricative
    if (prev && prev.ipa === 'ʔ' && !VOWELS.has(base)) units.pop();                    // pre-glottalised [ʔɓ]: the consonant
    const u = { ipa: base };
    if (mark.includes('̃')) u.nasalized = true;
    // non-syllabic: only beside a vowel (after a consonant it is the syllable's vowel: ˈbʁyːdɐ̯lɪç)
    if (mark.includes('\u032f') && prev && prev !== '.' && prev !== ' ' && VOWELS.has(prev.ipa)) u.glide = true;
    if (mark.includes('̩')) { units.push({ ipa: 'ə' }); }   // a syllabic consonant: sung on a schwa before it
    units.push(u);
  }
  // syllables: one nucleus each (a run of vowels whose others are non-syllabic); a boundary mark ends one
  const syl = [], vowel = (u) => VOWELS.has(u.ipa);
  let cur = [], hasNuc = false, word = 0;
  const close = () => { if (cur.length) { cur.word = word; syl.push(cur); } cur = []; hasNuc = false; };
  for (let k = 0; k < units.length; k++) {
    const u = units[k];
    if (u === ' ') { if (hasNuc) { close(); word++; } continue; }
    if (u === '.') { if (hasNuc) close(); continue; }
    if (vowel(u) && !u.glide) {
      const prev = cur[cur.length - 1];
      // vowels with no boundary written between them: one nucleus in a transcription that marks its syllables
      // (dots); in one that does not (spaces only), only a falling diphthong (ai, au, ou) is one
      const joined = prev && vowel(prev) && (dotted || prev.glide || u.glide || CLOSE[u.ipa]);
      if (hasNuc && !joined) {
        // a second nucleus with no boundary written: the consonants between go with the later vowel (the last one,
        // or a stop + liquid pair)
        let j = cur.length;
        while (j > 0 && !vowel(cur[j - 1])) j--;
        const cons = cur.slice(j);
        let take = cons.length ? 1 : 0;
        if (cons.length >= 2 && /^[pbtdkgfv]$/.test(cons[cons.length - 2].ipa) && /^[lrɾɹʁ]$/.test(cons[cons.length - 1].ipa)) take = 2;
        const carry = cur.splice(cur.length - take, take);
        close();
        cur = carry;
      }
      hasNuc = true;
    }
    cur.push(u);
  }
  close();
  // a syllable with no vowel of its own (a lone consonant between boundaries) joins its neighbour
  const out = [];
  for (const sy of syl) {
    if (!sy.some((u) => vowel(u))) {
      if (out.length) out[out.length - 1].push(...sy); else out.push(sy);
    } else if (out.length && !out[out.length - 1].some((u) => vowel(u))) { const w = sy.word; out[out.length - 1].push(...sy); out[out.length - 1].word = w; }
    else out.push(sy);
  }
  return out.map((sy) => {
    const vi = sy.findIndex((u) => vowel(u));
    let vj = vi;
    while (vj + 1 < sy.length && vowel(sy[vj + 1])) vj++;
    const strip = (u) => { const o = { ...u }; delete o.glide; return clean(o); };
    return { onset: sy.slice(0, vi).map(strip), nucleus: sy.slice(vi, vj + 1).map(strip), coda: sy.slice(vj + 1).map(strip), word: sy.word };
  });
}

// IPA as a romanisation would spell it, to compare a score syllable's letters with an IPA syllable
const LATIN = [['tɕ', 'ch'], ['dʑ', 'j'], ['tʃ', 'ch'], ['dʒ', 'j'], ['ʃ', 'sh'], ['ɕ', 'sh'], ['ʂ', 'sh'], ['ʒ', 'zh'],
  ['ʐ', 'zh'], ['ŋ', 'ng'], ['ɲ', 'ny'], ['θ', 'th'], ['ð', 'dh'], ['χ', 'kh'], ['x', 'kh'], ['ħ', 'h'], ['ʕ', ''],
  ['ʔ', ''], ['ɣ', 'gh'], ['ə', 'e'], ['ɐ', 'a'], ['ɑ', 'a'], ['æ', 'a'], ['ɛ', 'e'], ['ɔ', 'o'], ['ʌ', 'eo'],
  ['ɯ', 'eu'], ['ɨ', 'y'], ['ɤ', 'oe'], ['ʊ', 'u'], ['ɪ', 'i'], ['ø', 'o'], ['œ', 'oe'], ['ɾ', 'r'], ['ɹ', 'r'],
  ['ʁ', 'r'], ['ɫ', 'l'], ['ɭ', 'l'], ['ʎ', 'll'], ['β', 'b'], ['ʋ', 'v'], ['ɥ', 'u'], ['j', 'y'], ['ɦ', 'h'], ['ɰ', 'w'],
  ['ç', 'ch'], ['ɟ', 'gy'], ['ɸ', 'f'], ['ɮ', 'l'], ['ɬ', 'hl'], ['ʈ', 't'], ['ɖ', 'd'], ['ɳ', 'n'], ['ɻ', 'r'], ['q', 'q']];
function latinOf(segs) {
  let s = segs.map((u) => u.ipa + (u.aspirated ? 'h' : '')).join('');
  for (const [a, b] of LATIN) s = s.split(a).join(b);
  return s;
}
const letters = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}]/gu, '');
function sim(a, b) {         // 2 * longest common subsequence / total length
  if (!a || !b) return 0;
  const d = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let prev = 0;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = a[i - 1] === b[j - 1] ? prev + 1 : Math.max(d[j], d[j - 1]);
      prev = t;
    }
  }
  return 2 * d[b.length] / (a.length + b.length);
}

/** A lyric line's pieces (its score syllables) from its IPA: each piece takes one IPA syllable, two (an elision:
 *  "do I" on one note), or none (the transcription runs two notes' syllables into one, "gloire" for "gloi-re": the
 *  spelling reads that piece, `fallback(piece)`), chosen by a dynamic programme on how well the piece's letters match
 *  the syllable spelled out; then a consonant goes to the piece whose letters start or end with it. null when the
 *  IPA cannot be this line (its syllables far from the notes: a wrong match). */
export function readIpaLine(ipa, pieces, wordEnds, lang, fallback) {
  // Swahili prenasalized consonants need a nasal target the planner knows.
  // A standalone ⁿ before a syllable break already has its own score note.
  if (lang === 'sw') ipa = ipa.replace(/ᵑ/g, 'ŋ').replace(/ⁿ(?=[dz])/g, 'n');
  // Filipino -iw sustains the front vowel, then closes to w (not a rising /jʊ/).
  if (lang === 'fil') ipa = ipa.replace(/ɪʊ/g, 'ɪw');
  // languages of one-syllable words, transcribed without dots (Vietnamese): a word's vowels are one nucleus
  const syls = ipaSyllables(ipa, ['vi', 'th', 'lo', 'km', 'my', 'zh'].includes(lang));
  const n = pieces.length, m = syls.length;
  if (m < n - 2 || m > n + Math.max(2, Math.ceil(0.25 * n))) return null;
  const segs = syls.map((s) => [...s.onset, ...s.nucleus, ...s.coda]);
  const lat = segs.map(latinOf), pl = pieces.map(letters);
  const INF = 1e9, cost = [], from = [];
  for (let i = 0; i <= m; i++) { cost.push(new Array(n + 1).fill(INF)); from.push(new Array(n + 1).fill(null)); }
  cost[0][0] = 0;
  for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) {
    const c = cost[i][j];
    if (c >= INF) continue;
    const step = (di, dj, add, drop = false) => { if (i + di <= m && j + dj <= n && c + add < cost[i + di][j + dj]) { cost[i + di][j + dj] = c + add; from[i + di][j + dj] = [di, dj, drop]; } };
    if (j < n) {
      if (i < m) step(1, 1, 1 - sim(pl[j], lat[i]));
      if (i + 1 < m) step(2, 1, 1.35 - sim(pl[j], lat[i] + lat[i + 1]));
      step(0, 1, 1.1);                      // the piece read by its spelling
    }
    if (i < m && j > 0) step(1, 0, 1.2);    // a syllable no note sings: it joins the piece before
    // a syllable before the line's first note or after its last: Wikipedia's line runs on into the sung line before
    // or after (Tanzania's "mu.ᵑɡu i.ɓɑ.ri.ki" for "I-ba-ri-ki"): not sung here
    if (i < m && (j === 0 || j === n)) step(1, 0, 0.6, true);
  }
  const take = Array.from({ length: n }, () => []), own = new Array(n).fill(true);
  let i = m, j = n, exact = true;
  while (i > 0 || j > 0) {
    const [di, dj, drop] = from[i][j];
    if (dj === 1) { for (let k = i - di; k < i; k++) take[j - 1].push(k); own[j - 1] = di > 0; }
    else if (!drop) take[j - 1 < 0 ? 0 : j - 1].unshift(i - 1);
    if (!(di === 1 && dj === 1)) exact = false;
    i -= di; j -= dj;
  }
  const flat = take.map((ks, k) => (own[k] && ks.length ? ks.flatMap((x) => segs[x]) : null));
  // the consonants between two pieces' vowels split where their spelling best matches the letters that end the one
  // piece and start the next ("kop·si" [kop]·[si], "spa·thiou" [spa]·[θʝu], "det·står" [te]·[stɒ]); a tie keeps the
  // transcription's own split (a liaison: "lons·en" [lõ]·[zɑ̃])
  const VL = /[aeiouyäöüåæøéèêáíóúàìòùâîôûãõąęıа-яё]/iu;
  const tailC = (t) => { const m = t.match(/[^aeiouyäöüåæøéèêáíóúàìòùâîôûãõąęıа-яё]*$/iu); return m ? m[0] : ''; };
  const headC = (t) => { const m = t.match(/^[^aeiouäöüåæøéèêáíóúàìòùâîôûãõąęıа-яё]*/iu); return m ? m[0] : ''; };
  const suffix = (x, y) => { let k = 0; while (k < x.length && k < y.length && x[x.length - 1 - k] === y[y.length - 1 - k]) k++; return k; };
  const prefix = (x, y) => { let k = 0; while (k < x.length && k < y.length && x[k] === y[k]) k++; return k; };
  for (let k = 0; k + 1 < n; k++) {
    const a = flat[k], b = flat[k + 1];
    if (!a || !b || !pl[k] || !pl[k + 1]) continue;
    const aEnd = a.length - [...a].reverse().findIndex(isVowel), bOn = b.findIndex(isVowel);
    if (aEnd > a.length || bOn < 0) continue;
    const cl = [...a.slice(aEnd), ...b.slice(0, bOn)], here = tailC(pl[k]), next = headC(pl[k + 1]);
    let best = a.length - aEnd, score = -1;
    for (let cut = 0; cut <= cl.length; cut++) {
      const sc = suffix(latinOf(cl.slice(0, cut)), here) + prefix(latinOf(cl.slice(cut)), next) + (cut === a.length - aEnd ? 0.5 : 0);
      if (sc > score) { score = sc; best = cut; }
    }
    flat[k] = [...a.slice(0, aEnd), ...cl.slice(0, best)];
    flat[k + 1] = [...cl.slice(best), ...b.slice(bOn)];
  }
  const parts = flat.map((f, k) => (f ? sungShape(lang, f) : fallback ? fallback(pieces[k]) : null));
  return { parts, exact, n: m };
}

/** build/ipa/<slug>.tsv: lyric line (its syllables, space-separated) -> IPA */
export function ipaTable(dir, slug, readFile) {
  const out = new Map();
  let text;
  try { text = readFile(`${dir}/${slug}.tsv`, 'utf8'); } catch (e) { return out; }
  for (const row of text.split('\n')) {
    if (!row || row.startsWith('#')) continue;
    const [line, ipa] = row.split('\t');
    if (ipa) out.set(line.trim(), ipa.trim());
  }
  return out;
}
