import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { nameKey, checkName, checkDeviceName, loadPool, scriptOf, bannedIn } = require('../hub/names.js');
const { openData } = require('../hub/data.js');

const HUB_DIR = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'hub');
const fresh = () => openData(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hub-names-')), 'hub.sqlite'));
let subN = 0;
function addIsland(db, name) {
  const u = db.createUser({ googleSub: 'sub-' + ++subN, email: `u${subN}@example.com`,
    accountSecretEnc: new Uint8Array([1]), now: 1000 });
  db.raw.prepare(`INSERT INTO islands(id, user_id, name, name_key, color, created_at, last_active_at)
                  VALUES(?,?,?,?,?,?,?)`).run('i' + subN, u.id, name, nameKey(name), '#88aa66', 1000, 1000);
}

test('nameKey folds case, accents, đ and spaces', () => {
  assert.equal(nameKey('  Đảo   Xanh '), 'dao xanh');
  assert.equal(nameKey('ＡＢＣ'), 'abc');
  assert.equal(nameKey('Café'), 'cafe'); // decomposed accent
  assert.equal(nameKey('Ünïcödé\tTest'), 'unicode test');
  assert.equal(nameKey('Đđ'), 'dd');
});

test('checkName accepts 3..24 code points and rejects 2 and 25', () => {
  assert.deepEqual(checkName('Abc'), { ok: true, name: 'Abc', key: 'abc' });
  assert.equal(checkName('A'.repeat(24)).ok, true);
  assert.deepEqual(checkName('Ab'), { ok: false, reason: 'too_short' });
  assert.deepEqual(checkName('A'.repeat(25)), { ok: false, reason: 'too_long' });
  assert.deepEqual(checkName(''), { ok: false, reason: 'too_short' });
  assert.deepEqual(checkName('   '), { ok: false, reason: 'too_short' });
  // trimmed and space-collapsed before counting
  assert.deepEqual(checkName('  Đảo   Xanh  '), { ok: true, name: 'Đảo Xanh', key: 'dao xanh' });
  assert.deepEqual(checkName('  Ab  '), { ok: false, reason: 'too_short' });
  // counted by code point: 24 CJK characters / 24 astral letters are fine
  assert.equal(checkName('島'.repeat(24)).ok, true);
  assert.equal(checkName('𝐀'.repeat(24)).ok, true);
  assert.equal(checkName('𝐀'.repeat(25)).reason, 'too_long');
  assert.equal(checkName(null).reason, 'too_short');
});

test('checkName rejects emoji, control characters, a slash, and a name of only dots', () => {
  for (const bad of ['Isle 🌴', 'Isle\u0007x', 'Isle\u0000x', 'Is\u200ble', 'Isle/Two', 'Isle<b>', '...', '- _ .',
    'Isle!', 'Zalgo\u0301\u0301\u0301\u0301', '\u0301Isle']) {
    assert.deepEqual(checkName(bad), { ok: false, reason: 'bad_chars' }, JSON.stringify(bad));
  }
  for (const good of ['Isle-2', 'Mr. Fox', 'snake_case', 'Đảo Xanh', 'みどりの島', '초록 섬', 'Isla Ñandú',
    'เกาะสีเขียว', 'Café Isle']) {
    assert.equal(checkName(good).ok, true, good);
  }
  // decomposed input is stored composed
  assert.equal(checkName('Café Isle').name, 'Café Isle');
});

test('checkName finds a banned word inside a name and across spaces', () => {
  const banned = ['admin', 'ditme'];
  assert.deepEqual(checkName('Admin Isle', { banned }), { ok: false, reason: 'banned_word' });
  assert.deepEqual(checkName('Theadministrator', { banned }), { ok: false, reason: 'banned_word' });
  assert.deepEqual(checkName('A d m i n', { banned }), { ok: false, reason: 'banned_word' });
  assert.deepEqual(checkName('Ad.min', { banned }), { ok: false, reason: 'banned_word' });
  assert.deepEqual(checkName('ÁDMÍN', { banned }), { ok: false, reason: 'banned_word' });
  assert.deepEqual(checkName('Địt mẹ', { banned }), { ok: false, reason: 'banned_word' });
  assert.equal(checkName('Calm Meadow', { banned }).ok, true);
  assert.equal(checkName('Admin Isle').ok, true); // no list given
});

// QA H-07: short or ambiguous entries were found inside ordinary words ("rapist" in "Therapist", "nazi" in "Ignazio").
// They now match whole words only ('=word': one word, or several words spelling it together), long ones
// still match anywhere except inside an allowed word ('!word').
test('H-07: innocent names that hold a banned word inside another word pass the real list', () => {
  const { banned } = loadPool(HUB_DIR);
  for (const good of ['Therapist Cove', 'Dumas Isle', 'Ignazio Isle', 'Nazira Garden', 'Staffordshire',
    'Claudette Bay', 'Shitake Farm', 'Badminton Club', 'Philanthropic Bay', 'Edit Me Isle', 'Scunthorpe',
    'Fire Retardant', 'Supportive Shore', 'Officially Cozy', 'Pussycat Bay', 'Dumel Isle', 'Wild Mmm Bay']) {
    assert.equal(checkName(good, { banned }).ok, true, good);
    assert.equal(bannedIn(good, banned), false, 'sign text ' + good);
  }
});

test('H-07: the obvious evasions are still refused: case, accents, separators, joins, listed plurals, compounds', () => {
  const { banned } = loadPool(HUB_DIR);
  for (const bad of [
    // whole-word entries: alone, with case/accents, split by spaces or - . _, spelled across words, a listed plural
    'Admin Isle', 'A d m i n', 'Ad.min', 'ÁDMÍN', 'ad_min-isle', 'Admins Bay', 'Staff Isle', 'Hub Support',
    'Official Isle', 'Claude Bay', 'Nazi Isle', 'Nazis', 'N a z i', 'Anthropic', 'Duma Isle', 'Du Ma Isle',
    'Địt mẹ', 'Đ.ị.t m.ẹ', 'Đụ má mày', 'D m m', 'Vcl Isle', 'V.K.L',
    // substring entries: anywhere, also glued to other words, and an allowed word does not shield its neighbours
    'Theadministrator', 'Fuckland', 'Shit Isle', 'Shithead', 'Rapist Cove', 'Serialrapist', 'Therapist Rapist',
    'Scunt Isle', 'Scunthorpe Fuck', 'Con Cặc', 'Cái lồn', 'Terrarium Staff', 'Myterrarium',
  ]) {
    assert.deepEqual(checkName(bad, { banned }), { ok: false, reason: 'banned_word' }, bad);
    assert.equal(bannedIn(bad, banned), true, 'sign text ' + bad);
  }
});

// Reviews I-1, I-A, M-A, M-B, M-C: the banned-word policy as a table, against the real lists, for island names and
// sign text alike (hub/names.js bannedIn). A stem is found inside any one word, glued in any case; across words only
// when whole words spell it; an allowed real word excuses a stem inside it unless a hate number is glued on; Latin
// look-alikes NFKC keeps are folded first.
const POLICY = {
  refused: {
    'glued compounds and digits (I-1)': ['SuperAdmin', 'HubAdmin', 'TheAdmin', 'AdminTeam', 'Admin1', 'ClaudeBot',
      'ClaudeAI', 'Claude1', 'Anthropic1', 'AnthropicLabs', 'OfficialHub', 'SupportTeam', 'Support1', 'StaffOnly',
      'Nazi88', 'Nazi1488', 'NaziParty', 'Dume123', 'Dmm1', 'Vcl2', 'Ditmemay1', 'DMMIsle', 'BadmintonAdmin',
      'Ignazio Nazi', 'ĐịtMẹ', 'Isle4Nazi', 'superadmin', 'claudebot', 'naziparty', 'hubadmin2'],
    'glued lower case (I-A)': ['dmmvui', 'Dmmvui', 'Đmmvui', 'dmmm', 'Vclqua', 'Vcllll', 'Dumemay', 'dumevui',
      'Vklthat', 'officialhub', 'supportteam', 'staffonly'],
    'ALL CAPS glued to lower case (I-A)': ['DMMvui', 'VCLqua', 'VCLLL', 'DCMisland', 'OFFICIALhub', 'SUPPORTteam',
      'STAFFonly'],
    'a hate number glued to an allowed word (M-B)': ['Ashkenazi1488', 'Claudel88', 'Nazira88', 'Badminton88'],
    'Latin look-alikes (M-C)': ['Admın', 'ᴀᴅᴍɪɴ', 'Nazı88', 'Officialɪ', 'ᴄʟᴀᴜᴅᴇ Bay'],
  },
  passes: {
    'real words that hold a stem': ['Badminton', 'BadMinton', 'Badminton2', 'BadmintonClub', 'Claudette',
      'ClaudetteBay', 'Claudel Bay', 'Ignazio', 'Staffordshire', 'Philanthropic', 'PhilAnthropic', 'Misanthropic Isle',
      'Ashkenazi Cove', 'Officially Cozy', 'Supportive Shore', 'DumasIsle', 'EditMe'],
    'no stem across the gap inside two words (M-A)': ['Sad Minion', 'Mad Mint', 'Brad Minh', 'Head Mint',
      'Glad Minds', 'Road Mine', 'Vlad Minh', 'Dev Clan'],
    'ordinary Vietnamese names': ['Nguyễn Văn Minh', 'NguyenVanMinh', 'Kiệt Island', 'KiệtIsland', 'Đảo Mây',
      'Trần Đức Mạnh', 'Đoàn Kim Minh', 'Vũ Cao Long', 'ĐẢO NẮNG', 'Kiet2Island'],
    'numbers alone': ['Isle 42', 'Cove2Cove', 'Isle 88'],
  },
};
for (const [group, list] of Object.entries(POLICY.refused)) {
  test(`banned-word policy: refused: ${group}`, () => {
    const { banned } = loadPool(HUB_DIR);
    for (const bad of list) {
      assert.deepEqual(checkName(bad, { banned }), { ok: false, reason: 'banned_word' }, bad);
      assert.equal(bannedIn(bad, banned), true, 'sign text ' + bad);
    }
  });
}
for (const [group, list] of Object.entries(POLICY.passes)) {
  test(`banned-word policy: passes: ${group}`, () => {
    const { banned } = loadPool(HUB_DIR);
    for (const good of list) {
      assert.equal(checkName(good, { banned }).ok, true, good);
      assert.equal(bannedIn(good, banned), false, 'sign text ' + good);
    }
  });
}

test('H-07: entry marks: =word is whole words only, !word shields a word from substring entries', () => {
  const banned = ['=staff', 'rapist', '!therapist'];
  assert.equal(checkName('Staffordshire', { banned }).ok, true);
  assert.equal(checkName('Staff Room', { banned }).ok, false);
  assert.equal(checkName('St.aff Room', { banned }).ok, false, 'a separator inside the word');
  assert.equal(checkName('Sta Ff Room', { banned }).ok, false, 'two words that spell it');
  assert.equal(checkName('Staffs Room', { banned }).ok, true, 'a plural is matched only when listed');
  assert.equal(checkName('Therapist Cove', { banned }).ok, true);
  assert.equal(checkName('Therapists Cove', { banned }).ok, false, 'only the exact allowed word is shielded');
  assert.equal(checkName('Therapist-rapist', { banned }).ok, false);
  assert.equal(checkName('Therapist Rap Ist', { banned }).ok, false, 'a substring entry across words');
  // a '=' entry matches whole sub-words: cut at case changes and at digits too (review I-1)
  assert.equal(checkName('StaffRoom', { banned }).ok, false, 'lower -> Upper');
  assert.equal(checkName('Staff9 Room', { banned }).ok, false, 'letter -> digit');
  assert.equal(checkName('9Staff Room', { banned }).ok, false, 'digit -> letter');
  assert.equal(checkName('STAFFRoom', { banned }).ok, false, 'an acronym before a capitalised word');
  assert.equal(checkName('staffroom', { banned }).ok, true, 'one lower-case word is one word');
  assert.equal(checkName('TherapistCove', { banned }).ok, true, 'the allowed word as a word of its own');
});

test('every pool name passes checkName and has a unique key', () => {
  const { names, banned } = loadPool(HUB_DIR);
  assert.equal(names.length, 4096);
  assert.ok(banned.length > 10);
  const keys = new Set();
  for (const n of names) {
    const r = checkName(n, { banned });
    assert.equal(r.ok, true, `${n}: ${r.reason}`);
    assert.equal(r.name, n);
    assert.ok([...n].length <= 21, n);
    keys.add(r.key);
  }
  assert.equal(keys.size, names.length);
  for (const e of banned) {
    const b = e.replace(/^[=!]/, '');
    assert.equal(b, nameKey(b).replace(/[ ._-]/g, ''), `banned entry ${e} is a stripped key (after its = or ! mark)`);
  }
});

test('the word lists hold 64 words each, 4..10 letters, capitalised', () => {
  for (const file of ['names-adj.txt', 'names-noun.txt']) {
    const words = fs.readFileSync(path.join(HUB_DIR, file), 'utf8').split('\n').map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
    assert.equal(words.length, 64, file);
    assert.equal(new Set(words.map((w) => w.toLowerCase())).size, 64, `${file}: duplicates`);
    for (const w of words) assert.match(w, /^[A-Z][a-z]{3,9}$/, `${file}: ${w}`);
  }
  const adj = new Set(fs.readFileSync(path.join(HUB_DIR, 'names-adj.txt'), 'utf8').split('\n'));
  const noun = fs.readFileSync(path.join(HUB_DIR, 'names-noun.txt'), 'utf8').split('\n');
  assert.deepEqual(noun.filter((w) => w && !w.startsWith('#') && adj.has(w)), [], 'a word in both lists');
});

test('loadPool skips blank lines and # comments', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-pool-'));
  fs.writeFileSync(path.join(dir, 'names-adj.txt'), '# adjectives\nCalm\n\n  Bright  \n');
  fs.writeFileSync(path.join(dir, 'names-noun.txt'), 'Meadow\r\n# nouns\r\nRiver\r\n');
  fs.writeFileSync(path.join(dir, 'names-banned.txt'), '# list\nadmin\n\n');
  assert.deepEqual(loadPool(dir), {
    names: ['Calm Meadow', 'Calm River', 'Bright Meadow', 'Bright River'], banned: ['admin'] });
});

