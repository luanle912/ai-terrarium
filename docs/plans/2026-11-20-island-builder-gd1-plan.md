# Xây Đảo GĐ1: layout là dữ liệu — kế hoạch triển khai

> **Cho agent thực hiện:** BẮT BUỘC dùng superpowers:subagent-driven-development (khuyến nghị) hoặc
> superpowers:executing-plans để làm theo từng task. Các bước dùng checkbox (`- [ ]`).

**Mục tiêu:** cảnh hôm nay được dựng từ một tài liệu layout qua `LayoutBuild.build`, thay được lúc đang chạy bằng
`adopt(built)`, lưu và đọc được từ server — trong khi trang vẫn giống hôm nay **từng bit**. Chưa có editor.

**Kiến trúc:** `office-scene.js` thành cửa ngõ mỏng: `export let` + `adopt(built)`. `LayoutDefault.make()` bọc các
hàm sinh cũ và phát ra tài liệu; `LayoutBuild.build(layout, { events })` dựng `Built` (kèm `legacy` mang đúng tên và
hình dạng export hôm nay). Thứ tự vẽ và `cheapestPath` giữ nguyên. Hai nửa: **1a** cửa ngõ (không dữ liệu nào đổi
nguồn), **1b** từng nhóm hằng số chuyển sang suy từ layout.

**Công nghệ:** ES module thuần, Canvas 2D, `node --test`, `tools/golden.mjs`, `tools/perf-frame.mjs`.

**Spec:** `docs/specs/2026-11-20-island-builder-design.md` mục 1, 2, 5, 8, 9.

## Ràng buộc chung

- Mọi ràng buộc ở `docs/plans/2026-11-20-island-builder-roadmap.md`, mục "Ràng buộc chung".
- **Sau mỗi task:** `tests/scene-default.test.mjs` (fixture GĐ0) PASS không sửa fixture; `tests/scene-oplog.test.mjs`
  PASS không cập nhật băm; `tools/golden.mjs --check` 12/12 bằng nhau từng bit. Task nào làm một trong ba cái này đỏ
  thì task đó chưa xong; không được "cập nhật fixture cho khớp".
- Không đổi thứ tự vẽ, không đổi `SkyLogic.cheapestPath`, không đưa sàn vào ảnh nền (đó là GĐ2 và GĐ3).
- Không test hiện có nào được sửa, trừ test import một bảng đã dời chỗ (đổi dòng import, không đổi khẳng định).
- `office-scene.js` sau GĐ1 dưới 300 dòng (hôm nay 577).
- Khung cảnh cỡ vừa ghim: `LW 1104, LH 931, OX 368, OY 202` (và `FH` lấy từ fixture).

## Bàn giao từ GĐ0

Đồ GĐ0 để lại cho GĐ1 (làm trước khi task liên quan bắt đầu):

- **Quy tắc neo + nudge có dấu** của các vị trí hôm nay nằm trong `tests/catalog-placements.mjs`: ô gần nhất; `sofa` lấy
  `floor` theo y; ghế đẩu (`stool`) lấy `floor`; nudge = vị trí hôm nay − neo, editor xoá nudge ở lần di chuyển đầu.
  `LayoutDefault` phải **dời** đoạn code đó sang `web/` rồi dùng lại, không tự suy lại. Trường `cell` của placements là ô
  neo (`at` chỉ là khoá cạnh).
- **`fishing-chair`** là vị trí mặc định nhưng đảo hôm nay không vẽ ghế: layout mặc định phải để nó không được vẽ thì mới
  giữ đúng từng bit (`NOT_DRAWN_TODAY` trong `tests/catalog-placements.mjs`). Hình ghế tự vẽ cần câu, còn người câu cá
  đã vẽ một cần: quyết ở GĐ2/4b.
- **`web/item-paint-scene.js`** mới chỉ nằm trong đồ thị import của `/assets`: phải import từ `web/main.js` trước khi trang
  thật vẽ bất cứ thứ gì qua `ItemPaint`.
