# Hub GĐ6a: nền hub cho 1000 đảo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hub mở công khai cho tới 1000 đảo: đăng nhập Google là có đảo mặc định, danh sách đảo có tìm kiếm, xem
một đảo theo thời gian thực, quản trị, và máy người dùng gửi trạng thái bằng giao thức v1.

**Architecture:** Giữ một tiến trình Node không package ngoài. Dữ liệu bền nằm trong SQLite qua một module duy nhất
(`hub/data.js`, schema mới). Trạng thái sống nằm trong RAM (`hub/live.js`). Mỗi tab trình duyệt giữ một luồng SSE
(`hub/streams.js`) nhận danh sách đảo và, khi đang xem, ảnh chụp của đúng một đảo. Các module mới được viết và test
riêng ở đợt 1 và 2, rồi server chuyển sang dùng chúng trong một task cắt chuyển ở đầu đợt 3.

**Tech Stack:** Node ≥ 22.16 (cần `backup()` của `node:sqlite`), `node:sqlite`, `node:http`, `node:worker_threads`,
`node:test`. Không package ngoài.

**Spec:** `docs/specs/2026-11-23-hub-gd6-requirements.md` và `docs/specs/2026-11-23-hub-gd6-system-design.md` (mục
A3, B, C, D, E) trên nhánh `claude/hub-phase-6-architecture-05ef60`. Layout trên hub **không** thuộc plan này
(GĐ6b): ở 6a mọi đảo vẽ theo layout mặc định.

**Nhánh gốc:** nhánh đang chứa GĐ5 (`claude/island-builder-gd5` ngày 01/12, hoặc `main` nếu đã merge). `hub/` trên
nhánh đó giống hệt `main` 2.6.0.

**Quy trình:** `docs/workflow.md`, cỡ L, bốn đợt. Trong task: `tools/test.sh fast <file test>` rồi `tools/test.sh`.
Cổng cuối đợt: `tools/test.sh all`, `tools/test.sh perf`; đợt 4 thêm golden 6 đảo và đo hiệu năng trang. Không push.

## Global Constraints

- Không package ngoài. File `hub/`: `'use strict';`, CommonJS, có dấu chấm phẩy, đầu file là chú thích liệt kê API
  (như các file `hub/` hiện có). Test: `tests/hub-*.test.mjs`, `node:test`, `node:assert/strict`.
- Một server duy nhất: không khoá phân tán, không hàng đợi ngoài, không cache dùng chung.
- Mọi truy cập SQLite đi qua `hub/data.js`. Không module nào khác `require('node:sqlite')`.
- Trạng thái agent không bao giờ ghi vào SQLite, log hay `audit`.
- Hub **bỏ qua** khoá lạ trong gói của máy; không trả 400 vì khoá lạ.
- Người xem không bao giờ nhận: `room`, `vendors`, `source`, id máy, email, tên Google.
- Mọi route ghi: phiên + `Origin` đúng + token CSRF (`requireCsrf` hiện có). Route của máy không đọc cookie; route
  của trình duyệt không nhận `Authorization: Bearer`.
- Mọi phản hồi `/api` và `/auth`: `Cache-Control: no-store`.
- Không token, cookie, mã ghép hay query string nào trong log.
- Trong plan này, mọi chỗ ghi "sau Task 8" về việc cả suite xanh được hiểu là sau Task 8b.
- Hạn và trần lấy đúng các số đã duyệt: phiên 30 ngày không dùng, trần 180 ngày; token máy 60 ngày không dùng; gỡ
  đảo 60 ngày (xoá cả tài khoản), đảo chưa từng dùng 14 ngày; suất chờ 14 ngày; giữ tên cũ 7 ngày; chờ đăng ký lại
  sau khi tự xoá 7 ngày; 5 tài khoản mới mỗi IP mỗi ngày; 5 máy mỗi tài khoản; 32 agent mỗi đảo; 26 nhãn khu mỗi
  đảo; đổi tên 3 lần mỗi ngày; tên đảo 3–24 ký tự.
- Chữ trên các trang do server dựng: đủ 7 ngôn ngữ vi en ja ko zh es th. Chữ trong `web/`: qua `tr()`, đủ 7 bảng.
  Module `web/` ≤ 700 dòng, dòng ≤ 120 ký tự, `npx --yes prettier@3.3.3 --write web`.
- Làm lại từ đầu: không viết bước chuyển dữ liệu từ schema cũ. Hub gặp file DB cũ thì từ chối khởi động.
- Commit: tiêu đề ≤ 72 ký tự, theo `docs/workflow.md` §6.

## Review Focus

1. **Hai request đua nhau** (hai người cùng lấy một tên; hai lần đăng nhập đầu của cùng một người; người mới và
   người chờ cùng tranh chỗ cuối): không trùng tên, không hai đảo cho một người, không vượt trần. Test ở Task 3.
2. **Luồng xem sống lâu hơn quyền** (đăng xuất ở tab khác, bị khoá, đảo bị ẩn khi đang xem): luồng đóng hoặc chuyển
   `unavailable` trong một nhịp ping. Test ở Task 7 và 9.
3. **Máy gửi dữ liệu xấu** (1000 agent, `room` ngẫu nhiên mỗi gói, `seq` lùi, hai tiến trình cùng một máy, thân 1 MB):
   hub không phình bộ nhớ, không sập, người xem không thấy rác. Test ở Task 5 và 6.
4. **Hub khởi động lại giữa chừng** (2000 luồng nối lại, đảo chưa có máy gửi lại): người xem tự nối lại, đảo hiện
   "đang chờ máy" rồi sáng lại, không ai phải tải lại trang. Test ở Task 8.
5. **Người dùng ở trạng thái lửng** (đang chờ; có suất chưa nhận; vừa bị gỡ đảo; bị khoá khi đang đăng nhập; vừa tự
   xoá rồi đăng nhập lại): mỗi trạng thái có một màn hình rõ, không lỗi 500. Test ở Task 3, 9, 11.

---

## Sơ đồ file

| File | Trách nhiệm | Trạng thái | Đợt |
|---|---|---|---|
| `hub/data.js` | Schema mới và mọi câu lệnh SQLite | mới (thay `db.js`) | 1 |
| `hub/names.js` | Chuẩn hoá, kiểm định dạng, từ cấm, nạp kho tên | mới | 1 |
| `hub/names-adj.txt`, `hub/names-noun.txt`, `hub/names-banned.txt` | Dữ liệu tên | mới | 1 |
| `hub/members.js` | Có đảo, danh sách chờ, xoá đảo, xoá tài khoản, khoá | mới (thay `accounts.js`) | 1 |
| `hub/limits.js` | Bộ giới hạn không bao giờ xoá toàn bộ | sửa | 1 |
| `hub/packet.js` | Kiểm và dựng lại gói v1 của máy | mới (thay `validate.js`) | 2 |
| `hub/live.js` | Trạng thái sống: đảo → máy → agent, nhãn khu, khung dựng sẵn | mới (thay `world.js`) | 2 |
| `hub/streams.js` | Luồng SSE, đăng ký theo đảo, van phát, kiểm lại quyền | mới | 2 |
| `hub/ingest.js` | Route `POST /api/v1/agents`, bộ đệm token | mới | 3 |
| `hub/server.js`, `auth.js`, `pairing.js`, `me.js`, `pages.js`, `config.js`, `csp.js`, `health.js`, `http.js` | Nối module mới, API v1 | sửa | 3, 4 |
| `hub/admin.js`, `hub/reports.js`, `hub/notices.js`, `hub/reaper.js`, `hub/view.js` | Quản trị, báo cáo, thông báo, việc định kỳ, chỉ-xem | mới | 3 |
| `hub/strings.js` | Chữ của các trang server dựng, 7 ngôn ngữ | mới | 4 |
| `hub/db.js`, `world.js`, `publish.js`, `validate.js`, `accounts.js` | | **xoá** ở Task 8 | 3 |
| `hub/google-check.js` | Chỉ chạy khi hub giới hạn theo tên miền | giữ, sửa nhỏ | 3 |
| `web/world-*.js`, `web/island-scene.js` | Danh sách đảo, xem một đảo | sửa lớn | 4 |
| `web/vendor/react.js`, `react-dom.js` | React tự phục vụ | mới | 4 |
| `lib/publisher.js`, `lib/public-view.js` | Gửi gói v1 | sửa | 4 |
| `tools/hub-load.mjs`, `tools/hub-backup.mjs`, `deploy/*` | Thử tải, sao lưu, file systemd | mới | 4 |

Dạng dữ liệu dùng chung:

```js
// Gói máy gửi (sau khi packet.js dựng lại)
{ v: 1, seq: number, vendors: string[],
  agents: [{ key, parent: key|null, state, toolKind: string|null, waitReason: string|null, room: string|null }] }
// state: 'starting'|'thinking'|'tool'|'talking'|'waiting_human'|'idle'|'done'|'error'
// toolKind: 'read'|'edit'|'shell'|'search'|'web'|'mcp'|'subagent'|'other'
// waitReason: 'permission'|'question'|'input'       key, room: /^[0-9a-f]{16}$/

// Dòng danh sách (một đảo trong khung world)
[id, name, online: 0|1, busy: number]

// Khung island gửi người xem
{ id, rev: number, state: 'online'|'offline'|'private'|'waking'|'unavailable',
  agents: [{ key, parent, state: 'working'|'thinking'|'talking'|'permission'|'waiting'|'idle'|'error'|'done',
             toolKind, zone: 'A'..'Z'|null }] }
```

Đổi trạng thái gói → trạng thái người xem (dùng lại `STATUSES` mà `web/` đang vẽ): `starting → idle`,
`thinking → thinking`, `tool → working`, `talking → talking`, `waiting_human` + `permission` → `permission`,
`waiting_human` khác → `waiting`, `idle → idle`, `done → done`, `error → error`.

---

## Đợt 1: dữ liệu và thành viên (module mới, chưa nối vào server)

### Task 1: `hub/data.js`, schema và phần tài khoản

**Files:**
- Create: `hub/data.js`
- Test: `tests/hub-data.test.mjs`

