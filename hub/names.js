'use strict';
// Island names (spec B3, FR-N1..N4): the comparison key, the format check, banned words and the default-name pool.
//
// API:
//   nameKey(s) -> string        NFKC -> lower case -> NFD minus combining marks -> đ to d -> whitespace runs to one
//                               space -> trimmed. Two names with the same key are the same name (FR-N3).
//   checkName(s, {banned}) -> {ok: true, name, key} | {ok: false, reason}
//                               reason: 'too_short' | 'too_long' | 'bad_chars' | 'mixed_script' | 'banned_word'.
//                               name = s in NFC, whitespace runs collapsed to one space, trimmed; 3..24 code points;
//                               letters, digits, single spaces, '-', '.', '_', at least one letter or digit; never
//                               an invisible letter (the Hangul fillers U+115F, U+1160, U+3164, U+FFA0) nor U+2800,
//                               U+180E (review N6).
//                               A combining mark is allowed only right after a letter, at most 2 in a row (Thai vowel
//                               and tone signs, decomposed Vietnamese that NFC cannot compose); this keeps names in
//                               all 7 hub languages and still refuses "zalgo" stacks.
//                               banned: entries (see loadPool and bannedIn); a hit refuses the name ("A d.m-i n" is
//                               "admin").
//                               One script per name (review L5, N7; UTS #39 "highly restrictive"): the scripts of
//                               the letters and of the decimal digits other than 0-9 (Common and Inherited ones:
//                               ASCII and full-width digits, spaces, punctuation, marks, the kana long mark, do not
//                               count; every other script is its own) must be one, or fit one of Latin + Han +
//                               Hiragana + Katakana (Japanese), Han + Bopomofo (Chinese), Han + Hangul (Korean). Otherwise
//                               'mixed_script' ("use letters of one alphabet", QA H-08): a Cyrillic 'А' in "Аdmin"
//                               passes neither the banned list nor uniqueness by key, since NFKC folds no look-alikes.
//   bannedIn(text, banned) -> bool  what checkName refuses as 'banned_word', for any free text (a layout's sign words:
//                               hub/layouts.js). Entries are keys (nameKey, separators removed), marked by their first
//                               character: 'word' a stem found inside any one word or spelled by whole words in a row;
//                               '=word' whole sub-words only; '!word' an allowed real word that excuses a stem inside
//                               it. The policy is spelled out above bannedIn.
//   checkDeviceName(s) -> {ok: true, name} | {ok: false, reason}   a machine's name as its owner sets it: the
//                               island-name rules (same characters, NFC, spaces collapsed) but 1..32 code points and no
//                               banned-word check (only the owner sees it).
//                               reason: 'too_short' | 'too_long' | 'bad_chars'.
//   loadPool(dir = __dirname) -> {names, banned}
//                               names: every "<Adjective> <Noun>" of names-adj.txt x names-noun.txt (adjective-major
//                               order), minus any that checkName refuses (a banned word across the two words);
//                               banned: names-banned.txt, each line put through nameKey and stripped of
//                               spaces/'-'/'.'/'_', its '=' or '!' mark kept in front (see bannedIn). In all three
//                               files a blank line or a line starting with '#' is skipped.

const fs = require('node:fs');
const path = require('node:path');

const MIN_LEN = 3;
const MAX_LEN = 24;
const MAX_MARKS = 2;

