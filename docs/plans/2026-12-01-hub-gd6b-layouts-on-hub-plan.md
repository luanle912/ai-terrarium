# Hub GĐ6b: layout và editor trên hub — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mỗi đảo trên hub hiện đúng layout chủ đảo đã xây, và chủ đảo xây đảo của mình ngay trên hub bằng editor
của Xây Đảo.

**Architecture:** Hub lưu layout theo đảo trong SQLite, kiểm bằng chính các module thuần của `web/` trong một worker,
và báo `rev` mới qua khung `island`. Khi xem đảo người khác, trình duyệt tải layout theo `rev`, dựng một `Built` và
gán vào `IslandScene.built` (đường `withBuilt` đã có). Khi sửa đảo của mình, trang mở ở chế độ `own`: chạy nguyên
đường của trang local (cảnh chính, `LayoutSync`, editor), chỉ thay nơi đọc ghi layout và nguồn trạng thái agent.

**Tech Stack:** Node ≥ 22.16, `node:sqlite`, `node:worker_threads`; trình duyệt: các module `web/` hiện có, `h()`,
`tr()`.

**Spec:** `docs/specs/2026-11-23-hub-gd6-requirements.md` (FR-E1–E8, FR-V5, FR-M7, FR-C10, NFR-P3, SEC-7, 8, 9) và
`docs/specs/2026-11-23-hub-gd6-system-design.md` (A3.3, A4, B2 bảng `layouts`, C4).

**Cần trước:** GĐ6a đã qua cổng (hub chạy trên `data.js`, `live.js`, `streams.js`; trang có danh sách và xem một
đảo). Bảng `layouts` và `layout_drafts` đã có từ Task 1 của 6a.

**Quy trình:** `docs/workflow.md`, cỡ L, ba đợt. Bước này đổi hình vẽ ở chế độ hub nên mỗi cổng chạy golden 6 đảo và
đo hiệu năng.

## Global Constraints

- Mọi ràng buộc chung của plan 6a vẫn áp dụng (không package ngoài, một server, mọi SQLite qua `data.js`, CSRF cho
  route ghi, `no-store`, 7 ngôn ngữ, module `web/` ≤ 700 dòng và dòng ≤ 120 ký tự).
- Layout mặc định và trang local phải **giống từng bit** như trước: `tools/golden-check.sh` trên 6 đảo gốc không đổi,
  hiệu năng trang local p50 trong +10% (`tools/perf-frame.mjs`).
- Các module thuần `layout-*.js`, `build-*.js`, `catalog-*.js` không import `office-scene.js`, React hay DOM: hub nạp
  chúng bằng `await import()`.
- Layout trên hub không bao giờ chứa `zones[].project` hay khoá lạ. Trần cỡ: `LayoutSchema.MAX_BYTES` (262144).
- Thân phản hồi của các route layout trên hub có **đúng dạng** của server local (`{ok, rev, issues?}`,
  `{ok: false, rev, editor?, at?}`, `{stale: true, rev}`…) với cùng mã HTTP, để `LayoutSync` dùng chung. Đây là
  ngoại lệ có chủ ý so với dạng lỗi `{error: {code}}` của các route khác.
- Layout của đảo dùng `Cache-Control: private, no-cache` + `ETag`; không bao giờ `immutable`.
- Mỗi tài khoản: 30 lần lưu mỗi giờ, một lần lưu đang chờ kiểm; nháp theo thùng token: dồn tối đa 4, hồi 2 mỗi
  giây (editor tự lưu sau 1,5 giây, lưu lại ngay khi có sửa trong lúc đang lưu, và lưu một lần lúc mở). Hàng đợi kiểm tối đa
  50; đầy thì 503.
- Mỗi khung hình: không `shadowBlur`, filter, `getImageData`, gradient hay canvas mới; không cấp phát theo món (ràng
  buộc của Xây Đảo).

## Review Focus

1. **Layout do người lạ gửi** (JSON 256 KB toàn khoá lạ, toạ độ ở biên, bản `v` mới hơn hub, bản cố làm worker chạy
   lâu): hub từ chối hoặc dọn sạch, worker không treo hub, người khác không bị ảnh hưởng. Test ở Task 1, 3.
2. **Hai tab và hai lần lưu đua nhau** (Xong ở tab A khi tab B giữ nháp; hai lần Xong cùng `baseRev`; worker trả lời
   sau khi một lần lưu khác đã xong): đúng một bản thắng, không mất bản nào mà không báo. Test ở Task 3.
3. **Layout của đảo đang xem đổi hoặc biến mất** (chủ bấm Xong, đảo bị ẩn, hub trả 304, mạng rớt giữa chừng): người
   xem thấy bản mới trong 5 giây hoặc giữ bản cũ, không trắng đảo, không vẽ layout của đảo trước. Test ở Task 6.