test('loadPool drops a pool name that holds a banned word', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-pool-'));
  fs.writeFileSync(path.join(dir, 'names-adj.txt'), 'Bad\nCalm\n');
  fs.writeFileSync(path.join(dir, 'names-noun.txt'), 'Mint\nRiver\n');
  fs.writeFileSync(path.join(dir, 'names-banned.txt'), 'admin\nalm\n');
  // "Calm" holds "alm"; "Bad Mint" stays: a stem is never matched across the gap inside two words (review M-A)
  assert.deepEqual(loadPool(dir).names, ['Bad Mint', 'Bad River']);
});

test('seedPool skips names already there and poolSize counts them', () => {
  const db = fresh();
  assert.equal(db.poolSize(), 0);
  assert.equal(db.seedPool(['Calm Meadow', 'Bright River']), 2);
  assert.equal(db.seedPool(['Calm Meadow', 'calm  meadow', 'Quiet Brook']), 1);
  assert.equal(db.poolSize(), 3);
  db.close();
});

test('pickFreeName skips names in use and names on hold, and returns null when none is left', () => {
  const db = fresh();
  assert.equal(db.pickFreeName(), null); // empty pool
  db.seedPool(['Calm Meadow', 'Bright River', 'Quiet Brook']);
  addIsland(db, 'Calm Meadow');
  db.holdName(nameKey('Bright River'), 5000, 'h1');
  for (const r of [0, 0.5, 0.999999]) {
    assert.deepEqual(db.pickFreeName(() => r), { name: 'Quiet Brook', nameKey: 'quiet brook' });
  }
  addIsland(db, 'Quiet Brook');
  assert.equal(db.pickFreeName(), null);
  db.close();
});