- **Ánh xạ** giữa `inst` của painter / placements và món layout của spec §2 (`d`→`id`, `f`→`flip`, cạnh `at`/`u`→ô + flip,
  `c` bỏ qua, `s` đi thẳng): ghi ở đầu `web/item-paint.js`; `LayoutBuild` cài đặt nó.
- **Công cụ golden** trước lần `--check` đầu của GĐ1: khoá ảnh prop theo vị trí (x,y) chứ không theo chỉ số; ghi bản
  Chrome vào `hashes.json` và cảnh báo khi lệch; `--check` phải đỏ khi một cảnh đã ghi vắng trong lần chạy; thêm một phép
  kiểm đi qua đường khởi động của trang (golden vẽ một `ClaudeOffice` mới ở k=2, bỏ qua boot/React, mà GĐ1a đổi boot qua
  `adopt`).
- **`Catalog.reset()`** chỉ dành cho test nhưng nằm trên export thật: dời ra sau một móc test khi server lần đầu import
  danh mục.

## Review Focus

1. **Chỗ chụp theo giá trị** (không giữ tham chiếu) lọt qua test đầu độc: chỉ test vi sai với layout đã xáo mới bắt
   được. Task 3 phải chạy vi sai trên layout có 32 bàn, cửa dời, bàn dời và một món sát mép khung.
2. **Thứ tự chèn của Set/Array đổi** (ví dụ `roamList`, `IDLE_SPOTS`, `SEGS`): lộ trình và chỉ số chỗ chơi đổi theo
   mà hình vẫn giống. Fixture so cả thứ tự; không được sắp xếp trước khi so.
3. **Event bật lúc `adopt`:** sau khi thay `Built` giữa tháng 12, ô của cây thông và nhà thờ phải vẫn bị chặn. Test ở
   Task 6 thay layout lúc event đang bật rồi kiểm `BLOCK` và vùng chó.
4. **Chế độ hub:** các `IslandScene` dùng chung binding. GĐ1 chưa có layout nào khác mặc định, nhưng `adopt` chạy lại
   (cùng layout) không được làm đảo trong hub nháy hay mất ảnh. Test ở Task 2.
5. **Server với file layout hỏng:** JSON cụt, `v` lớn hơn code, `def` lạ, body 300 KB. Test ở Task 9.

---

## Nửa 1a — cửa ngõ

### Task 1: `buildLegacy()` và `adopt()`

**Files:**
- Modify: `web/office-scene.js`
- Create: `web/scene-legacy.js` (thân `buildLegacy`, dời nguyên văn), `tests/adopt.test.mjs`

**Interfaces:**
- Produces: `buildLegacy() → LegacyScene` (một đối tượng có đúng các khoá là tên export dữ liệu hôm nay);
  `adopt(scene: LegacyScene | Built)`; `currentScene()`; mọi export dữ liệu thành `export let`. Các hàm `PG`, `P`,
  `PA`, `zoneAt`, `behindWalls`, `outdoors`, `colOf`, `addV`, `addH` giữ là hàm nhưng đọc binding hiện hành.

- [ ] **Bước 1:** test hỏng trước: sau `adopt(buildLegacy())` lần hai, `snapshotScene()` vẫn bằng fixture; và
  `adopt` một bản có `DESKS` đã sửa thì `import { DESKS }` ở module khác thấy bản mới (binding sống).
- [ ] **Bước 2:** dời các câu lệnh cấp cao nhất (dòng 47–244, 262–340, 415–443) nguyên văn vào `buildLegacy()` trong
  `web/scene-legacy.js`; `office-scene.js` gọi `adopt(buildLegacy())` lúc tải. Không sửa biểu thức nào.
- [ ] **Bước 3:** fixture, op-log, toàn bộ test hiện có: PASS. Golden: bằng nhau từng bit.
- [ ] **Bước 4:** commit `refactor: the scene's layout is built by one function and adopted through live bindings`.

### Task 2: Danh mục chỗ chụp, móc `onBuilt`