4. **Layout nặng và layout cũ** (đảo cỡ lớn 600 món; layout lưu từ phiên bản schema trước): xem được ở 60 khung hình
   mỗi giây; bản cũ được nâng cấp khi đọc. Test ở Task 6, 7 và cổng.
5. **Rời editor giữa chừng** (đóng tab, mất mạng khi bấm Xong, phiên hết hạn khi đang sửa): nháp còn, có thông báo,
   không mất việc. Test ở Task 9, 10.

---

## Sơ đồ file

| File | Trách nhiệm | Trạng thái |
|---|---|---|
| `web/layout-schema.js` | Thêm `strip` (dựng lại theo trường đã biết) và `texts` (mọi chuỗi tự do) | sửa |
| `hub/data.js` | Câu lệnh cho `layouts`, `layout_drafts` | sửa |
| `hub/layouts.js` | Kho layout theo đảo: đọc, lưu, nháp, khoá tab, hàng đợi kiểm, hạn mức; các route | mới |
| `hub/view.js` | `GET /api/v1/view/layout` trả layout thật | sửa |
| `web/layout-sync.js` | Nơi gửi tuỳ biến được: URL, header, cách giữ khoá | sửa |
| `web/office-build.js` | `buildGet` đi qua `LayoutSync`; `canBuild` cho chế độ `own` | sửa |
| `web/world-layouts.js` | Tải layout của đảo đang xem, cache theo `rev`, dựng `Built` | mới |
| `web/island-scene.js`, `web/world-draw.js` | Dùng `built` của từng đảo; bỏ ghim mặc định khi có layout | sửa |
| `web/island-life.js`, `web/island-lake-life.js`, `web/prop-use.js` | Bảng theo cảnh, không dựng lại mỗi lần đổi | sửa |
| `web/own-boot.js` | Khởi động trang ở chế độ `own`: nguồn trạng thái và nơi lưu layout là hub | mới |
| `hub/server.js`, `hub/pages.js` | Route `/build`, `/api/config` cho chế độ `own`, form nhập layout ở `/me` | sửa |

Thuật ngữ: **chế độ `own`** là trang `/build` của hub, nơi chủ đảo thấy đảo mình bằng cảnh chính (như trang local)
và có nút Xây dựng.

---

## Đợt 1: hub lưu và kiểm layout

### Task 1: Dọn layout theo trường đã biết

**Files:**
- Modify: `web/layout-schema.js`
- Test: `tests/layout-strip.test.mjs`

**Interfaces:**
- Produces: `LayoutSchema.strip(doc, {zoneProjects = true} = {}) → doc`: dựng một tài liệu mới chỉ gồm các khoá mà
  `clean` kiểm tra và hiểu, ở cấp cao nhất và trong từng phần tử của từng danh sách; `zoneProjects: false` thì mỗi
  phần tử `zones` chỉ còn `cell`. Hàm thuần, không sửa đầu vào, đầu vào đã qua `clean`.
- Produces: `LayoutSchema.texts(doc) → string[]`: mọi chuỗi do người dùng gõ tự do trong tài liệu (tên project của
  khu, chữ trên biển, và bất kỳ trường chuỗi nào `clean` chấp nhận mà không so với một danh sách giá trị cố định).

- [ ] **Step 1:** Đọc `clean` trong `web/layout-schema.js` và lập bảng: mỗi danh sách (`floors`, `paths`, `cover`,
  `walls`, `items`, `zones`, …), các khoá nó chấp nhận, khoá nào là chuỗi tự do. Ghi bảng đó thành chú thích ngay
  trên `strip`. Bảng này là nguồn cho `strip` và `texts`.
- [ ] **Step 2: Test đỏ:**

```js
test('strip of the default layout equals the default layout', ...)          // deepEqual, mọi cỡ đảo
test('strip of every fixture layout that passes clean builds to the same Built', ...)   // LayoutBuild.build, so revOf
test('an unknown key at the top level and inside one entry of every list is gone', () => {
  const doc = withJunk(fixture)            // thêm { evil: 'x', __proto__x: 1 } vào mọi nơi
  assert.ok(!JSON.stringify(LayoutSchema.strip(doc)).includes('evil'))
})
test('strip does not change its input', ...)
test('zoneProjects false leaves zones with cell only', ...)
test('texts lists every free string and no style or kind id', ...)
test('strip keeps the fields added after v1: size xs, item o, hide, wn, holiday, door u', ...)
```

- [ ] **Step 3–4:** viết → xanh. `tools/test.sh` (cả suite) xanh: `clean` không đổi hành vi.
- [ ] **Step 5: Commit** `feat: a layout can be rebuilt from its known fields only`

### Task 2: Câu lệnh layout trong `data.js`