test('pickFreeName spreads its picks over the free names', () => {
  const db = fresh();
  db.seedPool(['Calm Meadow', 'Bright River', 'Quiet Brook', 'Sunny Cove']);
  const seen = new Set([0, 0.25, 0.5, 0.75].map((r) => db.pickFreeName(() => r).name));
  assert.equal(seen.size, 4);
  db.close();
});

test('a held name is free again after purgeHolds past its date', () => {
  const db = fresh();
  db.seedPool(['Calm Meadow']);
  const key = nameKey('Calm Meadow');
  db.holdName(key, 5000, 'owner-hash');
  assert.equal(db.isHeld(key, 1000), true);
  assert.equal(db.isHeld(key, 1000, 'someone-else'), true);
  assert.equal(db.isHeld(key, 1000, 'owner-hash'), false); // the old owner may take it back
  assert.equal(db.isHeld(key, 5000), false); // past its date even before the purge
  assert.equal(db.isHeld('other', 1000), false);
  assert.equal(db.pickFreeName(), null);
  assert.equal(db.purgeHolds(4999), 0);
  assert.equal(db.purgeHolds(5000), 1);
  assert.equal(db.isHeld(key, 1000), false);
  assert.deepEqual(db.pickFreeName(), { name: 'Calm Meadow', nameKey: key });
  // a hold with no holder (account deleted) excepts nobody; holding again replaces the date and holder
  db.holdName(key, 9000, null);
  assert.equal(db.isHeld(key, 1000, null), true);
  assert.equal(db.isHeld(key, 1000, 'owner-hash'), true);
  db.holdName(key, 7000, 'h2');
  assert.equal(db.isHeld(key, 8000), false);
  assert.equal(db.isHeld(key, 6000, 'h2'), false);
  db.close();
});