**Files:**
- Create: `tests/scene-captures.test.mjs`, `web/scene-hooks.js`
- Modify: mọi module trong bảng 5.3 của spec

**Interfaces:**
- Produces: `SceneHooks.onBuilt(fn(prev, next))`, `SceneHooks.fire(prev, next)` (gọi bởi `adopt`);
  `memoScene(fn)` → getter tính lại khi `currentScene()` đổi danh tính.

- [ ] **Bước 1:** rà lại cho đủ danh mục: `grep` mọi `const`/`let` cấp module trong `web/` có vế phải nhắc tới một
  export dữ liệu của `office-scene.js` (trực tiếp hoặc qua `PG`/`P`/`PA`/`OX`/`OY`). Ghi kết quả thành bảng trong
  `tests/scene-captures.test.mjs` (`KNOWN = { file: [tên…] }`).
- [ ] **Bước 2:** test bánh cóc hỏng trước: quét nguồn bằng biểu thức chính quy trên định danh, đếm theo file, so với
  `KNOWN`; file có nhiều hơn `KNOWN` → FAIL. Trần của mỗi file chỉ được hạ.
- [ ] **Bước 3:** chuyển từng chỗ chụp sang `memoScene` hoặc `SceneHooks.onBuilt`: `PROP_OF`; các danh sách của
  `office-instances.js` và `ISLAND_TREES`; `DOOR_KIT`, `HOLIDAY_TREES`; `DESK_AT` (cấp phát theo `DESKS.length` hiện
  hành), `WREATHS`; `WIN_AT`, `CLOCK_AT`, `TREE`; `DOOR_SX/SY`; `DROP_X/Y`; `HERE`; `EVENT_CELLS`; `dogWorld` của
  `IslandScene`; `GEO` và `DATA` (khoá thêm danh tính cảnh). Sau mỗi file: fixture + op-log.
- [ ] **Bước 4:** `KNOWN` về rỗng cho các file đã chuyển; test PASS.
- [ ] **Bước 5:** test hub: tạo hai `IslandScene`, vẽ một khung, `adopt(buildLegacy())`, vẽ lại: op-log của khung
  sau bằng khung trước; không có lần vẽ sẵn nào chạy lại ngoài những lần khoá theo danh tính cảnh.
- [ ] **Bước 6:** commit `refactor: nothing keeps a copy of the scene taken at module load`.

### Task 3: Test vi sai và đầu độc

**Files:**
- Create: `tests/adopt-diff.test.mjs`, `tests/adopt-poison.test.mjs`, `tests/fixtures/perturb.mjs`

**Interfaces:**
- Produces: `perturb(scene) → LegacyScene` (xáo trên đối tượng legacy: dời 4 bàn `(+1, 0)`, thêm bàn tới 32, dời
  `DOOR` xuống 1 ô, thêm một `decor` cây sát mép sau của đảo); biến môi trường `TERRARIUM_SCENE_INJECT=<file>` mà
  `office-scene.js` đọc **chỉ trong node test** để `adopt` một cảnh trước khi module khác tải.

- [ ] **Bước 1:** vi sai, hỏng trước: tiến trình A nạp mọi module, `adopt(perturb(buildLegacy()))`, chạy
  `recordScene` → băm A. Tiến trình B (`child_process`) đặt `TERRARIUM_SCENE_INJECT` để cảnh xáo có mặt trước khi các
  module khác tải, chạy `recordScene` → băm B. Khẳng định A = B. Khi khác, in lệnh vẽ đầu tiên lệch và stack tên hàm.
- [ ] **Bước 2:** sửa từng chỗ lệch (mỗi chỗ là một chỗ chụp hoặc một chữ số cứng): `PropUse` (`DESKS = 16`,
  `NAMES`), `colOwners` với bàn ngoài 4 khu (không ném lỗi: trả khu −1), sleeper đọc `DESKS[a.desk]`.