**Files:**
- Modify: `hub/data.js`
- Test: `tests/hub-data-layout.test.mjs`

**Interfaces:**
- Produces:
  - `getLayout(islandId) → {rev, doc: string | null, savedAt} | null` (không có dòng → `null`, nghĩa là `rev` 0 và
    layout mặc định).
  - `getPrevLayout(islandId) → {rev, doc, savedAt} | null`.
  - `putLayout({islandId, baseRev, doc, now}) → {ok: true, rev} | {ok: false, rev}`: trong `tx`; `rev` hiện tại khác
    `baseRev` → thua; thắng thì bản hiện tại thành `prev_*`, `rev` mới = `baseRev + 1`, và xoá nháp của đảo.
  - `getDraft(islandId) → {baseRev, doc, tab, at} | null`.
  - `putDraft({islandId, baseRev, doc, tab, now, take, lockMs}) → {ok: true, at} | {held: {tab, at}} |
    {stale: true, rev}`.
  - `touchDraft(islandId, tab, now) → boolean`, `dropDraft(islandId, tab) → 'ok' | 'held' | 'none'`.

- [ ] **Step 1: Test đỏ:**

```js
test('no row means rev 0 and the default', ...)
test('putLayout with the current rev wins once; the same baseRev again loses and reports the rev', ...)
test('the winner becomes current, the old current becomes prev, the draft is gone', ...)
test('putLayout doc null (back to default) keeps rev counting up and keeps prev', ...)
test('putDraft by another tab within lockMs is held; with take it wins; after lockMs it wins', ...)
test('putDraft on an old baseRev is stale and reports the rev', ...)
test('dropDraft by a tab that does not hold it is held and removes nothing', ...)
test('deleting the island removes layout and draft', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh. **Step 5: Commit** `feat: layout and draft queries with compare-and-set`

### Task 3: Kho layout của hub

**Files:**
- Create: `hub/layouts.js`
- Test: `tests/hub-layouts.test.mjs`

**Interfaces:**
- Consumes: Task 1, 2; `createChecker` của `lib/layout-check.js`; `checkName` không dùng, dùng
  `bannedIn(text, banned) → boolean` thêm vào `hub/names.js` (so trên `nameKey(text)` đã bỏ khoảng trắng).
- Produces: `createLayouts(ctx, {check, migrate, clean}) → layouts`:
  - `read(islandId) → {rev, layout: object | null}`
  - `mine(islandId) → {rev, layout, draft?: {baseRev, layout, editor, at, fresh}}`
  - `prev(islandId) → {layout, savedAt} | null`
  - `save(islandId, userId, {baseRev, tab, layout}) → Promise<{status, body}>`
  - `saveDraft(islandId, userId, {baseRev, tab, layout, take}) → Promise<{status, body}>`
  - `touch(islandId, tab) → {status, body}`, `drop(islandId, tab) → {status, body}`
  - `stats() → {queue, checking}`; `close()`
- Hằng số: `LOCK_MS = 60_000`, `QUEUE_MAX = 50`, `SAVES_PER_HOUR = 30`, `DRAFT_BURST = 4`, `DRAFT_PER_SEC = 2`,
  `TAB_RE = /^[A-Za-z0-9-]{1,64}$/`.

Thứ tự trong `save`: (1) `tab` sai dạng hoặc `baseRev` không phải số nguyên ≥ 0 → 400; (2) hạn mức 30 lần mỗi giờ →
429; (3) tài khoản đã có một lần lưu đang chờ → 429; (4) hàng đợi đủ 50 → 503; (5) nháp đang do tab khác giữ còn
hạn → 409 `{ok: false, rev, editor, at}`; (6) `layout === null` → bỏ qua bước kiểm, sang (10); (7) cỡ JSON quá
`MAX_BYTES` → 422; `migrate.up` → `clean` (lỗi → 422 `{ok: false, issues}`) → `strip(doc, {zoneProjects: false})`;
(8) `texts(doc)` có từ cấm → 422 với issue `text.banned`; (9) `check(doc)` trong worker: có issue mức từ chối → 422;
worker lỗi hoặc quá hạn → 500; (10) `db.putLayout`: thua → 409 `{ok: false, rev}`; thắng → `live.setRev`, trả 200
`{ok: true, rev, issues?}` (issue mức nhắc).

Tài liệu lưu xuống là bản **sau** `migrate` và `strip`, không phải bản người dùng gửi.

- [ ] **Step 1: Test đỏ** (checker giả tiêm qua `check` để điều khiển thời điểm trả lời):

```js
test('a valid layout is saved stripped: unknown keys and zone projects are not in the stored text', ...)
test('a layout over MAX_BYTES, an invalid one and one with a banned sign text are 422 with issues', ...)
test('a layout of a newer schema version is 422 and nothing is stored', ...)
test('an older schema version is migrated before it is stored', ...)
test('a reject from the rules is 422; a warning is 200 with issues', ...)
test('a checker timeout is 500 and the next save still works', ...)
test('two saves with one baseRev: the second to finish gets 409 with the new rev', async () => {
  // check giả giữ lần A; lần B (tài khoản khác không được: cùng đảo, nên cho B đi trước bằng cách thả theo thứ tự)
})
test('a save that was checked while another save landed loses with 409, not a silent overwrite', ...)
test('the 31st save in an hour is 429; a second save while one is pending is 429', ...)
test('the 51st queued check is 503 and does not count against the hourly limit', ...)
test('save while another tab holds a fresh draft is 409 with editor and at', ...)
test('draft: stale baseRev, held, take', ...)
test('draft: open + autosave + an immediate re-save within one second are all accepted; the 5th in a burst is 429', ...)
test('saving sets the new rev on the live island so its frame carries it', ...)
test('layout null resets to the default and skips the checker', ...)
test('the response bodies have the same keys as lib/layout-store.js for each outcome', ...)   // so với store local
```

- [ ] **Step 2–4:** đỏ → viết → xanh. Một `createChecker` dùng chung cho cả hub; `close()` của hub đóng nó.
- [ ] **Step 5: Commit** `feat: the hub's layout store: strip, check off the loop, limits`