// QA H-08: a mixed-script name has its own reason (and message), not the banned-word one.
test('L5: checkName refuses a name whose letters mix scripts (Cyrillic А + Latin "dmin"), as mixed_script', () => {
  for (const bad of ['Аdmin', 'Islе', 'PаyPal Isle', 'Ἀlpha Isle', 'Isle Ωmega', 'Đảo Xаnh',
    'กขค Isle', 'Isle שלום', 'Остров Isle', '島 Остров', '섬 ไทย', 'Кiet Isle']) {
    assert.deepEqual(checkName(bad), { ok: false, reason: 'mixed_script' }, JSON.stringify(bad));
    assert.deepEqual(checkName(bad, { banned: ['admin'] }), { ok: false, reason: 'mixed_script' }, JSON.stringify(bad));
  }
  // one script each, with Common/Inherited (digits, spaces, - . _, combining marks, the kana long mark) not counted
  for (const good of ['Đảo Xanh 2', 'Остров 7', 'Ελληνικό Νησί', 'เกาะสีเขียว', 'Café Isle', 'Isla Ñandú',
    'שלום עליכם', 'جزيرة خضراء',
    // CJK: Han with Hiragana/Katakana (Japanese), with Hangul (Korean), with Bopomofo; Latin may join them
    'みどりの島', 'カフェの島', 'コーヒー島', '綠色島嶼', '초록 섬', '한국 島', 'ㄅㄆ 島', 'Tokyo 東京', 'ABC商事']) {
    assert.equal(checkName(good).ok, true, good);
  }
});