**Interfaces:**
- Produces: `openData(dbPath) → db`, `SCHEMA_VERSION = 10`. Trong task này `db` có:
  - `tx(fn)`: chạy `fn()` trong `BEGIN IMMEDIATE … COMMIT`, `ROLLBACK` khi ném lỗi, trả giá trị của `fn`.
  - Người dùng: `createUser({googleSub, email, accountSecretEnc, ip, now}) → user`, `getUserBySub(sub)`,
    `getUserById(id)`, `touchUsers([{id, at}])`, `deleteUser(id)`, `signupsFromIp(ip, sinceMs) → number`,
    `findUsers(q, {after, limit}) → user[]`, `setRefresh(userId, enc)`, `markChecked(userId, now)`,
    `markCheckFailed(userId, now) → {failSince}`, `usersDueForCheck(now, staleMs)`.
  - Dấu: `setMark(subHash, kind, {reason, at, until})`, `getMark(subHash) → mark | undefined`,
    `clearMark(subHash, kind)`, `purgeMarks(now)`.
  - Phiên: `createSession({tokenHash, userId, csrf, now, expiresAt})`, `getSession(tokenHash)`,
    `touchSessions([{tokenHash, lastSeenAt, expiresAt}])`, `deleteSession(tokenHash)`,
    `deleteSessionsForUser(userId)`, `sessionTokensForUser(userId)`, `deleteAllSessions()`, `purgeSessions(now)`.
  - Đăng nhập dở: `createLoginState`, `takeLoginState` (như `db.js` hiện có).
  - Nhật ký: `addAudit({at, actorId, action, target, ip, detail})`, `listAudit({before, limit})`,
    `purgeAudit(now, {rowMs, ipMs})`.
  - `close()`.
- Schema: đúng các câu `CREATE TABLE` ở mục B2 của bản thiết kế, với ba thay đổi: (1) `users` thêm ba cột cho hub
  giới hạn theo tên miền: `refresh_enc TEXT`, `checked_at INTEGER`, `check_fail_since INTEGER` (đều cho phép NULL);
  (2) AAD của `account_secret_enc` là `'acct:' + google_sub`; (3) thêm bảng `layouts` và `layout_drafts` ngay từ
  đầu (GĐ6b dùng) để 6b không phải đổi phiên bản schema; (4) `name_holds` thêm cột `holder TEXT` (băm tài khoản
  Google của chủ cũ; NULL khi tài khoản đã bị xoá): tên đang giữ vẫn lấy lại được bởi chính chủ cũ.
- Pragmas: `journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000`, `synchronous=FULL`. File DB quyền 0600.

- [ ] **Step 1: Test đỏ:**

```js
test('a new file gets every table and user_version 10', ...)             // so danh sách bảng với B2
test('a phase 1-3 database is refused with a message that names HUB_DB', () => {
  // tạo file bằng hub/db.js cũ (còn trong repo tới Task 8), rồi:
  assert.throws(() => openData(file), /old hub database.*HUB_DB/)
})
test('a database newer than this hub is refused', ...)
test('tx rolls back everything when the callback throws', ...)
test('users.id is never reused after a delete', ...)                      // AUTOINCREMENT
test('deleting a user removes sessions, notices and waitlist rows', ...)
test('a mark survives deleting the user and is found by sub hash', ...)
test('touchSessions moves expiry; purgeSessions removes only expired rows', ...)
test('signupsFromIp counts only users created since the given time', ...)
test('purgeAudit clears ip after ipMs and deletes rows after rowMs', ...)
test('the database file is created with mode 0600', ...)
```

- [ ] **Step 2:** `tools/test.sh fast tests/hub-data.test.mjs` → đỏ. **Step 3:** viết `data.js` (câu lệnh chuẩn bị
  sẵn và cache như `db.js`). **Step 4:** xanh.
- [ ] **Step 5: Commit** `feat: the hub's new schema and its account queries`

### Task 2: Tên đảo

**Files:**
- Create: `hub/names.js`, `hub/names-adj.txt`, `hub/names-noun.txt`, `hub/names-banned.txt`,
  `tools/make-name-pool.mjs`
- Modify: `hub/data.js`
- Test: `tests/hub-names.test.mjs`

**Interfaces:**
- Produces trong `names.js`:
  - `nameKey(s) → string`: NFKC → chữ thường → NFD rồi bỏ dấu kết hợp (`\p{M}`) → `đ` thành `d` → gộp khoảng trắng →
    cắt hai đầu.
  - `checkName(s, {banned}) → {ok: true, name, key} | {ok: false, reason}` với `reason` thuộc `too_short`,
    `too_long`, `bad_chars`, `banned_word`. Luật: sau khi cắt hai đầu và gộp khoảng trắng, dài 3–24 ký tự (đếm theo
    code point); chỉ `\p{L}`, `\p{N}`, khoảng trắng đơn, `-`, `.`, `_`; phải có ít nhất một `\p{L}` hoặc `\p{N}`;
    `key` không chứa mục nào của `banned` (so trên `key` đã bỏ khoảng trắng).
  - `loadPool(dir) → {names: string[], banned: string[]}`: ghép mỗi tính từ với mỗi danh từ thành `"<Tính> <Danh>"`.
- Produces trong `data.js`: `seedPool(names) → number` (bỏ qua tên đã có), `poolSize()`,
  `pickFreeName(random) → {name, nameKey} | null` (không nằm trong `islands` hay `name_holds`),
  `holdName(nameKey, until, holder)`, `isHeld(nameKey, now, exceptHolder) → boolean`, `purgeHolds(now)`.
- Dữ liệu: `names-adj.txt` 64 tính từ và `names-noun.txt` 64 danh từ tiếng Anh, mỗi dòng một từ, viết hoa chữ đầu,
  4–10 chữ cái, không dấu, trung tính (thiên nhiên, thời tiết, màu sắc, đồ vật). 64 × 64 = 4096 tên, mỗi tên ≤ 21 ký
  tự. `names-banned.txt`: danh sách từ cấm khởi đầu (đã qua `nameKey`). **Ba file này cần anh PO duyệt trước cổng
  đợt 1.**

- [ ] **Step 1: Test đỏ:**