- [ ] **Bước 3:** đầu độc: dựng hai lần, `adopt` bản hai, làm rỗng và `Object.freeze` mọi Set/Array/Map của bản một
  (đệ quy), chạy 600 bước + một lượt vẽ; không ném lỗi và băm bằng lượt không tráo.
- [ ] **Bước 4:** cả hai PASS; commit `test: adopting a scene at runtime equals loading it cold`.

### Task 4: Khung cảnh theo cỡ đảo

**Files:**
- Modify: `web/scene-legacy.js`, `web/sky-logic.js` (chỉ thêm export)
- Create: `web/layout-frame.js`, `tests/layout-frame.test.mjs`

**Interfaces:**
- Produces: `LayoutFrame.of(size) → { LW, LH, OX, OY, FH }`; `LayoutFrame.M` là hằng số; `LayoutFrame.fits(frame,
  box) → boolean`.

- [ ] **Bước 1:** test hỏng trước: `LayoutFrame.of('m')` bằng `SkyLogic.sceneFrame(ISLAND mặc định, …)` và bằng
  fixture.
- [ ] **Bước 2:** `buildLegacy` lấy khung từ `LayoutFrame.of('m')` thay cho gọi `sceneFrame`. Test `sky-logic` hiện
  có ("frame takes in the peaks") giữ nguyên, vẫn gọi `sceneFrame` trực tiếp.
- [ ] **Bước 3:** fixture, op-log, golden PASS; commit `refactor: the scene frame depends on the island size only`.

**Điều kiện xong 1a:** fixture, op-log, golden không đổi; vi sai và đầu độc PASS; bánh cóc về 0 cho các file trong
bảng; `tools/perf-frame.mjs` ba lượt xen kẽ trong +3%.

---

## Nửa 1b — từng nhóm hằng số suy từ layout

### Task 5: Sơ đồ tài liệu, mặc định, nâng cấp

**Files:**
- Create: `web/layout-schema.js`, `web/layout-migrate.js`, `web/layout-default.js`, `tests/layout-schema.test.mjs`,
  `tests/layout-default.test.mjs`, `tests/fixtures/layout-default.json`

**Interfaces:**
- Produces:
  - `LayoutSchema.clean(doc) → { ok: true, doc } | { ok: false, errors: string[] }` (kiểu, khoảng giá trị, id duy
    nhất, `def` là chuỗi; **không** hình học, **không** tra kho)
  - `LayoutSchema.VERSION = 1`, `LayoutSchema.MAX_BYTES = 262144`
  - `LayoutMigrate.up(doc) → { doc, from } | { error }`
  - `LayoutDefault.make({ events }) → Layout`, `LayoutDefault.blank(size) → Layout`
- Consumes: `Catalog` (GĐ0), `buildLegacy` (để rút dữ liệu).

- [ ] **Bước 1:** test sơ đồ hỏng trước: tài liệu hợp lệ tối thiểu qua; từng trường sai kiểu bị bắt với đường dẫn
  (`items[3].x`); số không nguyên ở `x`/`y`; `nudge` có |f| ≥ 1; id trùng; quá `MAX_BYTES`; khoá lạ ở cấp cao nhất
  được **giữ** (tương thích tiến), khoá lạ trong món được giữ.
- [ ] **Bước 2:** `LayoutDefault.make()` rút từ `buildLegacy()`: 16 `desk` (id `desk.0`…); `PantryItems.LAYOUT` →
  món có `nudge` và `on`; chậu, kệ, đồng hồ, bảng usage, cửa sổ (`at`, `u`), cửa ra (`open: 'door'`); `ISLAND.decor`
  → cây/bụi/đá/nấm là món (id `tree.<x>.<y>`…), hoa → `cover`; đèn, ghế đá, ghế câu, đình; `SEGS` + bồn cây + hai
  tường ngoài → `walls`; `W×H` → 14 dải sàn `lv: 1`; hai bậc thang; lối vườn → `paths` kiểu `trail`; toilet, góc hút
  thuốc, 3 chuồng, lều gấu → khối tại ô neo; hồ, núi, thác → `scenery.*`; các ô chặn không có món phủ → `blocker`;
  `critters` = số hôm nay. Với `events`: thêm các món event mà game hôm nay tự đặt.