// Review N6: the Hangul fillers are letters (\p{L}, script Hangul) that draw nothing; with the braille blank and the
// Mongolian vowel separator they made invisible names, a twin of another island's name, and banned-word bypasses.
test('N6: island and device names refuse the invisible fillers (bad_chars)', () => {
  const banned = ['admin'];
  for (const f of ['\u3164', '\u115F', '\u1160', '\uFFA0', '\u2800', '\u180E']) {
    for (const bad of [`Kiet Isle${f}`, `Ad${f}min`, `${f}Isle`, `초록${f}섬`, f.repeat(3)]) {
      assert.deepEqual(checkName(bad, { banned }), { ok: false, reason: 'bad_chars' }, JSON.stringify(bad));
      assert.deepEqual(checkDeviceName(bad), { ok: false, reason: 'bad_chars' }, 'device ' + JSON.stringify(bad));
    }
    assert.deepEqual(checkDeviceName(f), { ok: false, reason: 'bad_chars' }, 'device of one filler');
  }
  assert.equal(checkDeviceName('초록 Mac').ok, true);
  assert.equal(checkName('초록 섬').ok, true);
});

// Review N7: Latin mixes only with the Japanese scripts; a non-ASCII digit counts as a letter of its script; every
// script is its own bucket (no shared 'Other').
test('N7: Hangul or Bopomofo with Latin, digits of another script and two unlisted scripts are refused', () => {
  for (const bad of ['Kiet ㅣsle', 'Mㅇㅇn Lake', 'ㄒom Isle', 'Seoul 서울', 'Isle 섬', 'ㄅㄆ Isle', 'G००gle', 'G০০gle',
    'Isle ๑', 'Đảo ٣', 'ꓮꓓ ꕉꕊ', 'ꓮꓓ ᗅᗞ', '섬 ꓮꓓ', 'साथ ১২']) {
    assert.deepEqual(checkName(bad), { ok: false, reason: 'mixed_script' }, JSON.stringify(bad));
  }
});