### Task 4: Route layout

**Files:**
- Modify: `hub/layouts.js` (thêm `routes`), `hub/server.js`, `hub/view.js`, `hub/health.js`
- Test: `tests/hub-layout-api.test.mjs`

**Interfaces:**

| Route | Quyền | Việc |
|---|---|---|
| `GET /api/v1/islands/:id/layout` | phiên | `{rev, layout}`; `ETag: "<rev>"`; `If-None-Match` khớp → 304; `Cache-Control: private, no-cache`. Đảo ẩn → 404 trừ chủ và admin; không có đảo → 404 |
| `GET /api/v1/me/layout` | phiên, có đảo | `layouts.mine` |
| `GET /api/v1/me/layout/prev` | phiên, có đảo | `layouts.prev` hoặc `null` |
| `PUT /api/v1/me/layout` | phiên + CSRF | thân ≤ 262144 + 1024 byte; `layouts.save` |
| `PUT /api/v1/me/layout/draft` | phiên + CSRF | `layouts.saveDraft` |
| `POST /api/v1/me/layout/draft/touch` | phiên + CSRF | `layouts.touch` |
| `DELETE /api/v1/me/layout/draft` | phiên + CSRF | thân `{tab}`; `layouts.drop` |
| `GET /api/v1/view/layout` | token chỉ-xem | `layouts.read` của đảo mình, cùng luật ETag |

Không có route nào nhận id đảo để ghi: đảo luôn là đảo của phiên.

Khởi động lại: `db.listIslands()` phải trả `rev` của từng đảo (`LEFT JOIN layouts`, không có dòng thì 0), để
`live.load` có `rev` đúng ngay từ đầu; thiếu bước này thì sau khi hub khởi động lại mọi khung mang `rev` 0 và người
xem thấy đảo mặc định cho tới khi chủ lưu lại. `/metrics` thêm `terrarium_layout_queue` và
`terrarium_layout_saves_total{result}`.

- [ ] **Step 1: Test đỏ:**