- [ ] **Bước 3:** test mặc định: `clean(make())` hợp lệ; băm của `make()` bằng `tests/fixtures/layout-default.json`
  (ghim, để mặc định không trôi âm thầm); số món trong mỗi nhóm giới hạn không vượt `Catalog.LIMITS`; mọi `d` tồn
  tại trong kho; dưới 12 KB.
- [ ] **Bước 4:** commit `feat: the layout document, its default written by today's generators`.

### Task 6: `LayoutBuild.build` — đất, lưới, vỏ

**Files:**
- Create: `web/layout-build.js`, `web/build-land.js`, `web/build-grid.js`, `tests/layout-build.test.mjs`
- Modify: `web/scene-legacy.js` (rút dần), `web/office.js` (`eventNow`)

**Interfaces:**
- Produces: `LayoutBuild.build(layout, { events }) → Built` (hình dạng: spec 5.2);
  `BuildGrid.make(bounds) → Grid`, `Grid.idx(x, y)`, cờ `PERSON|DOG|BEAR|CRITTER|FLOOR|PAVED|WATER`;
  `built.legacy` chứa đủ khoá của `LegacyScene`; `built.rev`.
- Thứ tự chuyển (spec 3.6 của bản đề xuất, giữ nguyên): sau mỗi nhóm, `built.legacy.<tên>` của nhóm đó suy từ layout,
  phần còn lại vẫn lấy từ `buildLegacy()`.

- [ ] **Bước 1:** test hỏng trước: `snapshot(build(make()).legacy)` bằng fixture **cho các khoá của nhóm đang
  chuyển**; danh sách khoá đã chuyển tăng dần trong test (`DERIVED = [...]`), khoá chưa chuyển so qua `buildLegacy`.
- [ ] **Bước 2 (nhóm 1):** `W`, `H`, `FLOOR_Z`, `STAIRS` từ `floors` và món bậc thang; `ISLAND` từ `build-land.js`
  (`size 'm'` gọi đúng `IslandLand.buildIsland({ W: 27, H: 14 })`, cảnh lớn gọi `lakeOf`/`mountainOf` nguyên trạng tại
  ô neo hôm nay); `ISLAND.decor/lamps/rest/pavilion/paths` từ món và `paths`.
- [ ] **Bước 3 (nhóm 2):** `SEGS`, `EDGE`, `ZONES`, `zoneAt` từ `walls` (ở GĐ1 `ZONES` vẫn là 4 hình chữ nhật, rút
  từ các dải vách của mặc định; khu tổng quát là việc của GĐ3).
- [ ] **Bước 4 (nhóm 3):** `DESKS`, `BLOCK` từ món + mặt nạ của kho + `blocker`; `LAWN_WALK` và các lệnh trừ (góc
  hút thuốc, sàn toilet, chuồng, vành đai gấu) từ lưới. **Giữ thứ tự chèn** của từng Set như hôm nay: test so thứ
  tự.
- [ ] **Bước 5 (event):** `build(layout, { events })` làm việc giữ chỗ mà `EventLogic.block` và
  `EventLandmark.reserve` làm hôm nay; `eventNow()` gọi `adopt(build(layout, { events }))` khi `evK` đổi thay vì sửa
  tại chỗ. Test: bật event → `adopt` layout khác (bản xáo) → ô cây thông và nhà thờ vẫn bị chặn; tắt event → được
  trả lại.
- [ ] **Bước 6:** fixture, op-log, golden PASS sau từng nhóm; commit theo nhóm
  (`refactor: desks and blocked cells come from the layout`, …).

### Task 7: `build-spots.js` — chỗ ngồi, chỗ chơi, đèn thiết bị, các khối