function nameKey(s) {
  return String(s ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

// The banned-word comparison form: the key without spaces and the allowed punctuation.
const squash = (key) => key.replace(/[ ._-]/g, '');

// Review N6: characters that draw nothing, refused anywhere in a name: the Hangul fillers (letters of the Hangul
// script, \p{L}, so the checks below would let them through), the braille blank and the Mongolian vowel separator.
const INVISIBLE = /[\u115F\u1160\u3164\uFFA0\u2800\u180E]/u;

function goodChars(name) {
  if (!/[\p{L}\p{N}]/u.test(name) || INVISIBLE.test(name)) return false;
  let marks = 0;
  let prevLetter = false;
  for (const ch of name) {
    if (/\p{M}/u.test(ch)) {
      if (!prevLetter || ++marks > MAX_MARKS) return false;
      continue;
    }
    marks = 0;
    if (/\p{L}/u.test(ch)) prevLetter = true;
    else if (/[\p{N} ._-]/u.test(ch)) prevLetter = false;
    else return false;
  }
  return true;
}

// Every Unicode script but Common and Inherited, each its own bucket (review N7: no shared 'Other'), the usual ones
// first. A name a Node release does not know is left out; a letter of no listed script refuses the name.
const SCRIPTS = `Latin Han Hiragana Katakana Hangul Bopomofo Cyrillic Greek Armenian Georgian Hebrew Arabic Syriac Thaana
  Devanagari Bengali Gurmukhi Gujarati Oriya Tamil Telugu Kannada Malayalam Sinhala Thai Lao Tibetan Myanmar Khmer
  Mongolian Ethiopic Cherokee Adlam Ahom Anatolian_Hieroglyphs Avestan Balinese Bamum Bassa_Vah Batak Beria_Erfe
  Bhaiksuki Brahmi Braille Buginese Buhid Canadian_Aboriginal Carian Caucasian_Albanian Chakma Cham Chisoi Chorasmian
  Coptic Cuneiform Cypriot Cypro_Minoan Deseret Dives_Akuru Dogra Duployan Egyptian_Hieroglyphs Elbasan Elymaic Garay
  Glagolitic Gothic Grantha Gunjala_Gondi Gurung_Khema Hanifi_Rohingya Hanunoo Hatran Imperial_Aramaic
  Inscriptional_Pahlavi Inscriptional_Parthian Javanese Kaithi Kawi Kayah_Li Kharoshthi Khitan_Small_Script Khojki
  Khudawadi Kirat_Rai Lepcha Limbu Linear_A Linear_B Lisu Lycian Lydian Mahajani Makasar Mandaic Manichaean Marchen
  Masaram_Gondi Medefaidrin Meetei_Mayek Mende_Kikakui Meroitic_Cursive Meroitic_Hieroglyphs Miao Modi Mro Multani
  Nabataean Nag_Mundari Nandinagari New_Tai_Lue Newa Nko Nushu Nyiakeng_Puachue_Hmong Ogham Ol_Chiki Ol_Onal
  Old_Hungarian Old_Italic Old_North_Arabian Old_Permic Old_Persian Old_Sogdian Old_South_Arabian Old_Turkic
  Old_Uyghur Osage Osmanya Pahawh_Hmong Palmyrene Pau_Cin_Hau Phags_Pa Phoenician Psalter_Pahlavi Rejang Runic
  Samaritan Saurashtra Sharada Shavian Siddham Sidetic SignWriting Sogdian Sora_Sompeng Soyombo Sundanese Sunuwar
  Syloti_Nagri Tagalog Tagbanwa Tai_Le Tai_Tham Tai_Viet Tai_Yo Takri Tangsa Tangut Tifinagh Tirhuta Todhri
  Tolong_Siki Toto Tulu_Tigalari Ugaritic Vai Vithkuqi Wancho Warang_Citi Yezidi Yi Zanabazar_Square`
  .split(/\s+/).flatMap((n) => {
    try { return [[n, new RegExp(`\\p{Script=${n}}`, 'u')]]; } catch { return []; }
  });
const NEUTRAL = /[\p{Script=Common}\p{Script=Inherited}]/u;
// Latin mixes only with the Japanese scripts; Korean and Chinese names do not need it, and with it "Kiet ㅣsle" or
// "ㄒom Isle" could pass for Latin names (review N7).
const MIXES = [['Latin', 'Han', 'Hiragana', 'Katakana'], ['Han', 'Bopomofo'], ['Han', 'Hangul']]
  .map((l) => new Set(l));
// The script of a letter, or of a decimal digit other than 0-9 ('\u0966' is Devanagari); null for Common and Inherited
// characters (ASCII and full-width digits, which NFKC folds to ASCII in the key, the kana long mark), and for a letter
// of a script not listed above.
function scriptOf(ch) {
  if (!/[\p{L}\p{Nd}]/u.test(ch) || NEUTRAL.test(ch)) return null;
  const hit = SCRIPTS.find(([, re]) => re.test(ch));
  return hit ? hit[0] : null;
}
function oneScript(name) {
  const used = new Set();
  for (const ch of name) {
    if (!/[\p{L}\p{Nd}]/u.test(ch) || NEUTRAL.test(ch)) continue;
    const s = scriptOf(ch);
    if (s === null) return false;
    used.add(s);
  }
  return used.size <= 1 || MIXES.some((m) => [...used].every((x) => m.has(x)));
}

// A banned list sorted by kind once (lists are fixed arrays: loadPool's, or a test's).
const kinds = new WeakMap();
function kindsOf(banned) {
  let k = kinds.get(banned);
  if (!k) {
    k = { stems: [], whole: [], allowed: [] };
    for (const e of banned) {
      if (typeof e !== 'string' || !e) continue;
      if (e[0] === '=') { if (e.length > 1) k.whole.push(e.slice(1)); } else if (e[0] === '!') {
        if (e.length > 1) k.allowed.push(e.slice(1));
      } else k.stems.push(e);
    }
    k.longest = Math.max(0, ...k.stems.map((w) => w.length), ...k.whole.map((w) => w.length));
    kinds.set(banned, k);
  }
  return k;
}

// The banned-word policy (QA H-07, reviews I-1 and I-A, M-A, M-B, M-C):
//  - Words are cut at spaces and - . _ only. A stem is found anywhere INSIDE one word ("SuperAdmin", "dmmvui",
//    "OFFICIALhub"), and across words only when consecutive whole words spell it exactly ("Ad min", "Đ.ị.t m.ẹ"),
//    never across the gap inside other words ("Sad Minion", "Head Mint" pass).
//  - An allowed real word excuses a stem that lies inside it, when the allowed word starts and ends on a sub-word edge:
//    a word's ends, a case change, letters next to digits ("Badminton", "BadMinton", "BadmintonClub" pass;
//    "Therapists" is not "Therapist"). A hate number (88, 1488) in the same word excuses nothing ("Ashkenazi1488").
//  - A '=' entry matches only whole sub-words, alone or several in a row ("Dumas" passes '=duma', "DUMA Isle" not).
//  - Before any of it, Latin look-alikes NFKC keeps (dotless ı, small capitals) are folded to their letters. Only here:
//    nameKey, the stored uniqueness key, is unchanged.
const LOOKALIKE = {
  ı: 'i', ɪ: 'i', ᴀ: 'a', ʙ: 'b', ᴄ: 'c', ᴅ: 'd', ᴇ: 'e', ꜰ: 'f', ɢ: 'g', ʜ: 'h', ᴊ: 'j', ᴋ: 'k', ʟ: 'l',
  ᴍ: 'm', ɴ: 'n', ᴏ: 'o', ᴘ: 'p', ʀ: 'r', ꜱ: 's', ᴛ: 't', ᴜ: 'u', ᴠ: 'v', ᴡ: 'w', ʏ: 'y', ᴢ: 'z',
};
const LOOKALIKE_RE = new RegExp(`[${Object.keys(LOOKALIKE).join('')}]`, 'gu');
const HATE_NUMBER = /(?<!\d)(?:1488|88)(?!\d)/;
const EDGE = '\u0001'; // marks a sub-word edge inside a word until the word is read
const isUp = (c) => /\p{Lu}/u.test(c);
const isLow = (c) => /\p{Ll}/u.test(c);
const isLetter = (c) => /\p{L}/u.test(c);
const isDigit = (c) => /\p{Nd}/u.test(c);
// Whether a sub-word edge falls before base character b[i] (b: the base characters, marks kept on them).
function edgeBefore(b, i) {
  const [p, c, n, pp] = [b[i - 1], b[i], b[i + 1], b[i - 2]];
  return (isLow(p) && isUp(c)) || (isLetter(p) && isDigit(c)) || (isDigit(p) && isLetter(c)) ||
    (isUp(p) && isUp(c) && n !== undefined && isLow(n)) || // "DMMIsle": DMM | Isle
    (pp !== undefined && isUp(pp) && isUp(p) && isLow(c)); // "DMMvui": DMM | vui
}
// The words of a text: [{key, edges: Set of positions in key where a sub-word starts or ends (0 and key.length too)}].
function wordsOf(text) {
  const b = String(text ?? '').normalize('NFC').replaceAll(EDGE, '').replace(LOOKALIKE_RE, (c) => LOOKALIKE[c])
    .match(/\P{M}\p{M}*/gu) || [];
  const marked = b.map((c, i) => (i > 0 && edgeBefore(b, i) ? EDGE : '') + c).join('');
  return nameKey(marked).split(/[ ._-]+/).filter(Boolean).map((w) => {
    let key = '';
    const edges = new Set([0]);
    for (const ch of w) if (ch === EDGE) edges.add(key.length); else key += ch;
    edges.add(key.length);
    return { key, edges };
  }).filter((w) => w.key);
}
// Every index where sub occurs in s (overlaps included).
function at(s, sub) {
  const out = [];
  for (let i = s.indexOf(sub); i >= 0; i = s.indexOf(sub, i + 1)) out.push(i);
  return out;
}

function bannedIn(text, banned = []) {
  if (!Array.isArray(banned) || !banned.length) return false;
  const { stems, whole, allowed, longest } = kindsOf(banned);
  const words = wordsOf(text);
  for (const { key, edges } of words) {
    const hate = HATE_NUMBER.test(key);
    const covers = hate ? [] : allowed.flatMap((a) => at(key, a).filter((j) => edges.has(j) && edges.has(j + a.length))
      .map((j) => [j, j + a.length]));
    for (const st of stems) {
      if (at(key, st).some((i) => !covers.some(([s0, s1]) => s0 <= i && i + st.length <= s1))) return true;
    }
  }
  // Across words: consecutive whole words spelling a stem; consecutive whole sub-words spelling a '=' entry.
  const runs = (units, list) => units.some((_, i) => {
    let run = '';
    for (let j = i; j < units.length && run.length < longest; j++) if (list.includes(run += units[j])) return true;
    return false;
  });
  if (runs(words.map((w) => w.key), stems)) return true;
  const subs = words.flatMap(({ key, edges }) => {
    const e = [...edges].sort((x, y) => x - y);
    return e.slice(1).map((end, i) => key.slice(e[i], end));
  });
  return runs(subs, whole);
}

function checkName(s, { banned = [] } = {}) {
  const name = String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const len = [...name].length;
  if (len < MIN_LEN) return { ok: false, reason: 'too_short' };
  if (len > MAX_LEN) return { ok: false, reason: 'too_long' };
  if (!goodChars(name)) return { ok: false, reason: 'bad_chars' };
  const key = nameKey(name);
  if (!oneScript(name)) return { ok: false, reason: 'mixed_script' };
  if (bannedIn(name, banned)) return { ok: false, reason: 'banned_word' };
  return { ok: true, name, key };
}

const DEVICE_MAX_LEN = 32;
function checkDeviceName(s) {
  const name = String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const len = [...name].length;
  if (len < 1) return { ok: false, reason: 'too_short' };
  if (len > DEVICE_MAX_LEN) return { ok: false, reason: 'too_long' };
  if (!goodChars(name)) return { ok: false, reason: 'bad_chars' };
  return { ok: true, name };
}

function readList(file) {
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
}

function loadPool(dir = __dirname) {
  const adjectives = readList(path.join(dir, 'names-adj.txt'));
  const nouns = readList(path.join(dir, 'names-noun.txt'));
  const banned = readList(path.join(dir, 'names-banned.txt')).map((line) => {
    const mark = line[0] === '=' || line[0] === '!' ? line[0] : '';
    const key = squash(nameKey(line.slice(mark.length)));
    return key ? mark + key : '';
  }).filter(Boolean);
  const names = [];
  // A default name obeys the rules an owner's own name does: one that spells a banned word is left out.
  for (const a of adjectives) for (const n of nouns) if (checkName(`${a} ${n}`, { banned }).ok) names.push(`${a} ${n}`);
  return { names, banned };
}

module.exports = { nameKey, checkName, bannedIn, checkDeviceName, loadPool, scriptOf, MIN_LEN, MAX_LEN, DEVICE_MAX_LEN };