```js
test('a member reads another island’s layout; signed out is 401', ...)
test('If-None-Match with the current rev is 304 with no body; after a save it is 200', ...)
test('the layout response is private, no-cache and never immutable', ...)
test('a hidden island’s layout is 404 for members, 200 for its owner and for an admin', ...)
test('every write without CSRF or with a foreign Origin is 403', ...)
test('a 300 KB body is 413 before it is parsed', ...)
test('a user with no island (waitlisted) gets 404 on /me/layout', ...)
test('after Done, someone watching the island gets an island frame with the new rev within 1 s', ...)
test('the view token reads its own island’s layout and nothing else', ...)
test('removing the island (self, admin, reaper) makes its layout 404', ...)
test('after a hub restart the island frame still carries the saved rev', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh. **Step 5: Commit** `feat: layout API on the hub with ETag and owner-only writes`

### Cổng đợt 1

- [ ] `tools/test.sh all`, `tools/test.sh perf`; golden 6 đảo (không đổi); báo; danh sách dọn.

---

## Đợt 2: xem đảo người khác đúng layout

### Task 5: Bảng theo cảnh thay cho dựng lại mỗi lần đổi

**Files:**
- Modify: `web/island-life.js` (quanh dòng 155, `TODO(Hub phase)`), `web/island-lake-life.js` (quanh dòng 44),
  `web/prop-use.js`
- Test: `tests/scene-swap.test.mjs` (mới), các test hiện có của ba module

**Interfaces:**
- Mỗi module giữ bảng của mình trong một `WeakMap<Built, Table>`; `onBuilt` chỉ tra hoặc dựng một lần cho mỗi
  `Built`. Không đổi API công khai của ba module.

- [ ] **Step 1: Test đỏ:**

```js
test('swapping between two Builts 1000 times builds each table once', () => {
  const calls = spyOnBuilders()
  for (let i = 0; i < 1000; i++) { SceneLayout.withBuilt(a, noop); SceneLayout.withBuilt(b, noop) }
  assert.equal(calls.geo, 2); assert.equal(calls.lake, 2); assert.equal(calls.propUse, 2)
})
test('a Built that is no longer referenced can be collected', ...)        // WeakMap, không giữ tham chiếu mạnh
test('with one Built the tables equal what the module computed before', ...)   // so với giá trị trước khi sửa
```

- [ ] **Step 2–4:** đỏ → viết → xanh; xoá hai chú thích `TODO(Hub phase)`.
- [ ] **Step 5:** `tools/test.sh perf` cho các test đo thời gian của ba module; golden `base-m` không đổi.
- [ ] **Step 6: Commit** `perf: scene tables are kept per build, not rebuilt on every swap`

### Task 6: Tải và dựng layout của đảo đang xem

**Files:**
- Create: `web/world-layouts.js`
- Modify: `web/island-scene.js`, `web/world-link-ui.js`, `web/world-state.js`
- Test: `tests/world-layouts.test.mjs`

**Interfaces:**
- Produces: `createWorldLayouts({fetch, build, events, vet, max = 8}) → wl`:
  - `want(id, rev) → void`: báo đảo `id` đang ở `rev` (gọi khi nhận khung `island`).
  - `builtFor(id) → Built | null`: `Built` sẵn dùng cho đảo đó; `null` nghĩa là dùng mặc định (layout `null`, chưa
    tải xong, hoặc tải lỗi).
  - `state(id) → 'default' | 'loading' | 'ready' | 'error'`.
  - `onReady(fn)`: gọi khi một `Built` mới sẵn sàng (để vẽ lại).
  - `eventsChanged()`: sự kiện hoặc mùa của người xem đổi → dựng lại `Built` của đảo đang giữ.
- `IslandScene`: trước mỗi `frame` và `draw`, `this.built = host.worldLayouts.builtFor(this.id)`.

Luật: `want(id, rev)` với `rev === 0` → `default`. `rev` khác bản đang giữ → `GET /api/v1/islands/<id>/layout` kèm
`If-None-Match`; 200 → `vet(doc)` (nâng phiên bản và kiểm như trang local làm với layout từ server) → `build(doc,
{events, own: true})` → `ready`; 304 → giữ; 404 → `default`; lỗi mạng hoặc `vet` từ chối → `error`, giữ `Built` cũ
nếu có, thử lại sau 5, 15, 60 giây. Phản hồi về muộn cho một `rev` cũ hơn bản đang chờ thì bỏ. Giữ tối đa 8 đảo, bỏ
đảo lâu không xem nhất. Trong lúc `loading` lần đầu, đảo hiện bằng layout mặc định có một nhãn "đang tải đảo" qua
`tr()`.

- [ ] **Step 1: Test đỏ** (fetch giả):

```js
test('rev 0 uses the default and fetches nothing', ...)
test('a new rev fetches once, builds once, and reports ready', ...)
test('the same rev again fetches nothing; a 304 keeps the Built', ...)
test('a response for rev 3 arriving after rev 4 was requested is dropped', ...)
test('a 404 falls back to the default; a network error keeps the old Built and retries at 5, 15, 60 s', ...)
test('a layout that vet rejects is an error, not a crash, and the island shows the default', ...)
test('the 9th island evicts the least recently viewed', ...)
test('eventsChanged rebuilds with the new events and keeps the same layout text', ...)
test('island A’s Built is never returned for island B', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh.
- [ ] **Step 5: Commit** `feat: a viewed island is built from its owner's layout`

### Task 7: Vẽ đảo có layout riêng

**Files:**
- Modify: `web/world-draw.js` (`drawOne`, `hubPin`), `web/island-scene.js` (`dogWorld`, bộ nhớ ảnh),
  `web/world-ui.js`
- Test: `tests/island-scene-built.test.mjs`, golden mới

**Interfaces:**
- `drawOne`: hệ số phóng tối đa lấy từ `LayoutFrame.kMax` của `Built` đang vẽ thay cho `Math.min(4, …)`.
- `IslandScene.dogWorld`: lấy vị trí của chó từ `Built` hiện tại ở mỗi lần `built` đổi, không chụp một lần lúc tạo.
- `SCENE_ISLAND_CACHE`: khi đầy thì bỏ mục cũ nhất thay cho `clear()`; trần 6.
- `hubPin(true)` vẫn ghim mặc định cho cảnh chính của trang; đảo có `built` riêng vẽ qua `withBuilt` (đường đã có ở
  `island-scene.js` dòng 267–273).

- [ ] **Step 1: Test đỏ:** đảo cỡ `l` dùng `kMax` của nó, không phải 4; đổi `built` thì `dogWorld` đổi theo; mở lần
  lượt 7 đảo khác layout không làm mất ảnh của đảo đang hiện; đảo không có layout vẽ giống hệt trước (so op-log với
  bản trước task).
- [ ] **Step 2–4:** đỏ → viết → xanh.
- [ ] **Step 5: Golden mới cho chế độ hub:** thêm ba ảnh gốc `hub-default`, `hub-heavy` (fixture nặng cỡ `l`),
  `hub-town` (fixture nhiều toà) vào bộ golden: trang hub dev, một đảo mang layout fixture, chụp ở chế độ xem một
  đảo. `hub-default` phải bằng `base-m` trong dung sai của spec Xây Đảo mục 4.5.
- [ ] **Step 6: Đo:** `tools/perf-frame.mjs` trên chế độ xem một đảo với `hub-heavy`: p50 ≤ 9 ms, p95 ≤ 12 ms (ngân
  sách fixture nặng của Xây Đảo). Ghi vào `tools/README.md`.
- [ ] **Step 7: Commit** `feat: islands with their own layout draw at their own size and cache`

### Cổng đợt 2

- [ ] `tools/test.sh all`, `tools/test.sh perf`, golden 6 đảo gốc + 3 ảnh hub, đo hiệu năng trang local và trang hub.
- [ ] Thử tay: hai tài khoản trên hub dev; đặt layout cho tài khoản A bằng `curl` tới `PUT /api/v1/me/layout` với
  một fixture; tài khoản B mở đảo A thấy đúng layout; A lưu bản khác, B thấy đổi trong 5 giây.

---

## Đợt 3: xây đảo trên hub

### Task 8: `LayoutSync` gửi tới nơi tuỳ biến

**Files:**
- Modify: `web/layout-sync.js`, `web/office-build.js`, `web/office-build-draft.js`
- Test: `tests/layout-sync.test.mjs` (file test hiện có của module), `tests/layout-sync-transport.test.mjs` (mới)

**Interfaces:**
- `LayoutSync.start(host, {…, transport})` với `transport = {url: string, headers: () => object,
  touch: boolean, readOnly: boolean}`. Mặc định (trang local): `{url: '/api/layout', headers: () => ({'X-Terrarium': 'layout'}),
  touch: false}`: hành vi không đổi một byte.
- `LayoutSync.pullFull(host) → Promise<{rev, layout, draft?}>`: thay cho `buildGet` đang tự gọi `fetch` trong
  `office-build.js:156`; `buildGet` gọi hàm này.
- `LayoutSync.receive(host, snap, url)`: hôm nay hàm này gán `s.url = url` (`layout-sync.js:229`) và trang local gọi
  nó với `'/api/layout'` (`web/office.js:475`). Khi `start` nhận một `transport`, `receive` **không** được ghi đè
  URL của transport đó: tham số `url` chỉ có hiệu lực với transport mặc định.
- `send` hôm nay ném lỗi với mọi mã khác 200, 409, 422 (`layout-sync.js:315`). Đổi: với 401, 429, 503 nó trả
  `{ok: false, status, retryAfter?}` thay vì ném, để editor hiện đúng câu và giữ nháp; mã khác vẫn ném như cũ. Server
  local không trả ba mã này cho route layout nên hành vi trang local không đổi.
- `transport.readOnly === true`: `save`, `saveDraft`, `dropDraft` không gửi gì và trả `{ok: false, status: 405}`;
  `canBuild()` thêm điều kiện `!this.layoutSync.readOnly`.
- `transport.touch === true`: ở nhịp giữ khoá (`HOLD_MS`), khi không có thay đổi để lưu, gọi
  `POST <url>/draft/touch {tab}` thay cho gửi lại cả nháp.

- [ ] **Step 1: Test đỏ:**

```js
test('with the default transport every request is byte-for-byte what it was', ...)   // ghi lại URL, method, header, body
test('a custom transport sends its headers on pull, save, saveDraft, dropDraft and pullPrev', ...)
test('headers() is called per request, so a rotated CSRF token is picked up', ...)
test('touch true sends a touch at the hold interval when nothing changed, and the draft when something did', ...)
test('buildGet no longer calls fetch itself', ...)                // grep trong test: không còn s.fetch(s.url trong office-build.js
test('receive does not replace the URL of a custom transport', ...)
test('send returns the status for 401, 429 and 503 and still throws for a 500', ...)
test('a readOnly transport sends no write and canBuild is false', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh; `tools/test.sh` xanh (trang local không đổi).
- [ ] **Step 5: Commit** `refactor: LayoutSync sends through a transport the page can swap`

### Task 9: Trang ở chế độ `own`

**Files:**
- Create: `web/own-boot.js`
- Modify: `web/world-local.js` (chỗ đọc `/api/config`, dòng 36), `web/office.js`, `web/office-build.js`
  (`canBuild`), `hub/server.js` (route `GET /build`), `hub/auth.js` (`/api/config`)
- Test: `tests/own-boot.test.mjs`, `tests/hub-boot.test.mjs`

**Interfaces:**
- Hub: `GET /build` phục vụ `claude-office.html` cho người đã đăng nhập và có đảo (chưa có đảo → chuyển về `/`).
  `GET /api/config` khi `Referer` hoặc tham số `?page=build`: trang gửi `GET /api/config?page=build` và hub trả
  `{mode: 'own', v: 1, csrf, me: {islandId, role}}`. Trang thường vẫn nhận `mode: 'world'`.
- `own-boot.js`: `startOwn(host, cfg)`:
  - Đặt `host.localBoot = true`, `host.ownMode = true`, không gọi `startWorld`.
  - `LayoutSync.start` với `transport = {url: '/api/v1/me/layout', headers: () => ({'X-CSRF-Token': csrf}),
    touch: true}`.
  - Nguồn trạng thái: `EventSource('/api/v1/stream?watch=' + cfg.me.islandId)`. Với mỗi khung `island`,
    `own-boot.js` **không** gọi `host.fromServer` (hàm đó của trang local còn đọc cài đặt, usage và gán lại URL
    layout; xem `web/office.js:469-476`). Thay vào đó nó làm đúng hai việc mà `fromServer` làm cho cảnh:
    (a) `LayoutSync.receive(host, {layoutRev: frame.rev})` để trang tải layout khi `rev` đổi; (b) đưa danh sách
    session vào cảnh bằng đường `syncLive` cùng luật giữ snapshot mà `web/office-agents.js:71-78` đang dùng. Trước
    khi viết, đọc hai đoạn code đó và ghi lại trong chú thích đầu `own-boot.js` những gì `fromServer` làm mà chế độ
    `own` bỏ qua.
    `sessions` dựng từ `frame.agents` bằng `ownSessions(agents) → Session[]` (hàm thuần xuất từ `own-boot.js`):
    `id = key`, `parentId = parent`, `status = state`, `tool` = tên chuẩn theo `toolKind` (`shell → Bash`,
    `edit → Edit`, `read → Read`, `search → Grep`, `web → WebFetch`, `subagent → Task`, `mcp → mcp__hub`,
    `other → null`), `project = zone ? 'Zone ' + zone : ''`, `name`, `cwd`, `model` rỗng, `tokens: 0`.
  - Cài đặt trang (mùa, sự kiện, ngôn ngữ): dùng bộ nhớ của trình duyệt như chế độ hub hiện nay
    (`world-state.js:117`), không gọi `/api/settings`.
- `canBuild()`: `!wallpaper && localBoot && !world && !hubPinned && layoutSync` (không đổi): ở chế độ `own` các điều
  kiện này đều đúng.
- Ẩn ở chế độ `own`: công cụ gán project cho khu và bảng project gần đây (`host.ownMode` → không dựng); bảng nối
  hub của trang local (`world-local.js`); thanh usage (`noUsage`); nhật ký.
- Thanh trên cùng có nút "Về đảo của tôi" → `/i/<islandId>`.

- [ ] **Step 1: Test đỏ:**

```js
test('ownSessions maps every state and toolKind and never throws on an unknown one', ...)
test('agents in one zone share a project label so they sit together', ...)
test('/build signed out goes to login; with no island it goes to /', ...)
test('/api/config?page=build answers mode own only to a signed-in user with an island', ...)
test('in own mode the zone-project tool is not offered and canBuild is true', ...)
test('an island frame with a new rev makes the page pull the layout once', ...)
test('a stream error keeps the scene and reconnects with the page’s usual backoff', ...)
test('own mode makes no request to /api/settings, /events, /snapshot or /api/layout', ...)
test('agents from the stream are seated in the scene (syncLive ran), not only stored', ...)
test('after a frame arrives the layout URL is still /api/v1/me/layout', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh. Module mới được import từ `web/main.js`; i18n đủ 7 bảng.
- [ ] **Step 5: Commit** `feat: the owner's page on the hub runs the local scene on hub data`

### Task 10: Nút Xây dựng, Xong, Huỷ trên hub

**Files:**
- Modify: `web/world-panel.js` hoặc `web/world-render.js` (nút trên đảo của mình), `web/office-build.js`,
  `web/own-boot.js`, `web/i18n/*.js`
- Test: `tests/own-build.test.mjs`; thử tay trên trình duyệt

**Interfaces:**
- Trên `/i/<đảo của mình>`: nút "Xây dựng" (chỉ khi `me.islandId === id` và màn hình đủ rộng theo luật hiện có của
  editor) → chuyển tới `/build#build`. Trang `own` thấy `#build` thì gọi `enterBuild()` sau khi layout đã tải.
- Sau `buildEnd('done')` hoặc `buildEnd('cancel')` ở chế độ `own`: ở lại `/build` (đảo của mình, cảnh chính); người
  dùng tự bấm "Về đảo của tôi".
- Lỗi khi lưu (nhờ `send` trả mã, Task 8), hiện bằng `buildSay` với khoá `tr()` mới; nháp tự lưu gặp 429 thì thử
  lại sau `retryAfter`, không báo lỗi cho người dùng: 401 → "phiên đã hết, đăng nhập lại; nháp vẫn còn"; 429 →
  "lưu quá nhanh, thử lại sau N phút"; 503 → "hub đang bận, thử lại"; 422 với `text.banned` → "chữ trên biển không
  được phép".

- [ ] **Step 1: Test đỏ:** nút không hiện trên đảo người khác; `#build` mở editor đúng một lần; từng mã lỗi hiện đúng
  câu và **không** đóng editor, **không** bỏ nháp; Xong thành công thì `rev` của trang tăng và nháp bị xoá ở hub.
- [ ] **Step 2–4:** đỏ → viết → xanh.
- [ ] **Step 5: Thử tay trên trình duyệt** với hub dev, hai tài khoản: A vào `/build`, đặt vài món, đóng tab, mở lại
  thấy được hỏi tiếp tục nháp; mở tab thứ hai thấy được hỏi tiếp quản; Xong; B đang xem đảo A thấy đổi trong 5 giây;
  A đặt món chắn lối tới bàn thì không Xong được và có lý do; A bấm "Về mặc định" rồi Xong, B thấy đảo mặc định.
- [ ] **Step 6: Commit** `feat: build your island on the hub: Build, Done, Cancel and their errors`

### Task 11: Nhập layout từ máy

**Files:**
- Modify: `web/own-boot.js`, `web/office-build.js`, `web/i18n/*.js`
- Test: `tests/own-import.test.mjs`

**Interfaces:**
- Ở chế độ `own`, menu của editor có "Nhập layout từ file": `<input type="file" accept="application/json">`. File
  được đọc bằng `FileReader`, cỡ ≤ `MAX_BYTES`, `JSON.parse`, `SceneLayout.vet`, `LayoutSchema.strip(doc,
  {zoneProjects: false})`, rồi nạp vào editor như một nháp (chưa lưu). Người dùng xem và bấm Xong như thường.
- File nhận hai dạng: tài liệu layout trần, hoặc dạng file của server local `{rev, savedAt, layout}`.

- [ ] **Step 1: Test đỏ:** file layout local có `zones[].project` → nháp không còn `project`; file quá cỡ, không
  phải JSON, bị `vet` từ chối → một dòng lỗi, editor không đổi; file dạng `{rev, savedAt, layout}` được nhận; file
  có `layout: null` → báo "file này là layout mặc định".
- [ ] **Step 2–4:** đỏ → viết → xanh. **Step 5: Commit** `feat: import a layout file into the hub editor`

### Cổng đợt 3 (cổng của cả bước 6b)

- [ ] `tools/test.sh all`, `tools/test.sh perf`, golden 6 đảo gốc + 3 ảnh hub, đo hiệu năng trang local (p50 trong
  +10%) và trang hub (`hub-heavy`: p50 ≤ 9 ms, p95 ≤ 12 ms).
- [ ] Đối chiếu: US-06 AC1 (đúng layout chủ đảo), US-08 mọi AC, FR-E1–E8, FR-M7, SEC-7 (không ai sửa được đảo người
  khác kể cả gọi thẳng API: có test ở Task 4), SEC-8 (Task 1, 3).
- [ ] Chạy lại `tools/hub-load.mjs` với 200 đảo có layout cỡ thật và 20 lần lưu mỗi phút: p99 vòng sự kiện < 100 ms
  trong lúc lưu (worker không chặn hub).
- [ ] Một review toàn bộ nhánh; một task dọn; báo anh PO và hỏi có push không.

## Ngoài phạm vi của plan này

Gán khu cho project trên hub (C2: không làm). Ảnh thu nhỏ. Editor trên điện thoại. Connector tự đưa layout lên (token
máy không có quyền ghi layout; người dùng nhập file qua trình duyệt, 6c chỉ xuất file).