**Files:**
- Create: `web/build-spots.js`, `tests/build-spots.test.mjs`
- Modify: `web/prop-use.js`, `web/office-draw-furniture.js` (vòng pantry đọc món), `web/office-draw.js` (vòng bàn,
  chậu, kệ đọc món — tách ra `web/office-draw-items.js` vì file đã 679 dòng), `web/sky-island.js` (`renderProps` và
  vòng decor thấp đọc món)

**Interfaces:**
- Produces: `built.seats`, `built.spots` (hình dạng `IDLE_SPOTS` hôm nay + `key = itemId + '#' + n`), `built.props =
  { names, index(itemId, prop), n }`; `built.legacy.IDLE_SPOTS`, `SMOKE`, `WC`, `DOG_HOUSES`, `BEARS`, `DOG_ROAM*`,
  `DOG_PLACES*`, `CRITTER_PLACES`, `EVENT_IDLE`, `FATE_PLACES`, `EVENT_LAND`.

- [ ] **Bước 1:** test hỏng trước: `built.legacy.IDLE_SPOTS` bằng fixture **cùng thứ tự** (chỗ của event xếp cuối);
  `PropUse` dựng từ `built.props` cho đúng 16 bàn + các thiết bị có tên hôm nay, cùng chỉ số.
- [ ] **Bước 2:** `spots` sinh từ `spots` của định nghĩa theo thứ tự tài liệu; các chỗ trong `FREE_SPOTS` (GĐ0) giữ
  nguyên dạng chữ số cứng trong `layout-default` cho tới GĐ5.
- [ ] **Bước 3:** khối: `SMOKE`, `WC`, `DOG_HOUSES`, `BEARS` gọi logic sẵn có với hình chữ nhật lấy từ ô neo của
  món khối. Vùng chó, thú, điểm rời đảo dựng sau cùng từ lưới.
- [ ] **Bước 4:** các vòng vẽ đọc `built.items` theo định nghĩa thay cho bảng riêng; `z` mỗi món bằng đúng con số
  code cũ đẩy vào. Op-log không đổi sau từng vòng.
- [ ] **Bước 5:** test dời-thử cho từng loại (bàn, đồ pantry, chậu, cây, bụi, đá, đèn, ghế đá, chuồng): dựng mặc
  định với mọi món loại đó dời `(+2, +1)`; lệnh vẽ của chúng bằng bản gốc dịch `(+16, +24)` px. Loại nào PASS thì
  định nghĩa của nó được `movable: true`; loại chưa PASS ghi lý do (thường là hàm vẽ đọc ngữ cảnh, theo bảng soát
  GĐ0) và để lại cho GĐ2.
- [ ] **Bước 6:** `buildLegacy()` giờ chỉ còn là `build(LayoutDefault.make()).legacy`; xoá `web/scene-legacy.js` nếu
  rỗng; `office-scene.js` dưới 300 dòng. Commit `refactor: seats, idle spots and device lights come from the items`.

### Task 8: Đi lại trên lưới

**Files:**
- Modify: `web/office-util.js` (`bfs`, `startCell`), `web/build-grid.js`
- Create: `tests/nav-parity.test.mjs`

**Interfaces:**
- Produces: `built.grid.canStep(a, b) → boolean`, `built.grid.cost(cell) → number`; `bfs` vẫn gọi
  `SkyLogic.cheapestPath(from, to, canStep, cost)`.

- [ ] **Bước 1:** test hỏng trước: với mọi cặp ô kề trong hộp bao đảo (~8.000 cặp), `canStep` mới bằng closure cũ;
  với mọi ô, `cost` mới bằng cũ. Closure cũ được giữ trong test (chép từ `office-util.js:234-256` tại commit gốc).
- [ ] **Bước 2:** 500 lộ trình có hạt giống (điểm đầu, điểm cuối trong tập đi được): mảng ô của đường mới bằng cũ.
- [ ] **Bước 3:** đổi closure sang tra lưới; test PASS; op-log 16 agent không đổi.
- [ ] **Bước 4:** đo `bfs` dài nhất: không chậm hơn 0,78 ms quá 20%. Commit
  `refactor: paths read one grid; the planner is unchanged`.

