'use strict';
// Island names (spec B3, FR-N1..N4): the comparison key, the format check, banned words and the default-name pool.
//
// API:
//   nameKey(s) -> string        NFKC -> lower case -> NFD minus combining marks -> đ to d -> whitespace runs to one
//                               space -> trimmed. Two names with the same key are the same name (FR-N3).
//   checkName(s, {banned}) -> {ok: true, name, key} | {ok: false, reason}
//                               reason: 'too_short' | 'too_long' | 'bad_chars' | 'banned_word'.
//                               name = s in NFC, whitespace runs collapsed to one space, trimmed; 3..24 code points;
//                               letters, digits, single spaces, '-', '.', '_', at least one letter or digit; never
//                               an invisible letter (the Hangul fillers U+115F, U+1160, U+3164, U+FFA0) nor U+2800,
//                               U+180E (review N6).
//                               A combining mark is allowed only right after a letter, at most 2 in a row (Thai vowel
//                               and tone signs, decomposed Vietnamese that NFC cannot compose); this keeps names in
//                               all 7 hub languages and still refuses "zalgo" stacks.
//                               banned: keys (see loadPool); one found anywhere in the name's key with spaces, '-',
//                               '.' and '_' removed refuses it ("A d.m-i n" is "admin").
//                               One script per name (review L5, UTS #39 "highly restrictive"): the letters' scripts
//                               (Common and Inherited ones: digits, spaces, punctuation, marks, the kana long mark,
//                               do not count) must be one, or fit one of Latin + Han + Hiragana + Katakana (Japanese),
//                               Latin + Han + Bopomofo (Chinese), Latin + Han + Hangul (Korean). Otherwise
//                               'banned_word' (its "That name is not allowed"): a Cyrillic 'А' in "Аdmin" passes
//                               neither the banned list nor uniqueness by key, since NFKC folds no look-alikes.
//   bannedIn(text, banned) -> bool  a banned key (see loadPool) found anywhere in the text's key with spaces, '-', '.'
//                               and '_' removed: what checkName refuses as 'banned_word', for any free text (a layout's
//                               sign words: hub/layouts.js).
//   checkDeviceName(s) -> {ok: true, name} | {ok: false, reason}   a machine's name as its owner sets it: the
//                               island-name rules (same characters, NFC, spaces collapsed) but 1..32 code points and no
//                               banned-word check (only the owner sees it).
//                               reason: 'too_short' | 'too_long' | 'bad_chars'.
//   loadPool(dir = __dirname) -> {names, banned}
//                               names: every "<Adjective> <Noun>" of names-adj.txt x names-noun.txt (adjective-major
//                               order), minus any that checkName refuses (a banned word across the two words);
//                               banned: names-banned.txt, each line put through nameKey and stripped of
//                               spaces/'-'/'.'/'_'. In all three files a blank line or a line starting with '#' is
//                               skipped.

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

// The scripts a letter is told apart by; a letter of none of them (and not Common/Inherited) counts as 'Other'.
const SCRIPTS = ['Latin', 'Cyrillic', 'Greek', 'Armenian', 'Georgian', 'Hebrew', 'Arabic', 'Syriac', 'Thaana',
  'Devanagari', 'Bengali', 'Gurmukhi', 'Gujarati', 'Oriya', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Sinhala',
  'Thai', 'Lao', 'Tibetan', 'Myanmar', 'Khmer', 'Mongolian', 'Ethiopic', 'Cherokee', 'Han', 'Hiragana', 'Katakana',
  'Bopomofo', 'Hangul'].map((n) => [n, new RegExp(`\\p{Script=${n}}`, 'u')]);
const NEUTRAL = /[\p{Script=Common}\p{Script=Inherited}]/u;
const MIXES = [['Latin', 'Han', 'Hiragana', 'Katakana'], ['Latin', 'Han', 'Bopomofo'], ['Latin', 'Han', 'Hangul']]
  .map((l) => new Set(l));
function oneScript(name) {
  const used = new Set();
  for (const ch of name) {
    if (!/\p{L}/u.test(ch) || NEUTRAL.test(ch)) continue;
    const hit = SCRIPTS.find(([, re]) => re.test(ch));
    used.add(hit ? hit[0] : 'Other');
  }
  return used.size <= 1 || MIXES.some((m) => [...used].every((x) => m.has(x)));
}

function bannedIn(text, banned = []) {
  const flat = squash(nameKey(text));
  for (const word of banned) if (word && flat.includes(word)) return true;
  return false;
}

function checkName(s, { banned = [] } = {}) {
  const name = String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const len = [...name].length;
  if (len < MIN_LEN) return { ok: false, reason: 'too_short' };
  if (len > MAX_LEN) return { ok: false, reason: 'too_long' };
  if (!goodChars(name)) return { ok: false, reason: 'bad_chars' };
  const key = nameKey(name);
  if (!oneScript(name) || bannedIn(name, banned)) return { ok: false, reason: 'banned_word' };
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
  const banned = readList(path.join(dir, 'names-banned.txt')).map((w) => squash(nameKey(w))).filter(Boolean);
  const names = [];
  // A default name obeys the rules an owner's own name does: one that spells a banned word is left out.
  for (const a of adjectives) for (const n of nouns) if (checkName(`${a} ${n}`, { banned }).ok) names.push(`${a} ${n}`);
  return { names, banned };
}

module.exports = { nameKey, checkName, bannedIn, checkDeviceName, loadPool, MIN_LEN, MAX_LEN, DEVICE_MAX_LEN };