test('N7: real names in each hub language still pass (and others with their own digits)', () => {
  for (const good of [
    // Vietnamese (composed and decomposed), with ASCII digits
    'Đảo Xanh', 'Hồ Gươm 2', 'Vịnh Hạ Long', 'Đảo Ngọc', 'Nhà của Kiệt', 'Phố cổ-Hội An',
    // Thai, with Thai or ASCII digits
    'เกาะสีเขียว', 'บ้านของฉัน', 'เกาะ ๒', 'สวน 99',
    // Korean: Hangul, Han and Hangul, ASCII digits, spaces and punctuation
    '초록 섬', '서울 2호', '제주-섬', '바다.마을_1', '한국 島', '大韓 민국',
    // Chinese: Han, Han and Bopomofo, Han with Latin and digits
    '綠色島嶼', '小島 123', '台北 ㄅㄆ', '绿色小岛', 'ABC商事',
    // Japanese: Latin, Han, Hiragana, Katakana, the long mark, full-width digits
    'みどりの島', 'カフェの島', 'コーヒー島', 'Tokyo 東京', '東京２３区', 'ラーメン屋 Ken',
    // English, Spanish
    'Calm Meadow', 'Isla Ñandú', 'Mi Casa 2',
    // other scripts with their own digits
    'जंगल ३', 'جزيرة ٣', 'দ্বীপ ২', 'ꓮꓓꓟꓲꓠ']) {
    const r = checkName(good);
    assert.equal(r.ok, true, `${good}: ${r.reason}`);
  }
});

test('N7: every letter and digit outside Common and Inherited has a script the check knows', () => {
  const neutral = /[\p{Script=Common}\p{Script=Inherited}]/u;
  const missing = [];
  for (let cp = 0; cp <= 0x10ffff; cp++) {
    if (cp >= 0xd800 && cp <= 0xdfff) continue;
    const ch = String.fromCodePoint(cp);
    if (/[\p{L}\p{Nd}]/u.test(ch) && !neutral.test(ch) && scriptOf(ch) === null) missing.push(cp.toString(16));
  }
  assert.deepEqual(missing, []);
  assert.equal(scriptOf('a'), 'Latin');
  assert.equal(scriptOf('\u0966'), 'Devanagari', 'a Devanagari digit');
  assert.equal(scriptOf('ꓮ'), 'Lisu');
  assert.equal(scriptOf('1'), null, 'an ASCII digit has none (Common)');
});