### Task 9: Server lưu và phát layout (chỉ đọc)

**Files:**
- Create: `lib/layout-store.js`, `tests/layout-store.test.mjs`
- Modify: `server.js` (route, `layoutRev` trong snapshot), `web/office.js` hoặc file mới `web/layout-sync.js` (tải
  về, `adopt`), `web/office-render.js` (móc `__office.useLayout`)

**Interfaces:**
- Produces: `createLayoutStore(dir) → { get(), rev(), notice(), put(doc, baseRev) }` (`put` có mặt nhưng route `PUT`
  chưa mở ở GĐ1); `GET /api/layout → { rev, layout | null, notice? }`; snapshot thêm `layoutRev: number`;
  `LayoutSync.start(office)`; `__office.useLayout(doc)` (chỉ khi `?debug`).

- [ ] **Bước 1:** test kho hỏng trước, thư mục tạm: không có file → `{ rev: 0, layout: null }`; file hợp lệ → trả
  lại; JSON cụt → chép sang `island-layout.bad-<ts>.json`, trả `null` + `notice: 'reset-bad'`; `v` lớn hơn code →
  sao lưu, `null`, `notice: 'reset-newer'`; `def` lạ được giữ nguyên trong tài liệu; chỉ giữ 3 file `bad-*`.
- [ ] **Bước 2:** `lib/layout-store.js` nạp `web/layout-schema.js` và `layout-migrate.js` bằng `await import()`
  (Node 18); ghi vào file tạm rồi đổi tên; quyền file 0600.
- [ ] **Bước 3:** route `GET /api/layout` với cùng lớp gác như `/api/settings`; snapshot có `layoutRev`. Test trong
  `tests/server-local.test.mjs` (hoặc file mới): header thiếu → 403; có → 200.
- [ ] **Bước 4:** trang: thấy `layoutRev` khác thì `GET`, `LayoutMigrate.up`, `LayoutBuild.build`, `adopt`.
  `layout: null` → `LayoutDefault.make({ events })`. Ở chế độ hình nền cũng chạy.
- [ ] **Bước 5:** thử tay với server cổng riêng và `HOME` tạm: đặt một file layout là bản mặc định có một bàn dời
  (loại đã `movable`), tải trang → bàn ở chỗ mới, agent ngồi đúng; sửa file + đổi `rev` → trang cập nhật không tải
  lại; console sạch.
- [ ] **Bước 6:** commit `feat: the page reads its layout from the server and follows new revisions`.

### Task 10: Danh sách tĩnh, đo, tổng hợp

- [ ] **Bước 1 (đòn bẩy 1):** phần tĩnh của `items[]` xếp một lần cho mỗi `Built`; mỗi khung hình trộn nhân vật vào.
  Điều kiện: op-log 12 cảnh không đổi. Nếu có một cảnh lệch: bỏ bước này, ghi lý do.
- [ ] **Bước 2:** `node --test tests/*.test.mjs` hai lần; golden 12/12 từng bit; vi sai và đầu độc PASS.
- [ ] **Bước 3:** `tools/perf-frame.mjs` ba lượt xen kẽ, ba cảnh của README: p50 ≤ +10%, số lệnh ≤ +1%; thời gian
  `build(make())` trong node < 120 ms (test).
- [ ] **Bước 4:** `tools/README.md` (số đo), `CHANGELOG.md`, một đoạn kiến trúc trong `README.md`.
- [ ] **Bước 5:** review toàn nhánh (superpowers:requesting-code-review), một vòng sửa.

**Điều kiện xong GĐ1:** trang, hình nền và chế độ hub giống hôm nay từng bit trên 12 cảnh; mọi export cũ suy từ
`build(LayoutDefault.make())`; `adopt` lúc chạy tương đương tải nguội (vi sai, đầu độc); danh sách loại món đã
`movable` và loại chưa (kèm lý do) được ghi lại cho GĐ2; server phục vụ layout và trang theo `layoutRev`; hiệu năng
trong cổng.