```js
test('nameKey folds case, accents, đ and spaces', () => {
  assert.equal(nameKey('  Đảo   Xanh '), 'dao xanh')
  assert.equal(nameKey('ＡＢＣ'), 'abc')
})
test('checkName accepts 3..24 code points and rejects 2 and 25', ...)
test('checkName rejects emoji, control characters, a slash, and a name of only dots', ...)
test('checkName finds a banned word inside a name and across spaces', ...)
test('every pool name passes checkName and has a unique key', ...)        // cả 4096 tên
test('the word lists hold 64 words each, 4..10 letters, capitalised', ...)
test('pickFreeName skips names in use and names on hold, and returns null when none is left', ...)
test('a held name is free again after purgeHolds past its date', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh. `tools/make-name-pool.mjs` chỉ in thống kê và các tên trùng khoá, để người
  duyệt danh sách dùng.
- [ ] **Step 5: Commit** `feat: island names: the key, the format check and the pool`

### Task 3: Đảo, máy, danh sách chờ và `hub/members.js`

**Files:**
- Create: `hub/members.js`
- Modify: `hub/data.js`
- Test: `tests/hub-members.test.mjs`

**Interfaces:**
- Produces trong `data.js`:
  - Đảo: `createIsland({id, userId, name, nameKey, color, now})` (ném lỗi có `code: 'name_taken'` khi trùng
    `name_key`), `getIsland(id)`, `getIslandByUser(userId)`, `listIslands()`, `countIslands()`,
    `renameIsland({id, name, nameKey, day, maxPerDay}) → 'ok' | 'taken' | 'limit'`, `setIslandColor(id, color)`,
    `setHidden(id, at, reason)`, `setPrivate(id, at)`, `markPaired(id)`, `touchIslands([{id, at}])`,
    `deleteIsland(id)`, `idleIslands({now, idleMs, unusedMs, limit}) → [{id, userId, why: 'idle' | 'unused'}]`,
    `findIslands(q, {after, limit})`.
  - Máy: `createDevice({id, islandId, name, os, connectorVer, tokenHash, viewTokenHash, now})`,
    `getDeviceByTokenHash(h)`, `getDeviceByViewTokenHash(h)`, `listDevices(islandId)`, `countDevices(islandId)`,
    `renameDevice(id, islandId, name)`, `setVendors(id, csv)`, `touchDevices([{id, at}])`,
    `revokeDevice(id, islandId, now) → boolean`, `expireDevices({now, idleMs, limit}) → id[]`,
    `purgeRevoked(now, keepMs)`.
  - Mã ghép: như `db.js` hiện có, thêm tham số `os`, `connectorVer`; `deleteDeviceCodesForUser(userId)`.
  - Chờ: `joinWaitlist(userId, now)` (đã có thì giữ nguyên), `waitPosition(userId) → number | null`,
    `ungrantedWaiters() → number`, `activeGrants(now, ttlMs) → number`, `grantOldest(n, now) → userId[]`,
    `takeGrant(userId, now, ttlMs) → boolean`, `expireGrants(now, ttlMs) → userId[]`, `leaveWaitlist(userId)`.
- Produces `createMembers(ctx) → members`:
  - `ensure(user, {now}) → {island} | {waitlist: {position}}`
  - `removeIsland(islandId, {why, actorId, ip}) → boolean`
  - `removeAccount(userId, {why: 'self' | 'idle' | 'unused', ip}) → boolean`
  - `revokeDevice(deviceId, islandId, {actorId, ip}) → boolean`: đường duy nhất thu hồi một máy (trang `/me`, API,
    máy tự thu hồi, reaper, khoá tài khoản đều gọi hàm này); ghi `audit`, rồi gọi `onDevicesGone([id])`.
  - `ban(userId, reason, {actorId, ip})`, `unban(subHash, {actorId, ip})`, `blocked(googleSub, now) →
    {kind, until} | null`, `subHash(googleSub) → string` (`HMAC-SHA256(config.secretKey, 'sub:' + sub)`, hex)
  - Đọc từ `ctx`: `db`, `config` (`maxIslands`, `secretKey`), `deps.random`, `deps.now`, và các hook
    `ctx.onIslandGone(id)`, `ctx.onUserGone(userId)`, `ctx.onDevicesGone(ids)` (gọi **sau** khi giao dịch xong; ở
    đợt 1 là hàm rỗng).
- Hằng số: `GRANT_TTL_MS = 14 d`, `NAME_HOLD_MS = 7 d`, `REJOIN_WAIT_MS = 7 d`, `ISLAND_COLORS` (8 màu hiện có ở
  `pages.js`).

Luật `ensure`, tất cả trong một `db.tx`:
1. Đã có đảo → trả đảo.
2. `takeGrant` thành công → tạo đảo.
3. `countIslands() + activeGrants() < maxIslands` **và** `ungrantedWaiters() === 0` → tạo đảo.
4. Còn lại → `joinWaitlist`, trả vị trí.

Tạo đảo: id là 16 ký tự base32 ngẫu nhiên; tên từ `pickFreeName`; gặp `name_taken` thì thử tên khác, tối đa 5 lần;
hết tên trong kho thì dùng `"Island " + 6 ký tự cuối của id`.

Luật `removeIsland`, trong một `db.tx`: `holdName(name_key, now + 7 d)` → `deleteIsland` (layout, nháp, máy, báo cáo
đi theo khoá ngoại) → `deleteDeviceCodesForUser` → `addAudit`. Sau giao dịch: gọi các hook.
`removeAccount`: `removeIsland` (nếu có đảo) → `deleteUser` → nếu `why === 'self'` thì
`setMark(subHash, 'deleted', {until: now + 7 d})` → hook. Người đang bị khoá gọi với `why: 'self'` thì trả `false`,
không xoá gì.

- [ ] **Step 1: Test đỏ:**

```js
test('ensure gives a new user an island with a pool name and a colour', ...)
test('ensure twice returns the same island', ...)
test('at the cap a new user joins the waitlist with position 1, the next gets 2', ...)
test('a freed slot goes to the oldest waiter, not to a newer sign-up', () => {
  // max 2: A, B có đảo; C chờ. Xoá đảo của A. D đăng nhập: D phải vào danh sách chờ.
  // grantOldest(1) → C. C ensure → có đảo. D vẫn chờ, vị trí 1.
})
test('a granted slot counts against the cap until it is taken or expires', ...)
test('a grant not taken within 14 days is lost and the user leaves the waitlist', ...)
test('two islands never get the same name when the pool hands out a taken one', ...)   // random giả trả trùng
test('removeIsland deletes devices, pending codes, layouts and drafts, and holds the name 7 days', ...)
test('removeAccount self leaves a deleted mark for 7 days; idle leaves none', ...)
test('a banned user cannot remove their own account', ...)
test('ban writes a mark by sub hash that survives removeAccount idle', ...)
test('blocked() reports banned forever and deleted until its date', ...)
test('the hooks run after the transaction, with the island id and the device ids', ...)
test('renameIsland allows 3 a day and reports taken on a key clash', ...)
test('idleIslands returns idle after 60 days and never-used after 14, and nothing younger', ...)
test('expireDevices uses created_at for a device that never sent', ...)
test('revokeDevice calls onDevicesGone and writes one audit row; a device of another island is refused', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh.
- [ ] **Step 5: Commit** `feat: islands, waitlist and removal rules in one place`

### Task 4: Bộ giới hạn không xoá toàn bộ

**Files:**
- Modify: `hub/limits.js`
- Test: `tests/hub-limits.test.mjs` (mới)

**Interfaces:**
- Produces: `createLimiter({rate, burst, maxKeys = 50000}) → {take(key, now) → boolean, size()}` (chữ ký cũ, thêm
  `maxKeys`). Khi đầy: bỏ các khoá đã hồi đầy; nếu vẫn đầy thì bỏ khoá **lâu không dùng nhất**; không bao giờ
  `clear()`.

- [ ] **Step 1: Test đỏ:**

```js
test('a blocked key stays blocked while 100 000 other keys arrive', ...)
test('size never exceeds maxKeys', ...)
test('the least recently used key is the one dropped', ...)
test('take keeps the old behaviour for rate and burst', ...)             // chép các khẳng định từ test hiện có
```

- [ ] **Step 2–4:** đỏ → viết (Map giữ thứ tự chèn: mỗi lần `take` xoá rồi chèn lại khoá) → xanh; `tools/test.sh`
  vẫn xanh vì chữ ký không đổi.
- [ ] **Step 5: Commit** `fix: the rate limiter drops its oldest keys, never all of them`

### Cổng đợt 1

- [ ] `tools/test.sh all`, `tools/test.sh perf`.
- [ ] Anh PO duyệt `names-adj.txt`, `names-noun.txt`, `names-banned.txt`.
- [ ] Báo 3–5 dòng; ghi danh sách dọn.

---

## Đợt 2: thời gian thực (module mới, chưa nối vào server)

### Task 5: Gói v1 của máy

**Files:**
- Create: `hub/packet.js`
- Test: `tests/hub-packet.test.mjs`

**Interfaces:**
- Produces: `cleanPacket(body) → {ok: true, value: Packet} | {ok: false, error: string}`; hằng số
  `MAX_AGENTS = 32`, `STATES`, `TOOL_KINDS`, `WAIT_REASONS`, `VENDORS`, `viewerState(agent) → string` (bảng đổi ở
  "Sơ đồ file").

Luật: `body` không phải object, `v !== 1`, `seq` không phải số nguyên an toàn ≥ 0, `agents` không phải mảng → lỗi.
Mọi thứ khác **không** là lỗi: khoá lạ bị bỏ; `agents` dài hơn 32 thì lấy 32 phần tử đầu; agent thiếu `key` hợp lệ
bị bỏ; `key` trùng thì giữ cái đầu; `state` lạ → `idle`; `toolKind` chỉ giữ khi `state === 'tool'`, lạ → `other`;
`waitReason` chỉ giữ khi `state === 'waiting_human'`, lạ → `input`; `parent` không phải `key` của agent khác trong
gói → `null`; `room` sai dạng → `null`; `vendors` chỉ giữ giá trị thuộc `VENDORS`, tối đa 8.

- [ ] **Step 1: Test đỏ:** một test cho mỗi câu luật trên, cộng:

```js
test('the value has exactly the documented keys, in every agent', ...)
test('unknown top-level and agent keys are ignored, not an error', ...)
test('1000 agents become 32', ...)
test('a parent cycle (a→b→a) is cut', ...)             // cả hai parent thành null
test('__proto__ and constructor keys cannot pollute the value', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh. **Step 5: Commit** `feat: the machine packet v1 is rebuilt, never trusted`

### Task 6: Trạng thái sống

**Files:**
- Create: `hub/live.js`
- Test: `tests/hub-live.test.mjs`

**Interfaces:**
- Consumes: `Packet`, `viewerState` (Task 5).
- Produces: `createLive({now, onChange}) → live`, `OFFLINE_MS = 90_000`, `MAX_ROOMS = 26`.
  - `load(rows)`: nhận `[{id, name, hidden, private, rev}]` lúc khởi động; đảo nạp kiểu này ở trạng thái `waking`
    trong `OFFLINE_MS` đầu.
  - `addIsland({id, name, rev})`, `removeIsland(id)`, `setName(id, name)`, `setHidden(id, bool)`,
    `setPrivate(id, bool)`, `setRev(id, rev)`.
  - `publish(islandId, deviceId, packet, {instance}) → {accepted: true} | {accepted: false, reason: 'stale_seq',
    seq} | {accepted: false, reason: 'other_instance'} | {accepted: false, reason: 'no_island'}`. Luật `seq` và
    `instance` giữ nguyên như `world.js` hiện có (dòng 79–87).
  - `dropDevice(deviceId)`, `dropDevices(ids)`.
  - `row(id) → [id, name, online, busy] | null` (đảo ẩn trả `null`), `rows() → row[]` (không gồm đảo ẩn, sắp theo
    `name`), `frame(id) → string` (chuỗi JSON của khung `island`, cache tới khi đảo đổi; đảo ẩn hoặc không có trả
    khung `state: 'unavailable'`), `has(id)`, `stats() → {islands, online, agents}`, `tick()`.
  - `onChange({type: 'row', id})` khi dòng danh sách của đảo đổi; `{type: 'island', id}` khi khung đảo đổi;
    `{type: 'gone', id}` khi đảo bị gỡ hoặc ẩn.

Luật:
- Gộp máy: hợp agent của các máy còn online theo thứ tự máy nối trước; bỏ `key` trùng; cắt ở 32.
- `busy`: số agent có `viewerState` là `working`, `thinking` hoặc `talking`.
- Nhãn khu: mỗi đảo một `Map<room, letter>`. `room` mới nhận chữ cái chưa dùng nhỏ nhất. Đủ 26 thì lấy lại chữ của
  `room` lâu không thấy nhất (không còn agent nào dùng); nếu cả 26 đang được dùng thì agent có `room` mới nhận
  `zone: null`.
- `private`: `publish` vẫn được chấp nhận và cập nhật `lastAt`, nhưng agent không được giữ; khung có
  `state: 'private'`, `agents: []`; `busy` là 0.
- `tick()` (gọi mỗi 5 giây): máy im quá `OFFLINE_MS` thì bỏ agent của nó; phát `row`/`island` nếu đổi.
- Khung và dòng chỉ phát khi nội dung thật sự đổi (so chuỗi).

- [ ] **Step 1: Test đỏ:**

```js
test('two machines merge, a duplicate key is kept once, the 33rd agent is cut', ...)
test('the frame has no room, vendors, source or device id anywhere', () => {
  assert.doesNotMatch(live.frame(id), /room|vendor|source|dev_|[0-9a-f]{16}".*"[0-9a-f]{16}".*5d0e9c3311aa42f0/)
  assert.ok(!live.frame(id).includes(ROOM))
})
test('rooms get A, B, C in first-seen order and keep them while in use', ...)
test('the 27th room reuses the letter of the room unused longest; with 26 in use it gets null', ...)
test('a device sending a new random room in every packet never grows the map past 26', ...)
test('private hides agents of every machine and busy is 0', ...)
test('a hidden island has no row, an unavailable frame, and emits gone', ...)
test('stale_seq and other_instance follow the rules of the old world', ...)   // chép ca từ tests/hub-world
test('a machine silent for 90 s loses its agents on tick', ...)
test('an island loaded at start is waking for 90 s, then offline', ...)
test('nothing is emitted when a packet changes nothing', ...)
test('frame() returns the same string object until the island changes', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh. **Step 5: Commit** `feat: live island state: merge, zones, private, frames`

### Task 7: Luồng xem

**Files:**
- Create: `hub/streams.js`
- Test: `tests/hub-streams.test.mjs`

**Interfaces:**
- Consumes: `live` (Task 6).
- Produces: `createStreams({live, now, random, limits, pingMs, check, setInterval, clearInterval}) → streams`.
  - `open(res, who, watch) → {ok: true, sid} | {ok: false, reason: 'user_cap' | 'ip_cap' | 'hub_cap'}`.
    `who = {userId, tokenHash, ip, islandId, role, waitlist, deviceId?: string, own?: islandId}`. Luồng có `own`
    là luồng chỉ-xem: chỉ nhận `island` của đúng đảo đó và `ping`.
  - `watch(sid, tokenHash, islandId | null) → 'ok' | 'not_yours' | 'not_found'`.
  - `onLive(event)`: nối vào `live.onChange`.
  - `endUser(userId)`, `endSession(tokenHash)`, `endDevice(deviceId)`, `notice(userId, payload)`, `count()`,
    `closeAll()` (ghi khung `restarting` kèm `retry:` rải 5–20 giây).
  - `check(who) → boolean` là hàm hub đưa vào để kiểm lại quyền ở mỗi nhịp ping.
- Hằng số: `LIMITS = {perUser: 5, perIp: 20, total: 5000}` (ghi đè được; `perUser` giữ 5 như hub hôm nay, không hạ
  xuống 3 như bản thiết kế viết: danh sách, một đảo, trang `/build` và một tab tiếp quản đã là 4), `PATCH_EVERY_MS = 5000`,
  `ISLAND_EVERY_MS = 1000`, `MAX_BUFFERED = 256 * 1024`, `PATCH_MAX_ROWS = 200`.
- Dạng khung: `event: <tên>\ndata: <json>\n\n`. Tên: `hello`, `world`, `world.patch`, `island`, `notice`, `ping`,
  `restarting`.

Luật:
- Khi mở: `hello` `{sid, now, retryMs, you: {islandId, role, waitlist}}`; nếu không `watch` thì `world`
  `{islands: live.rows()}`; nếu có `watch` thì `island` của đảo đó.
- `world` dùng một chuỗi dựng sẵn, dựng lại khi có thay đổi và khi có người cần.
- `world.patch` `{up: row[], rm: id[]}`: gom thay đổi, gửi tối đa một lần mỗi 5 giây, **chỉ cho luồng không
  `watch`**. Quá 200 dòng trong một lượt thì gửi `world` thay cho patch.
- `island`: tối đa một lần mỗi giây mỗi đảo (lần đầu gửi ngay, các lần sau gộp); cùng một chuỗi ghi cho mọi người
  xem đảo đó.
- `watch(sid, …, null)`: bỏ đăng ký đảo, gửi `world`.
- Đảo phát `gone`: người đang xem nhận `island` với `state: 'unavailable'` và bị gỡ khỏi tập người xem; người ở
  danh sách nhận `rm` trong patch kế tiếp.
- Mỗi nhịp ping: `check(who)` sai thì đóng luồng; `res.writableLength > MAX_BUFFERED` thì đóng luồng.
- Không khung nào chứa số người xem.

- [ ] **Step 1: Test đỏ** (dùng `res` giả: object có `write`, `end`, `writableLength`, ghi lại các khung):

```js
test('a new list stream gets hello then world; a new watching stream gets hello then island', ...)
test('a row change reaches list streams in one patch after 5 s and never reaches watching streams', ...)
test('300 changed rows in one window become one world frame, not a patch', ...)
test('island frames are at most one a second; the first is immediate; the last state always arrives', ...)
test('everyone watching one island is written the same string object', ...)
test('watch null returns the stream to the list and sends world', ...)
test('watch with another session’s sid is refused', ...)
test('a gone island sends unavailable to its watchers and rm to the list', ...)
test('the 6th stream of a user, the 21st of an IP and the 5001st overall are refused', ...)
test('check() false on a ping closes the stream', ...)
test('a stream with more than 256 KB buffered is closed on the next write', ...)
test('a view-only stream gets only its own island and ping', ...)
test('closeAll writes restarting with a retry between 5000 and 20000 ms', ...)
test('no frame contains the word viewers', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh. **Step 5: Commit** `feat: one stream per tab: list patches or one island`

### Cổng đợt 2

- [ ] `tools/test.sh all`, `tools/test.sh perf`. Báo; ghi danh sách dọn.

---

## Đợt 3: cắt chuyển, tài khoản, máy, quản trị

### Task 8: Cắt chuyển server sang module mới

Đây là task lớn nhất của plan. Sau task này hub chạy hoàn toàn trên `data.js`, `live.js`, `streams.js`, và các file
cũ bị xoá. Hai reviewer.

**Files:**
- Create: `hub/ingest.js`, `tests/hub-boot.test.mjs`
- Modify: `hub/server.js`, `hub/config.js`, `hub/auth.js`, `hub/pairing.js`, `hub/me.js`, `hub/health.js`,
  `hub/http.js`, `hub/google-check.js`, `tests/hub-helpers.mjs`, và các file test hub còn giữ
- Delete: `hub/db.js`, `hub/world.js`, `hub/publish.js`, `hub/validate.js`, `hub/accounts.js`,
  `tests/hub-world.test.mjs`, `tests/hub-db-migrate.test.mjs`, `tests/hub-validate.test.mjs`

**Interfaces:**
- `config.js` thêm: `HUB_MAX_ISLANDS` (mặc định 1000, số nguyên 1–100000) → `maxIslands`; `HUB_STREAMS_TOTAL`
  (5000) → `streamsTotal`; `HUB_SESSION_DAYS` (30); `HUB_DEVICE_IDLE_DAYS` (60); `HUB_ISLAND_IDLE_DAYS` (60).
  `workspaceCheck = !(allowedDomains.length === 1 && allowedDomains[0] === '*')`.
- `createHub(config, deps)` giữ chữ ký và giá trị trả về `{server, db, live, streams, ctx, close}` (`world` đổi tên
  thành `live`). `ctx` có thêm `members`, `live`, `streams`, `tokens`.
- `ingest.js`: `routes(ctx)` với `POST /api/v1/agents` (ownLimit). `ctx.tokens = {device(hash) → row | null,
  forgetDevice(id)}`: bộ đệm RAM của `getDeviceByTokenHash`, giữ 60 giây, xoá theo id máy ngay khi máy bị thu hồi.
- Route luồng: `GET /api/v1/stream` (`head: false`, tham số `watch`), `POST /api/v1/watch`. Luồng bị từ chối vì
  trần: 429 `{error: {code: 'stream_cap', message}}` kèm `Retry-After: 30`; trang hiện một dòng "đang mở quá nhiều
  tab" và thử lại sau 30 giây, không thử dồn.
- Route trang: `GET /` (trang chào khi chưa đăng nhập, `claude-office.html` khi đã đăng nhập), `GET /i/:id` (cùng
  trang; chưa đăng nhập thì đặt cookie quay lại rồi chuyển tới `/auth/login`), `GET /web/*`.
- `GET /api/config` trả `{mode: 'world', v: 1, csrf, me: {islandId, role, waitlist}}`.
- `tests/hub-helpers.mjs`: `startDevHub` giữ chữ ký; `pairDevice` trả `{token, viewToken, deviceId, islandId,
  islandName, accountSecret, userCode}`; thêm `openStream(url, cookie, {watch})` dùng chung (bỏ bốn bản chép);
  thêm `sendAgents(url, token, packet, headers)`.

Việc trong `server.js`:
- `openData` thay `openDb`; `createLive`, `createStreams`, `createMembers` thay `createWorld`, `createAccounts`.
- `live.load(db.listIslands())` lúc khởi động. `live.onChange → streams.onLive`.
- Hook của `members`: `onIslandGone → live.removeIsland`; `onUserGone → streams.endUser`;
  `onDevicesGone → ids.forEach(streams.endDevice)`, `live.dropDevices(ids)`, `ids.forEach(ctx.tokens.forgetDevice)`.
- Bộ chạm theo lô: `ctx.touch = {user(id), island(id), device(id), session(tokenHash, expiresAt)}` ghi vào Map trong
  RAM; mỗi 60 giây ghi xuống bằng một `db.tx`, mỗi dòng tối đa một lần mỗi 10 phút; ghi nốt trong `close()`.
- `server.keepAliveTimeout = 120_000`, `headersTimeout = 20_000`, `requestTimeout = 30_000`; luồng SSE gọi
  `req.setTimeout(0)`.
- Giới hạn: thêm `ingestDevice` (4/giây, dồn 8), `ingestAccount` (8/giây, dồn 16), `signup` (5/ngày mỗi IP),
  `watch` (2/giây mỗi phiên). Trần toàn hub cho ingest: đếm trong cửa sổ 1 giây, quá 1500 thì 429 kèm
  `Retry-After: 2`.
- `google-check` chỉ khởi động khi `config.workspaceCheck`.

Việc trong `ingest.js`, theo thứ tự: đọc `Authorization` → băm → `ctx.tokens.device` → thiếu hoặc `revoked_at` →
401 → tài khoản bị khoá → 401 → giới hạn máy, tài khoản, toàn hub → 429 → `readBody(req, 16 * 1024)` →
`cleanPacket` → lỗi thì 400 `{error: {code: 'invalid', message}}` → `live.publish` → `ctx.touch.device`,
`ctx.touch.island`, lần đầu thì `db.markPaired` → 200 `{accepted, …, minConnector}`.

Việc tối thiểu trong `auth.js`, `pairing.js`, `me.js` ở task này (phần còn lại ở Task 9–11): gọi `data.js` thay
`db.js`; tạo người dùng mới kèm `accountSecret` (32 byte ngẫu nhiên, lưu bằng `seal(key, hex, 'acct:' + sub)`); sau
khi đăng nhập gọi `members.ensure`; ghép máy đòi người dùng đã có đảo; `pairing` tạo máy theo `islandId`, sinh cả
token máy `trd_…` và token chỉ-xem `trv_…`, lưu hai giá trị băm, và trả `{token, viewToken, deviceId, islandId,
islandName, accountSecret}`.

`GET /api/config` cũng chạy `members.ensure` (trang khởi động từ route này, không phải từ `/api/v1/me`), để người
vừa được cấp suất hoặc vừa bị gỡ đảo có đảo ngay ở lần tải trang.

`config.js` thêm `HUB_MIN_CONNECTOR` (tuỳ chọn, dạng `x.y.z`) → `minConnector`; `ingest` trả nó trong mọi phản hồi
200 khi có đặt.

- [ ] **Step 1: Test đỏ** `tests/hub-boot.test.mjs`:

```js
test('sign in, get an island, pair, send agents, watch them arrive', async () => {
  const h = await startDevHub()
  try {
    const a = await devLogin(h.url, 'an@example.com', 'An')
    const cfg = await getJson(h.url, '/api/config', a)
    assert.match(cfg.me.islandId, /^[a-z2-7]{16}$/)
    const dev = await pairDevice(h.url, a, 'Mac 1')
    const b = await devLogin(h.url, 'binh@example.com', 'Binh')
    const s = await openStream(h.url, b.cookie, { watch: cfg.me.islandId })
    await sendAgents(h.url, dev.token, { v: 1, seq: 0, agents: [{ key: K1, state: 'tool', toolKind: 'edit', room: R1 }] })
    const f = await s.until((e) => e.event === 'island' && e.data.agents.length === 1)
    assert.deepEqual(f.data.agents[0], { key: K1, parent: null, state: 'working', toolKind: 'edit', zone: 'A' })
  } finally { await h.close() }
})
test('a list stream sees the island go busy in a patch', ...)
test('agents with a cookie instead of a bearer token are refused; the stream with a bearer token is refused', ...)
test('an unknown packet key is accepted; a 17 KB body is 413; a missing v is 400', ...)
test('the third packet in a second from one device is 429 with Retry-After', ...)        // burst nhỏ qua deps
test('a hub started on a phase 3 database refuses to boot and names HUB_DB', ...)
test('after a restart the island is waking, then online again when the machine sends', ...)
test('GET /i/<id> signed out goes through login and lands on /i/<id>', ...)
test('last-used times reach the database within the flush interval and on close', ...)
test('the stream is not cut by requestTimeout', ...)                                      // deps rút ngắn timeout
test('/api/config runs ensure: a user whose island was removed has a new one after a page load', ...)
test('pairing returns a view token and the account secret; both hashes are stored, not the values', ...)
```

- [ ] **Step 2:** chạy → đỏ.
- [ ] **Step 3:** Làm cắt chuyển theo danh sách việc ở trên. Sửa các file test hub còn giữ (`hub-auth`, `hub-base`,
  `hub-hardening`, `hub-health`, `hub-jwt`, `hub-me`, `hub-pairing`, `hub-restart`, `hub-secret`,
  `hub-google-check`; các ca của `tests/publisher.test.mjs` có dùng hub chuyển sang Task 8b): bỏ ca kiểm 8 chỗ, `slot`, `capacity`, `/api/publish`, `/api/world/stream`; giữ và sửa ca kiểm
  đăng nhập, CSRF, CSP, giới hạn, khởi động lại. Ca nào bị bỏ phải ghi trong thân commit kèm lý do.
- [ ] **Step 4:** `tools/test.sh fast "tests/hub-*.test.mjs"` → xanh; `tools/test.sh` → xanh. `grep -rn
  "db.js\|world.js\|publish.js\|validate.js\|accounts.js" hub tests lib` không còn kết quả.
- [ ] **Step 5: Commit** `feat: the hub runs on the new data, live state and streams`

### Task 8b: Máy gửi gói v1

**Files:**
- Modify: `lib/publisher.js`, `lib/public-view.js`, `lib/terrarium-config.js`, `server.js` (`makePublicPreview`,
  `makeJoinFlow`), `web/world-local.js`, `web/i18n/*.js`
- Delete: `tests/compat-matrix.test.mjs` (kiểm tương thích với giao thức cũ, không còn áp dụng)
- Test: `tests/publisher.test.mjs`, `tests/public-view.test.mjs`

Task này làm ngay sau Task 8 vì `tests/publisher.test.mjs` chạy publisher thật với hub trong test: hub đã bỏ
`/api/publish` thì publisher phải nói v1 thì suite mới xanh. Task 8 và Task 8b nằm trên cùng một nhánh và cả suite
chỉ được coi là xanh sau Task 8b; sau Task 8 chỉ cần `tests/hub-*.test.mjs` xanh.

Phần giao diện nối hub trên trang local: bỏ `makePublicPreview` và nút "Xem như người khác", bỏ các mức chia sẻ
`kin`/`co-ban`, bỏ danh sách project được phép (anh PO đã đồng ý ngày 02/12). Nút "Nối hub" trên trang local
(`web/world-local.js`) được giữ và gọi `/api/join` như hôm nay, nhưng tên máy gửi lên luôn rỗng (hub tự đặt
`Mac 1`…), không gửi `os.hostname()` (SEC-19).

**Interfaces:**
- Cấu hình máy (`config.json`) sau khi ghép: `{hub, token, viewToken, deviceId, islandId, islandName,
  accountSecret, deviceSecret}`. `deviceSecret`: 32 byte ngẫu nhiên do máy tự sinh. Bỏ `salt`, `share`, `projects`,
  `private` (riêng tư giờ là cờ ở hub).
- `createPublicView(deviceSecret, accountSecret) → view(snapshot) → Packet` (thay chữ ký cũ):
  - `key = HMAC-SHA256(deviceSecret, vendor + '|' + sessionId)` cắt 16 hex; `vendor` lấy từ `session.vendor`, thiếu
    thì `'claude'`.
  - `room = HMAC-SHA256(accountSecret, repoId(session.cwd))` cắt 16 hex.
  - `repoId(cwd)`: tìm thư mục gốc repo (đi lên tới thư mục có `.git`; nếu `.git` là file thì đọc `gitdir:` để về
    repo chính); đọc `url` của `[remote "origin"]` trong `.git/config`; chuẩn hoá: bỏ giao thức, bỏ `user@`, đổi
    `:` đầu tiên sau host thành `/`, bỏ `.git` cuối, chữ thường. Không có remote → tên thư mục gốc repo. Không phải
    repo → tên thư mục `cwd`. Kết quả cache theo `cwd` 60 giây.
  - Đổi trạng thái: `working → tool` (kèm `toolKind` từ `kindOf(tool)`: `shell, edit, read, web, mcp, other`;
    `agent → subagent`; `Grep`/`Glob` → `search`), `thinking → thinking`, `talking → talking`,
    `permission → waiting_human` + `permission`, `waiting → waiting_human` + `input`, `idle`, `done`, `error` giữ.
- `startPublisher`: gửi `POST /api/v1/agents` với `X-Terrarium-Instance`, `X-Terrarium-Connector: <phiên bản
  plugin>`; giữ nguyên luật lùi nhịp, `stale_seq`, `other_instance`, nhịp tim 30 giây, tối đa 2 lần/giây.
  `Retry-After` kẹp ở 300 giây. Phản hồi có `minConnector` lớn hơn phiên bản hiện tại → ghi một dòng log mỗi giờ.
- `join`: gửi `{os, connector}`; kiểm `verification_uri` cùng origin với hub đã nhập; sau khi nhận token in
  `Connected to island "<tên>"`. Lệnh `private on|off` gọi `POST /api/v1/device/private`. Lệnh `leave` gọi
  `POST /api/v1/device/revoke`. Bỏ lệnh `share`.

- [ ] **Step 1: Test đỏ:**

```js
test('the packet has only v, seq, vendors, agents and each agent only its six keys', ...)
test('no project name, path, tool name, model or session id appears in the packet', () => {
  const text = JSON.stringify(view(snapshotWith({ cwd: '/Users/kiet/secret-repo', tool: 'Bash', model: 'claude-x' })))
  for (const s of ['secret-repo', 'kiet', 'Bash', 'claude-x', SESSION_UUID]) assert.ok(!text.includes(s))
})
test('the same repo in a worktree, a subfolder and a clone via ssh or https gives one room', ...)
test('two machines with one account secret give the same room; different accounts differ', ...)
test('a folder that is not a repo uses its own name; no remote uses the repo folder name', ...)
test('status and tool map to state, toolKind and waitReason as the table says', ...)
test('Retry-After of a day is clamped to 300 s', ...)
test('join refuses a verification_uri on another origin', ...)
test('private and leave call the device endpoints with the bearer token', ...)
test('an old config with salt and share is read without crashing and asks to join again', ...)
test('join never sends the hostname; the device name on the hub is the default', ...)
test('a hub that reports minConnector above this version logs once an hour and keeps sending', ...)
test('the local page offers no share level, no project list and no view-as-others', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh.
- [ ] **Step 5:** Thử tay đầu-cuối: hub dev + `node server.js join http://localhost:<cổng>` với `HOME` tạm và
  transcript mẫu → agent hiện trên đảo ở trình duyệt.
- [ ] **Step 6: Commit** `feat: the machine sends packet v1 with hashed keys and rooms`

### Task 9: Đăng nhập và phiên cho hub công khai

**Files:**
- Modify: `hub/auth.js`, `hub/google-check.js`
- Test: `tests/hub-auth.test.mjs`

**Interfaces:**
- `SESSION_IDLE_MS = HUB_SESSION_DAYS` ngày, `SESSION_MAX_MS = 180 d`. `requireSession` trả như cũ, thêm
  `user.subHash`.
- Hằng số `RETURN_RE = /^\/i\/[a-z2-7]{16}$/`.

Luật:
- Khi `!config.workspaceCheck`: `/auth/login` **không** gửi `access_type=offline`, `prompt=select_account`; không
  có vòng thử lại `prompt=consent`; không lưu `refresh_enc`; `google-check` không chạy. Khi `workspaceCheck`: giữ
  nguyên hành vi hôm nay (kể cả luật 24 giờ khi thiếu refresh token).
- Phiên: `expiresAt = min(lastSeen + SESSION_IDLE_MS, createdAt + SESSION_MAX_MS)`. `requireSession` so với giá trị
  trong RAM của `ctx.touch` trước, rồi tới DB; mỗi request hợp lệ gọi `ctx.touch.session` và `ctx.touch.user`.
- Callback: `members.blocked(sub)` → `banned` thì trang "tài khoản bị khoá" (403); `deleted` còn hạn thì trang "đăng
  ký lại sau ngày …" (403). Người dùng mới: `signup` limiter theo IP, hết lượt thì trang "thử lại ngày mai" (429);
  tạo `accountSecret` (32 byte ngẫu nhiên) và lưu bằng `seal(key, hex, 'acct:' + sub)`.
- Mọi request có phiên: nếu `members.blocked(sub)` là `banned` thì xoá phiên, trả 401.
- Đường quay lại: cookie `tr_next` chỉ nhận giá trị khớp `RETURN_RE`; giá trị khác thì về `/`.
- Đăng xuất: xoá phiên và gọi `streams.endSession(tokenHash)`.

- [ ] **Step 1: Test đỏ:**

```js
test('a public hub asks Google for no offline access and stores no refresh token', ...)
test('a domain-restricted hub still asks for offline access and runs the check', ...)
test('a session unused for 30 days is gone; used daily it lasts until day 180, not longer', ...)
test('a banned account is refused at the callback and loses its live session on the next request', ...)
test('an account deleted yesterday cannot sign up again; after 7 days it can', ...)
test('the 6th new account from one IP in a day is refused; existing accounts still sign in', ...)
test('tr_next accepts /i/<id> and nothing else (//evil, /i/../me, https://x)', ...)
test('logout closes that session’s streams within one ping', ...)
test('the account secret is sealed, differs per user and opens with the sub as AAD', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh. **Step 5: Commit** `feat: public sign-in: sliding sessions, no Google tokens`

### Task 10: Ghép máy

**Files:**
- Modify: `hub/pairing.js`, `hub/pages.js`
- Test: `tests/hub-pairing.test.mjs`

**Interfaces:**
- `POST /api/v1/device/start {name?, os, connector}` → `{device_code, user_code, verification_uri, interval,
  expires_in}`. `verification_uri` luôn là `config.origin + '/device'`.
- `POST /api/v1/device/token {device_code}` → 428 `authorization_pending` | 403 `access_denied` | 410
  `expired_token` | 429 `slow_down` | 200 `{token, viewToken, deviceId, islandId, islandName, accountSecret}`.
- `GET /device` (không đọc query), `POST /device/lookup`, `POST /device/approve`, `POST /device/deny` (form + CSRF).
- `POST /api/v1/device/private {on}` và `POST /api/v1/device/revoke` (Bearer token máy; thu hồi đi qua
  `members.revokeDevice`).
- `GET /api/v1/device/me` (Bearer token máy) → `{deviceId, islandId, islandName, minConnector?}`: cách máy kiểm
  token còn dùng được mà không gửi gói nào. Token máy vì vậy có bốn quyền: gửi trạng thái, đọc thông tin của chính
  nó, bật tắt riêng tư, tự thu hồi.
- Ghi `audit` cho: duyệt máy, từ chối máy, máy tự thu hồi (FR-M4).
- Token: `'trd_' + base64url(32 byte)`, `'trv_' + base64url(32 byte)`; hub chỉ lưu SHA-256.
- Tên máy: `name` gửi lên bị bỏ qua nếu rỗng; mặc định `"<Os> <n>"` với `n` là số máy của đảo + 1 (`Mac 1`,
  `Windows 2`, `Linux 1`). `os` ngoài `macos|windows|linux` → `other`.

Luật: người chưa có đảo duyệt mã → trang "bạn đang trong danh sách chờ", không tạo máy. Đảo đã có 5 máy chưa thu
hồi → trang nêu giới hạn và link `/me`. Sai mã 5 lần trong một giờ → chặn nhập mã một giờ cho tài khoản đó. Trang
duyệt hiện: tên máy, hệ điều hành, phiên bản connector, IP hoặc quốc gia (`CF-IPCountry` nếu có), và "yêu cầu cách
đây N phút". Duyệt xong: `notices.add(userId, 'device_added')` (Task 11 cung cấp; ở task này gọi qua `ctx.notify`
đã có sẵn dạng hàm rỗng).

- [ ] **Step 1: Test đỏ:**

```js
test('GET /device?code=ABCD-EFGH does not fill the code in', async () => {
  const html = await getText(h.url, '/device?code=ABCD-EFGH', a)
  assert.ok(!html.includes('ABCD-EFGH'))
})
test('the approval page shows the name, OS, origin and age of the request', ...)
test('the token response carries the island name and the account secret, once only', ...)   // lần hai: 410
test('the device token cannot open a stream, read /api/v1/me or save anything', ...)
test('the view token reads only /api/v1/view/*', ...)
test('a 6th device is refused; after revoking one it is accepted', ...)
test('5 wrong codes lock code entry for that account for an hour', ...)
test('a waitlisted user cannot approve a device', ...)
test('device/private on hides the island for every machine until off', ...)
test('device/revoke ends that device: next send is 401, its agents are gone, its view stream closes', ...)
test('the default device name comes from the OS, never from the name sent when it is empty', ...)
test('device/me answers with the island name for a live token and 401 for a revoked one, changing nothing', ...)
test('approve, deny and self-revoke each add one audit row', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh. **Step 5: Commit** `feat: pairing: no prefilled code, scoped tokens, 5 machines`

### Task 11: API tài khoản và thông báo

**Files:**
- Create: `hub/notices.js`
- Modify: `hub/me.js`, `hub/data.js` (thông báo), `hub/pages.js`
- Test: `tests/hub-me.test.mjs`

**Interfaces:**
- `data.js`: `addNotice(userId, kind, data, now)`, `listNotices(userId, {limit: 20})`, `readNotices(userId, ids,
  now)`.
- `createNotices(ctx) → {add(userId, kind, data)}`: ghi DB rồi `streams.notice(userId, {kind, data})`.
  `ctx.notify = notices.add`.
- Route (phiên; ghi thì thêm CSRF):

| Route | Trả về |
|---|---|
| `GET /api/v1/me` | Chạy `members.ensure`. `{csrf, role, island: {id, name, color, rev, hidden, private, removalAt} \| null, waitlist: {position} \| null, devices: [{id, name, os, connectorVer, createdAt, lastUsedAt}], notices: [{id, kind, data, at}], limits: {renamesLeft, devicesLeft}}` |
| `PATCH /api/v1/me/island {name?, color?}` | `{island}`; 422 `name_invalid` (kèm `reason`), 409 `name_taken`, 409 `name_held`, 429 `rate_limited` |
| `POST /api/v1/names/check {name}` | `{ok: true}` hoặc `{ok: false, reason}` (`reason` thêm `taken`, `held`) |
| `POST /api/v1/me/private {on}` | 204 |
| `PATCH /api/v1/me/devices/:id {name}` | 204; tên 1–32 ký tự, cùng bộ ký tự như tên đảo |
| `POST /api/v1/me/devices/:id/revoke` | 204 (qua `members.revokeDevice`); máy của người khác → 404 |
| `POST /api/v1/me/notices/read {ids}` | 204 |
| `POST /api/v1/me/delete {confirm}` | 204 + xoá cookie; `confirm` phải bằng tên đảo; đang bị khoá → 403 |

- `removalAt`: thời điểm reaper sẽ gỡ, chỉ có khi còn ≤ 7 ngày.
- Trang `/me` (server dựng, không script): tên đảo và form đổi tên, màu, công tắc riêng tư, danh sách máy và nút
  thu hồi, thông báo, nút xoá tài khoản có bước xác nhận gõ tên đảo. Form gửi tới các route `POST /me/...` tương ứng
  (form + trường `csrf`), dùng chung hàm xử lý với API.
- Đổi tên thành công: `live.setName` → dòng danh sách đổi trong patch kế tiếp.
- Ghi `audit` cho: đổi tên đảo, bật tắt riêng tư, thu hồi máy, xoá tài khoản (FR-M4).

- [ ] **Step 1: Test đỏ:**

```js
test('me runs ensure: a waitlisted user with a grant gets an island on the next call', ...)
test('rename: each bad format returns its reason; a clash differing only in case or accents is name_taken', ...)
test('rename: the old name is held 7 days for everyone else; its previous owner can take it back', ...)
test('rename: changing only the case or accents of your own name is allowed and not name_taken', ...)
test('rename: 429 carries Retry-After and retryAt (the next UTC midnight)', ...)
test('rename: the 4th in a day is 429; the new name reaches list streams within one patch', ...)
test('two concurrent renames to one free name: exactly one wins', ...)
test('PATCH island, private, device rename and revoke, delete: each without CSRF is 403', ...)
test('revoking or renaming another user’s device is 404', ...)
test('delete with the wrong confirm text is 422 and deletes nothing', ...)
test('delete removes the island from every list stream and ends the user’s streams', ...)
test('a notice is stored, pushed on the open stream and listed until read', ...)
test('removalAt appears only in the last 7 days', ...)
test('no response of /api/v1/me contains another user’s email or name', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh. **Step 5: Commit** `feat: account API: rename, private, machines, delete`

### Task 12: Quản trị và báo cáo

**Files:**
- Create: `hub/admin.js`, `hub/reports.js`
- Modify: `hub/data.js` (báo cáo), `hub/pages.js` (trang `/admin`), `hub/server.js` (đăng ký route)
- Test: `tests/hub-admin.test.mjs`

**Interfaces:**
- `data.js`: `addReport({islandId, reporterId, reason, note, day, now}) → 'ok' | 'dup'`,
  `listReports({open, before, limit})`, `resolveReport(id, adminId, now) → boolean`, `purgeReports(now, keepMs)`.
- Admin là người có email trong `config.ownerEmails` (`isOwner` hiện có), tính lại mỗi request.
- Route báo cáo (phiên + CSRF): `POST /api/v1/islands/:id/report {reason, note?}` → 204; `reason` thuộc
  `name|sign|abuse|other`; `note` ≤ 280 ký tự; trùng trong ngày → 204 (không lộ là đã báo); 10 mỗi ngày mỗi tài
  khoản; không tự báo cáo đảo của mình (422).
- Route admin (phiên + admin + CSRF cho thao tác ghi; không phải admin → 403), đúng bảng C6 của bản thiết kế:
  `GET /api/v1/admin/islands`, `POST …/islands/:id/hide {reason}`, `…/unhide`, `…/rename`, `…/delete`,
  `GET /api/v1/admin/users`, `POST …/users/:id/ban {reason}`, `…/unban`, `GET /api/v1/admin/reports`,
  `POST …/reports/:id/resolve`, `GET /api/v1/admin/audit`. Danh sách phân trang bằng `before` (id) và `limit` ≤ 200.

Luật: ẩn → `db.setHidden`, `live.setHidden(id, true)`, thông báo `island_hidden` cho chủ; chủ vẫn mở được đảo
mình (khung thường) và thấy lý do ở `/me`. Đặt lại tên → tên mới từ `pickFreeName`, tên cũ giữ 7 ngày, thông báo
`island_renamed`. Xoá đảo → `members.removeIsland`, thông báo `island_deleted`; chủ nhận đảo mới ở lần gọi
`/api/v1/me` kế tiếp. Khoá → `members.ban`, xoá phiên, đóng luồng, thu hồi mọi máy, ẩn đảo. Admin không khoá, xoá
hay ẩn đảo của admin khác (403). Mọi thao tác ghi `audit` với `actorId`, `action`, `target`, `ip`.

- [ ] **Step 1: Test đỏ:**

```js
test('every admin route is 403 for a member and 401 signed out', ...)       // lặp qua bảng route
test('hide removes the island from lists within one patch; its watchers get unavailable', ...)
test('the owner of a hidden island still opens it and sees the reason on /me', ...)
test('admin rename gives a pool name and holds the old one', ...)
test('admin delete: the owner gets a fresh default island on their next visit and a notice', ...)
test('ban: sessions gone, streams closed, devices 401, island hidden, sign-in refused', ...)
test('unban lets the same Google account sign in again', ...)
test('an admin cannot ban, hide or delete another admin', ...)
test('removing an email from HUB_OWNER_EMAILS and restarting makes that user a member', ...)
test('a report is stored once a day per reporter and island; the 11th in a day is 429', ...)
test('reporting your own island is 422; a note over 280 characters is 422', ...)
test('each admin write adds one audit row with actor, action, target and ip', ...)
test('admin lists paginate with before and never return more than 200', ...)
test('the user search finds a waitlisted user with no island', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh. **Step 5: Commit** `feat: admin: hide, rename, delete, ban; member reports`

### Task 13: Việc định kỳ

**Files:**
- Create: `hub/reaper.js`
- Modify: `hub/server.js`
- Test: `tests/hub-reaper.test.mjs`

**Interfaces:**
- `createReaper(ctx) → {runOnce(now) → {removed, warned, granted, devicesExpired, purged}, stop()}`. `server.js` gọi
  `runOnce` mỗi giờ qua `deps.setInterval`.
- Hằng số: `BATCH = 200`, `WARN_MS = 7 d`, `UNUSED_MS = 14 d`, `REVOKED_KEEP_MS = 30 d`, `AUDIT_ROW_MS = 180 d`,
  `AUDIT_IP_MS = 30 d`, `SIGNUP_IP_MS = 30 d`.

Thứ tự trong `runOnce`: (1) `db.idleIslands` (tối đa 200) → mỗi đảo `members.removeAccount(userId, {why})`;
(2) đảo còn ≤ 7 ngày và chưa có thông báo `removal_soon` chưa đọc → thêm thông báo; (3) `db.expireGrants`;
(4) số chỗ trống = `maxIslands − countIslands − activeGrants` → `db.grantOldest(n)` → thông báo `island_granted`;
(5) `db.expireDevices` → hook `onDevicesGone`; (6) các lệnh dọn: phiên, mã ghép, `name_holds`, `sub_marks` hết hạn,
máy thu hồi quá 30 ngày, nhật ký, báo cáo đã xử lý quá 180 ngày, `signup_ip` quá 30 ngày.

"Hoạt động" của chủ đảo là `users.last_seen_at` (mọi request có phiên), không phải lần đăng nhập.

- [ ] **Step 1: Test đỏ** (đồng hồ giả, `advance`):

```js
test('an island idle 60 days is removed with its account; the name is held; no deleted mark is left', ...)
test('an owner who only visits the page every week is never removed', ...)
test('an island whose machine sent yesterday is never removed even if the owner never visits', ...)
test('a never-paired, never-edited island is removed after 14 days without a visit', ...)
test('an island that was paired once follows the 60-day rule, not the 14-day one', ...)
test('the warning notice appears once, 7 days before removal, and a visit resets the clock', ...)
test('freed slots are granted to the oldest waiters and they are told', ...)
test('a device unused for 60 days is revoked: 401 on send, view stream closed', ...)
test('one run handles at most 200 islands; the next run takes the rest', ...)
test('a banned user’s island removal keeps the ban mark', ...)
test('audit IPs are cleared after 30 days and rows after 180', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh. **Step 5: Commit** `feat: the hourly reaper: idle islands, grants, expiry`

### Task 14: Endpoint chỉ-xem

**Files:**
- Create: `hub/view.js`
- Test: `tests/hub-view.test.mjs`

**Interfaces:**
- `GET /api/v1/view/stream` (Bearer `trv_…`, `head: false`): `streams.open(res, {…, deviceId, own: islandId})`.
- `GET /api/v1/view/layout` → `{rev: 0, layout: null}` ở 6a (GĐ6b trả layout thật).
- Token chỉ-xem của máy đã thu hồi hoặc hết hạn → 401. Luồng chỉ-xem tính vào trần toàn hub, không tính vào trần
  3 luồng mỗi tài khoản; mỗi máy tối đa 2 luồng chỉ-xem.

- [ ] **Step 1: Test đỏ:** luồng chỉ nhận `hello`, `island` của đảo mình và `ping`; không nhận `world`; token máy
  `trd_` vào endpoint này → 401; cookie vào endpoint này → 401; thu hồi máy thì luồng đóng trong một nhịp ping; đảo
  bị ẩn thì chủ vẫn xem được qua luồng chỉ-xem; luồng thứ ba của một máy bị từ chối.
- [ ] **Step 2–4:** đỏ → viết → xanh. **Step 5: Commit** `feat: view-only stream and layout for the owner's machine`

### Cổng đợt 3

- [ ] `tools/test.sh all`, `tools/test.sh perf`.
- [ ] Chạy hub ở chế độ `HUB_DEV_LOGIN=1` trên cổng riêng, DB tạm: đăng nhập hai tài khoản, ghép một máy bằng
  `node server.js join http://localhost:<cổng>` với `HOME` tạm và transcript mẫu; `curl` luồng của tài khoản kia
  thấy khung `island` có agent.
- [ ] Báo; ghi danh sách dọn.

---

## Đợt 4: trang, máy gửi v1, vận hành

### Task 15: Chữ 7 ngôn ngữ cho trang server dựng, CSP chỉ `'self'`

**Files:**
- Create: `hub/strings.js`, `web/vendor/react.js`, `web/vendor/react-dom.js`
- Modify: `hub/pages.js`, `hub/csp.js`, `claude-office.html`, `claude-assets.html`, `lib/web-assets.js`
- Test: `tests/hub-strings.test.mjs`, `tests/hub-hardening.test.mjs`

**Interfaces:**
- `strings.js`: `LANGS = ['vi','en','ja','ko','zh','es','th']`, `pickLang(acceptLanguage) → lang` (mặc định `en`),
  `t(lang, key, params) → string`. Mọi hàm trang trong `pages.js` nhận `lang` làm tham số đầu.
- `officeCsp(hashes)`: `script-src 'self' <hashes>` (bỏ `https://cdnjs.cloudflare.com`), thêm
  `require-trusted-types-for 'script'` và `trusted-types default`.
- React 18.3.1 UMD chép vào `web/vendor/` (đúng file đang nạp từ cdnjs; kiểm bằng giá trị SRI đang ghi trong
  `claude-office.html`). Tên file phải là `react.js` và `react-dom.js`: `ASSET_RE` trong `lib/web-assets.js` chỉ nhận tên dạng
  `[a-z0-9-]+.js` trong tối đa một thư mục con, nên tên có nhiều dấu chấm sẽ 404. `ASSET_RE` không đổi; file trong
  `vendor/` được miễn giới hạn 700 dòng trong `tests/web-style.test.mjs` (thêm ngoại lệ có chú thích).

- [ ] **Step 1: Test đỏ:**

```js
test('every language has exactly the keys and params of vi', ...)
test('every t() key used in pages.js exists; every key in the tables is used', ...)
test('no Vietnamese text is hard-coded in pages.js, pairing.js, me.js, admin.js', ...)
test('pickLang reads Accept-Language with q values and falls back to en', ...)
test('the office CSP has no external script host and requires trusted types', ...)
test('the vendored React files match the SRI hashes previously used', ...)
test('GET /web/vendor/react.js and react-dom.js are 200 through the hub and the local server', ...)
test('an island name with <script> and "onerror= is shown as text on /me, /admin and /device', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh. Trong `web/`: tìm mọi chỗ gán `innerHTML` / `insertAdjacentHTML`
  (`grep -rn "innerHTML\|insertAdjacentHTML\|outerHTML" web`); chỗ nào nhận chữ từ hub thì đổi sang `textContent`;
  chỗ nào là HTML tĩnh của chính trang thì đi qua một policy Trusted Types tên `default` khai báo trong một module
  `web/trusted.js`.
- [ ] **Step 5: Commit** `feat: hub pages in seven languages; scripts only from the hub itself`

### Task 16: Trình duyệt nói giao thức mới

**Files:**
- Modify: `web/world-link-ui.js`, `web/world-link.js`, `web/world-state.js`, `web/world-logic.js`,
  `web/world-local.js`
- Test: `tests/world-logic.test.mjs` (hoặc file test hiện có của `world-logic`), `tests/world-stream.test.mjs` (mới)

**Interfaces:**
- `WorldLogic` thêm hàm thuần: `applyWorld(state, frame) → state`, `applyPatch(state, patch) → state`,
  `filterRows(rows, {q, onlineOnly, mine}) → row[]`, `rowKey(name) → string` (cùng luật với `nameKey` của hub: test
  so hai cài đặt trên cùng bộ ca).
- `state.rows: Map<id, {id, name, online, busy}>`, `state.watching: id | null`, `state.sid`.
- Bỏ: `SLOTS`, `skyLayout`, `validSlot`, `capacity`.

Luật phía trình duyệt: nối `EventSource('/api/v1/stream' + (watch ? '?watch=' + id : ''))`; `hello` → lưu `sid`;
`world` → thay toàn bộ `rows`; `world.patch` → áp `up`, `rm`; `island` → tạo hoặc đồng bộ `IslandScene` của đảo đang
xem; `state: 'unavailable'` → về danh sách kèm một dòng thông báo; `notice` → hiện thông báo; `restarting` và mất kết
nối → giữ nguyên luật lùi nhịp và `retryMs` hiện có. Đổi đảo: `POST /api/v1/watch {sid, island}`; lỗi 404 → về danh
sách.

- [ ] **Step 1: Test đỏ:** `applyPatch` thêm, sửa, xoá đúng; patch nhắc tới id chưa có thì thêm; `filterRows` tìm
  không phân biệt hoa thường và dấu, lọc online, đảo của mình luôn đứng đầu, còn lại online trước rồi theo tên;
  `rowKey` khớp `nameKey` trên 20 ca; frame `island` cho đảo không phải đảo đang xem bị bỏ qua.
- [ ] **Step 2–4:** đỏ → viết → xanh. **Step 5: Commit** `feat: the page speaks the stream protocol v1`

### Task 17: Danh sách đảo và xem một đảo

**Files:**
- Create: `web/world-list.js`
- Modify: `web/world-render.js`, `web/world-draw.js`, `web/world-ui.js`, `web/world-panel.js`,
  `web/world-legend.js`, `web/world-pill.js`, `web/i18n/*.js`
- Delete (nếu không còn ai import): phần `drawSky8`, `drawSimpleIsland` và dữ liệu hình đảo nhỏ trong
  `web/world-ui.js`; `web/sky-island.js` nếu chỉ phục vụ bầu trời
- Test: `tests/world-list.test.mjs`, cập nhật `tests/i18n.test.mjs` chạy xanh

**Interfaces:**
- `WorldList` (component `h()`): ô tìm (`<input type="search">`), công tắc "đang online", danh sách ảo hoá (chỉ dựng
  các dòng trong khung nhìn; dòng cao cố định 44 px), mỗi dòng: chấm online, tên (qua `textContent`), số agent bận.
  Chọn một dòng → `navigate({view: 'one', focus: id})` và đổi địa chỉ thành `/i/<id>` bằng `history.pushState`.
- View còn hai: `'list'` và `'one'`. `'mine'` thành lối tắt mở đảo của mình. Phím Esc hoặc nút Quay lại → danh sách.
- Người đang chờ: dải thông báo "đang trong danh sách chờ, vị trí N" phía trên danh sách.
- Hướng dẫn ba bước cho người mới (US-01 AC3): hiện phía trên danh sách khi đảo của người dùng chưa từng nối máy:
  "1. Xây đảo của bạn", "2. Nối máy: chạy lệnh …", "3. Ghé đảo người khác". Có nút đóng; đã đóng thì nhớ trong
  `localStorage` (bọc `try/catch`). Bước 1 ở 6a dẫn tới đảo của mình (nút Xây dựng có từ 6b).
- Nút Báo cáo trong bảng thông tin đảo (đảo người khác); nút Xây dựng **không** hiện ở 6a (`canBuild()` vẫn sai ở
  chế độ hub).
- Ở 6a mọi đảo vẫn vẽ theo layout mặc định: giữ `hubPin(true)` khi vào chế độ hub. Chỉ đảo đang mở có `IslandScene`
  và chạy `step`; bỏ vòng chạy 4 lần/giây cho đảo nền (`OFF_MS`).

- [ ] **Step 1: Test đỏ:** với 1000 dòng, danh sách chỉ dựng số dòng vừa khung nhìn cộng đệm; gõ tìm lọc ngay; tên
  có thẻ HTML hiện thành chữ; không còn tham chiếu `WorldLogic.SLOTS`, `drawSky8`, `skyLayout`, `validSlot`,
  `world.slot.full` trong các file `web/world-*.js` và `web/island-scene.js` (test grep; chỉ quét các file này, vì
  `web/edit-pick.js` có một hằng `SLOTS` không liên quan); mọi khoá `tr()` mới có ở 7 bảng; đường dẫn `/i/<id>` mở thẳng đảo đó.
- [ ] **Step 2–4:** đỏ → viết → xanh; `npx --yes prettier@3.3.3 --write web`; `tests/web-style.test.mjs` và
  `tests/web.mjs moduleGraph` xanh (module mới phải được import từ `web/main.js`).
- [ ] **Step 5:** Thử tay trên trình duyệt với hub dev: danh sách, tìm, mở đảo, quay lại, mở link `/i/<id>` khi
  chưa đăng nhập, đổi kích thước xuống điện thoại.
- [ ] **Step 6: Commit** `feat: the island list with search replaces the sky of eight`

### Task 19: Số đo và thử tải

**Files:**
- Modify: `hub/health.js`
- Create: `tools/hub-load.mjs`
- Test: `tests/hub-health.test.mjs`

**Interfaces:**
- `/metrics` thêm: `terrarium_islands`, `terrarium_islands_online`, `terrarium_waitlist`, `terrarium_agents`,
  `terrarium_streams{kind="list|island|view"}`, `terrarium_ingest_total{result}`,
  `terrarium_http_responses_total{class="2xx|4xx|5xx|429"}`, `terrarium_event_loop_lag_ms{q="p50|p99"}`
  (`perf_hooks.monitorEventLoopDelay`), `terrarium_rss_bytes`, `terrarium_open_fds`,
  `terrarium_backup_age_seconds` (đọc mtime của file dấu do script sao lưu ghi). Bỏ các số đo có chữ `slotted`.
- `tools/hub-load.mjs --url <hub dev> --islands 1000 --viewers 2500 --busy 0.3 --seconds 120`: tạo tài khoản và máy
  qua đăng nhập dev, gửi gói theo nhịp, mở luồng, in: p50/p99 độ trễ từ gửi tới khung, số luồng bị cắt, số 429,
  và đọc `/metrics` mỗi 10 giây.

- [ ] **Step 1: Test đỏ** cho các số đo mới (tên, nhãn, giá trị đổi sau một hành động). **Step 2–4:** viết → xanh.
- [ ] **Step 5: Chạy thử tải trên máy làm việc** (hub dev, không tunnel): 1000 đảo, 2500 luồng, 30% đảo bận, 120
  giây. **Ngưỡng:** p99 vòng sự kiện < 100 ms; p99 độ trễ tới người xem < 2000 ms; không luồng nào bị cắt vì đệm;
  RSS < 400 MB. Ghi kết quả vào `tools/README.md`. Không đạt thì dừng, báo anh PO kèm số đo; không tự nới ngưỡng.
- [ ] **Step 6: Commit** `feat: hub metrics for the new model and a load tool`

### Task 20: Sao lưu, file triển khai, tài liệu

**Files:**
- Create: `tools/hub-backup.mjs`, `deploy/hub.service`, `deploy/hub-backup.service`, `deploy/hub-backup.timer`,
  `deploy/README.md`
- Modify: `docs/hub-setup.md`, `CHANGELOG.md`, `README.md`
- Test: `tests/hub-backup.test.mjs`

**Interfaces:**
- `node tools/hub-backup.mjs --db <file> --out <dir> [--mark <file>]`: tiến trình riêng; `backup()` của
  `node:sqlite` ra `<out>/hub-<ISO>.sqlite`; mở bản sao và chạy `PRAGMA integrity_check` (khác `ok` → thoát 1, xoá
  bản sao); ghi file dấu `--mark`. Nén, mã hoá và tải lên là các lệnh trong `hub-backup.service` (`zstd`, `age -r`,
  `rclone copyto`), không nằm trong script Node.
- Hub kích sao lưu sớm: sau xoá tài khoản, thu hồi máy, khoá tài khoản, hub tạo file `<StateDirectory>/backup-now`
  (gộp tối đa mỗi phút một lần); `hub-backup.path` của systemd theo dõi file đó.
- `deploy/hub.service`: đúng nội dung mục D3 của bản thiết kế.

- [ ] **Step 1: Test đỏ:** bản sao lưu lấy trong lúc hub đang ghi mở được và có đủ số dòng đã commit; DB hỏng →
  thoát 1 và không để lại file; file dấu được ghi; hub tạo `backup-now` sau một lần thu hồi máy và không tạo quá
  một lần mỗi phút.
- [ ] **Step 2–4:** viết → xanh.
- [ ] **Step 5:** Viết lại `docs/hub-setup.md`: biến môi trường mới; bỏ mục 8 đảo; mục "Hub công khai" (không
  refresh token) và "Hub theo tên miền công ty" (như hôm nay); admin; sao lưu và khôi phục theo mục D5 của bản thiết
  kế (kể cả bước xoá bảng `sessions` khi khôi phục và nơi cất `hub.env`); cấu hình Cloudflare theo D4; mục "Nâng cấp
  từ hub cũ: bắt đầu bằng DB mới".
- [ ] **Step 6:** `CHANGELOG.md` `[Unreleased]`; `README.md` phần hub.
- [ ] **Step 7: Commit** `feat: backup script, systemd units and the new hub setup guide`

### Cổng đợt 4 (cổng của cả bước 6a)

- [ ] `tools/test.sh all`, `tools/test.sh perf`, golden 6 đảo (`tools/golden-check.sh`), đo hiệu năng trang local
  bằng `tools/perf-frame.mjs` (trang local không được chậm đi: p50 trong +10%).
- [ ] Đối chiếu bảng E của bản thiết kế: mỗi dòng SEC-2, 6, 7, 8, 9, 10, 11, 14, 15, 16, 17 chỉ ra được ít nhất một
  test đang xanh (ghi tên test vào trang trạng thái). SEC-1, 3, 4, 5, 12, 13 thuộc 6-0 và 6c.
- [ ] Đối chiếu user story: US-01, 02, 03, 04, 05, 06 (layout mặc định), 07, 09 (không có bước cài hook), 11, 12, 13,
  17, 18, 19 đạt mọi AC. US-08, 10, 14, 15, 16, 20, 21 thuộc plan khác hoặc cổng của 6d.
- [ ] Một review toàn bộ nhánh; một task dọn cho danh sách dọn của bốn đợt.
- [ ] Báo anh PO và hỏi có push không.

## Ngoài phạm vi của plan này

Layout và editor trên hub (6b). Gói npm, chạy nền, hai chế độ, hình nền ở chế độ Hub (6c). Thử tải xuyên Cloudflare
Tunnel, kiểm thử xâm nhập, chính sách riêng tư, triển khai thật (6d). Windows và Linux cho connector (6e, 6f).
