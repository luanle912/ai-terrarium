# Xây Đảo GĐ2: bày đồ — kế hoạch triển khai

> **Cho agent thực hiện:** BẮT BUỘC dùng superpowers:subagent-driven-development (khuyến nghị) hoặc
> superpowers:executing-plans để làm theo từng task. Các bước dùng checkbox (`- [ ]`).

**Mục tiêu:** nút **Xây dựng** mở chế độ bày đồ: thêm, xoá, dời, lật, nhân bản, chọn nhiều, undo/redo các món đã qua
dời-thử (nội thất, pantry, cây, bụi, đá, nấm, đèn, ghế đá, chuồng chó, góc hút thuốc, lều gấu); bật tắt con vật. Đảo
tạm dừng khi bày; nháp tự lưu; **Xong** ghi lên server, trang và hình nền theo; **Huỷ** bỏ lượt đó. Hết bàn thì agent
đứng làm việc. Chưa có: sàn, tường, cửa, toilet, cảnh lớn, cỡ đảo.

**Kiến trúc:** **2a** (không UI): thứ tự vẽ bằng đồ thị (`web/build-order.js` → `built.draw`), bàn/khu/đèn đọc từ
`Built`, agent giữ chỗ theo id, mở khoá các loại còn lại, event trong layout người dùng, hub ghim mặc định. **2b**: sửa
thuần (`web/layout-ops.js`), kiểm tra dùng chung trang/server (`web/layout-rules.js`), server ghi (PUT, nháp, khoá
tab). **2c**: editor — `web/edit-state.js` (reducer), `web/edit-pick.js`, `web/edit-overlay.js`, `web/edit-ui.js`,
`web/edit-inventory.js`, `web/edit-props.js`. Cảnh vẫn chỉ đổi qua `adopt(built)`.

**Công nghệ:** ES module thuần, Canvas 2D, React UMD sẵn có (`h()`, `tr()`), `node --test`, `tools/golden.mjs
--tolerance`, `tools/perf-frame.mjs`.

**Spec:** `docs/specs/2026-11-20-island-builder-design.md` mục 3.3, 4.2, 4.4, 4.5, 5.3, 6, 7, 8, 9, 12, 13;
`…-requirements.md` R§4–R§7; `…-painters.md` (bảng soát, kết quả dời-thử).

## Ràng buộc chung

- Mọi ràng buộc ở mục "Ràng buộc chung" của `docs/plans/2026-11-20-island-builder-roadmap.md` (700 dòng, 120 ký tự,
  prettier, đồ thị import, `tr()` 7 ngôn ngữ, module thuần không import `office-scene.js`/React/DOM, không cấp phát
  theo món mỗi khung, không `shadowBlur`/filter/`getImageData`/gradient/canvas mới mỗi khung, không push, không đụng
  cổng 4317 và `~/.claude-terrarium`, công cụ dùng `__office.useLayout(doc)`).
- **Hình ảnh:** từ GĐ2 là dung sai (spec 4.5): `node tools/golden.mjs --check <dir> --tolerance 2/255,0.1`, 12 cảnh,
  mặc định. Thứ tự chen của nhân vật giữa các món không ràng buộc được khác, chỉ ở những chỗ trong bảng đã duyệt
  (Task 3).
- **Hiệu năng** (cuối GĐ2, ba lượt xen kẽ gốc GĐ1 / mới, `tools/perf-frame.mjs`): mặc định p50 ≤ +10%, lệnh canvas
  không tăng; fixture nặng p50 ≤ 9 ms, p95 ≤ 12 ms, ≤ 45.000 lệnh; dựng `Built` nặng ≤ 70 ms; `bfs` ≤ 1,5 ms; kiểm
  tra ≤ 2 ms mỗi lệnh; lớp phủ 0 lệnh ngoài chế độ xây. Không bao giờ dựng `Built` theo khung hình hay theo chuột
  nhúc nhích (R§1: hiệu năng là ưu tiên số một).
- **Sau mỗi task:** `node --test tests/*.test.mjs` PASS; golden trong dung sai; `tests/scene-default.test.mjs` không
  sửa fixture, trừ khoá `IDLE_SPOTS` một lần ở Task 5.
- File sát trần: `dog-logic.js` 699, `island-life.js` 695, `office-draw-people.js` 684, `office.js` 617,
  `office-draw.js` 606, `office-agents.js` 582 → code mới vào file mới; tại chỗ chỉ sửa dòng đọc chữ số cứng.
- Chỉ web máy tính, không cảm ứng. Hình nền (`?wallpaper=1`) không vào chế độ xây. Không copy vùng, không quét đặt
  hàng loạt (R§4; sàn kéo thả là GĐ3).
- Tên thật của GĐ1: `Built = { rev, frame, island, zones, grid, items: [{ it, def, light }], byId, seats, spots, props,
  issues, legacy }`; `SceneLayout.doc/build/built/use/take/events/sceneFor/gridOf`; `LayoutSync.start/receive/use`;
  `createLayoutStore(dir) → { get, rev, notice, put }`; `GET /api/layout` gác bằng `joinRequestAllowed(…, 'layout')` +
  header `X-Terrarium: layout`; gán project trong tài liệu là `zones: [{ cell: [x, y], project }]`.

## Bàn giao từ GĐ1

| # | Việc | Ở đâu | Task |
|---|---|---|---|
| B1 | `memoScene` một ô nhớ; hub cần bộ nhớ theo `Built` (`withBuilt`); đảo hub ghim mặc định | `scene-hooks.js`, `island-scene.js` | 8 |
| B2 | `a.desk`, `a.idleSpot`, nhà chó qua layout dời/xoá; đứng làm việc thay `leave('no-desk')` | `office-goals.js`, `office-agents.js:163` | 5, 17 |
| B3 | `RANK` (thứ tự bit-exact GĐ1) → thứ tự tài liệu, ghi chú đổi thứ tự một lần | `build-spots.js` | 5 |
| B4 | `PropUse.DARK` theo `NAMES` hôm nay; `layoutProps` đọc `TODAY` (chỉ pantry); `DESKS = 16` | `prop-use.js` | 4 |
| B5 | Chữ số cứng: hạt ổ chó `[33, 8]`, lều gấu dự phòng `[7, -10]` | `build-places.js:68`, `build-spots.js:89` | 6, 17 |
| B6 | `Catalog.reset()` trên export thật → móc test khi server import kho | `catalog.js:67` | 11 |
| B7 | Đặt cửa phải tạo cạnh `open: 'door'` cùng lệnh | `LayoutSchema.clean` | GĐ3; Task 9 chặn |
| B8 | `COLOR_TODO`: `desk`, `pot`, `pantry.sofa` bỏ qua `inst.c` | `tests/item-paint.test.mjs:42` | 6 |
| B9 | `fishing-chair` `hide: true`; ghế tự vẽ cần câu trùng cần người câu | `LayoutDefault.HIDDEN` | GĐ4b; Task 6 ghi |
| B10 | Dời-thử FAIL: `shelf`, `pantry` (khoá sâu), `tree/bush/rock/mushroom` (`hash`) | `tests/move-kinds.mjs` | 3, 6 |
| B11 | PUT, nháp, `prev`, khoá tab (trang đã theo `layoutRev`, có `useLayout` khi `?debug`) | `layout-store.js`, `server.js:192` | 11 |
| B12 | Golden `--tolerance` (đã có trong `tools/golden.mjs`) dùng từ GĐ2 | `tools/golden.mjs:49` | 3, 18 |
| B13 | `event-landmark.test.mjs`: khẳng định `bfs` rỗng nghĩa so với `reserve` | test đó | 7 |
| B14 | Nhánh thức dậy của `updateAgent` đọc `DESKS[a.desk]` không gác | `office-agents.js:455` | 5 |
| B15 | PO: cửa sổ 1 cạnh | – | GĐ3 |
| B16 | Công cụ golden, việc nhỏ: khoá prop (`propKeys`) thiếu `dx`/`dy`; `__step` không chặn hẹn giờ 0 ms tự đặt lại mãi; nạp sẵn của `drawn()` không gỡ khi ném lỗi | `tools/golden-keys.mjs:7`, `tools/golden.mjs:208` | 3 |
| B17 | Đo lại hiệu năng GĐ1 so với `dea7634` trên máy rảnh (người điều phối làm trước khi bắt đầu GĐ2); ghi kết quả vào dòng này | `tools/perf-frame.mjs` | trước Task 1 |
| B18 | Test thời gian `bfs` ("longest walks", `< 3 ms`) chập chờn khi chạy song song: thay bằng cổng hiệu năng GĐ2 (`bfs` ≤ 1,5 ms, đo riêng) | `tests/sky-logic.test.mjs:502` | 18 (cổng hiệu năng) |

---

## Nửa 2a — nền móng (không UI)

### Task 1: Fixture nặng

**Files:** Create `tools/fixtures/heavy-layout.js`, `tools/fixtures/heavy-eval.js`, `tests/heavy-layout.test.mjs`

**Interfaces:** Produces `heavy() → Layout` (thuần, hạt giống cố định): cỡ `'m'` (sang `'l'` ở GĐ4a) = mặc định + món
thêm tới đúng giới hạn: 400 món đếm; `desk` 32 (16 thêm thành văn phòng ngoài trời trên cỏ); `plant` 120 (cây, bụi,
chậu, `pantry.potplant`); `lamp` 20; `kennel` 3; đủ đồ pantry mặc định; `critters: { dogs: 3, bears: 2, birds: true }`.
`heavy-eval.js` (`--eval` của `perf-frame.mjs`): `__office.useLayout(heavy())` rồi `__office.setState({ agentCount: 32
})` ở chế độ mô phỏng.

- [ ] **Bước 1:** test hỏng trước: `LayoutSchema.clean(heavy()).ok`; đếm theo `Catalog.LIMITS` đúng các số trên;
  < 40 KB; hai lần gọi cùng chuỗi JSON; `LayoutBuild.build(heavy()).issues` rỗng (Task 10 thêm: 0 issue `reject`).
- [ ] **Bước 2:** viết fixture (món mới trên ô cỏ trống theo lưới đều, kiểm bằng `built.grid`).
- [ ] **Bước 3:** đo nền trên đầu nhánh GĐ1, ghi `tools/README.md`. Commit `test: a heavy layout at every limit`.

### Task 2: `build-order.js` — thứ tự vẽ bằng đồ thị

**Files:** Create `web/build-order.js`, `tests/build-order.test.mjs`; Modify `web/layout-build.js`,
`web/catalog-item.js` (`overhang: 0`), `web/catalog-outdoor.js` (`tree.overhang`)

**Interfaces:**
- Produces `BuildOrder.make({ items, walls, segs, floors, grid, legacyZ }) → Draw`, `built.draw = Draw`:
  `Draw = { nodes: Node[] /* thứ tự vẽ */, pos: Map<id, number>, slot: Int16Array /* theo grid.idx */, issues }`;
  `Node = { id, kind: 'item' | 'part' | 'wall' | 'door' | 'rim' | 'seg', x0, y0, x1, y1, z, tall, over, host, ref }`.
- `BuildOrder.behind(A, B) → boolean`; `BuildOrder.actorSlot(draw, grid, x, y) → number`;
  `BuildOrder.walk(draw, actors, n, drawNode, drawActor)` (actors: mảng dùng lại `{ slot, d, f }`).
- `legacyZ(item) → number`: đúng con số `z` vòng vẽ GĐ1 đẩy cho món đó (pantry: `PantryItems.depths`).

**Thuật toán (spec 4.2, chốt ở đây):**
1. **Nút.** Món `stand`/`block`/`ceiling`: vùng chiếm sau lật từ ô neo, `[x, x + w) × [y, y + h)` (bỏ `nudge`); khối có
   `def.parts` thì mỗi phần một nút `part`. `low` nằm trong ảnh nền, `flat` vẽ ở lượt phẳng: không là nút. `top` và
   `mount` là **con** (`host` = nút của `on[0]` / dải tường của `at`). Mỗi dải `layout.walls` là hình suy biến (`n`:
   `[x, x + n] × [y, y]`; `w`: `[x, x] × [y, y + n]`), cắt ở góc, chỗ đổi kiểu và mỗi cạnh `open: 'door'` (nút
   `door`); mỗi cạnh `SEGS` một nút `seg`. **Mép nền nâng:** mỗi cạnh `n`/`w` nơi ô `lv 1` giáp ô thấp hơn phía sau là
   nút `rim`; trùng cạnh một dải tường thì là con của dải đó; nó vẽ lại dải ô sàn ngay trước cạnh (hàm vẽ sàn hôm nay),
   giữ "sàn vẽ sau tường" ở đường nối. `tall` = `wall`/`door`/`part` hoặc `def.height ≥ 24`; `over` = `def.overhang`.
2. **Quan hệ.** `behind(A, B) ⇔ (A.x1 ≤ B.x0 || A.y1 ≤ B.y0) && !(B.x1 ≤ A.x0 || B.y1 ≤ A.y0)`. Hai vế cùng đúng hoặc
   cùng sai: không cạnh. Con thừa hưởng quan hệ của chủ, cộng cạnh chủ → con.
3. **Thứ tự tĩnh.** Mọi cặp (n², n ≤ ~600, chỉ lúc dựng); Kahn với hàng đợi ưu tiên `(z, thứ tự chèn)`: món `z =
   legacyZ`, `wall`/`door`/`rim` `z = −∞` (hôm nay tường vẽ ngay sau những gì nằm sau nó); con ra ngay sau chủ theo
   `slot` của mặt rồi thứ tự tài liệu. Còn nút kẹt = vòng: `issues.push({ code: 'order.cycle', ids })`, xếp theo
   `(z, chèn)`, trang không dừng (luật Task 10 bảo đảm layout hợp lệ không có vòng).
4. **Khe nhân vật.** Nhân vật là đoạn cột màn hình `[c − 0.375, c + 0.375]`, `c = x − y` (~12 px). Cột của nút:
   `[x0 − y1 − over, x1 − y0 + over]`, nới thêm 0,375 mỗi bên nếu `tall`. Với mỗi ô `(cx, cy)`: `slot = 1 + max pos`
   của các nút có cột chồng `[cx − cy − 1, cx − cy + 1]` và nằm hẳn sau ô (`N.x1 ≤ cx || N.y1 ≤ cy`, và không
   `cx + 1 ≤ N.x0 || cy + 1 ≤ N.y0`); không có thì 0. Nhân vật lấy `slot` của ô `(⌊x⌋, ⌊y⌋)`. **Con của nút chủ:**
   nhân vật ở chỗ ngồi/chỗ chơi `host: true` (bàn, sofa, ghế quầy, ghế đá) hoặc ngủ ở bàn có `slot = pos(chủ) + 1`.
5. **Mỗi khung.** Xếp ≤ 45 nhân vật theo `(slot, x + y)` bằng chèn trong mảng dùng lại; đi `nodes`, trước nút `i` vẽ
   mọi nhân vật `slot ≤ i`; cuối lượt vẽ phần còn lại. Không cấp phát.

- [ ] **Bước 1:** test tính chất hỏng trước, hạt giống cố định: 2.000 layout hợp lệ ngẫu nhiên (mặc định với 1–60 món
  dời tới ô trống) → `nodes` là hoán vị, mọi cặp `behind(A, B)` có `pos(A) < pos(B)` (vét cạn), 0 vòng; 5.000 điểm
  nhân vật trên ô đi được: không nút nào ở `pos < slot` nằm hẳn trước điểm mà cột chồng nhau, trừ cặp đầu mút tường
  liệt kê trong test.
- [ ] **Bước 2:** test cụ thể: `pantry.island` 4×2 ở `(22, 2)`, ghế đẩu ở `(25, 4)` → ghế sau quầy; chậu ở `(21, 1)` →
  trước quầy; `pantry.espresso` ngay sau `pantry.cabinet` chủ; mặc định: `nodes` bằng thứ tự `(legacyZ, chèn)` ở mọi
  nút không ràng buộc nhau.
- [ ] **Bước 3:** cài đặt (< 300 dòng), gắn vào `build`; `make` ≤ 2 ms cho mặc định, ≤ 10 ms cho `heavy()` (trung vị 5
  lần). Commit `feat: the draw order is a graph over the items' rectangles`.

### Task 3: Vòng vẽ đi theo `built.draw`; xoá `behind`

**Files:** Create `web/office-draw-walls.js` (`drawWallRun(G, node)`, `drawRim(G, node)`: tường hôm nay tách theo dải),
`tests/order-diff.test.mjs`, `tests/fixtures/oplog-gd1.json`, `tests/fixtures/order-diff.json`; Modify
`web/office-draw.js`, `web/office-draw-static.js`, `web/office-draw-items.js`, `web/office-draw-furniture.js`,
`web/office-scene.js` (xoá `behindWalls`), `tests/move-kinds.mjs`

**Interfaces:** Consumes `built.draw`, `BuildOrder.walk/actorSlot`. Produces `staticDraw(built, bake)` khoá theo
`(built.rev.items, bake)` → một hàm vẽ cho mỗi nút, dựng một lần; `drawMerged` bị thay bằng `BuildOrder.walk`.

- [ ] **Bước 1:** ghi `oplog-gd1.json` trên đầu nhánh GĐ1 (6 cảnh × 0 và 16 agent). Test hỏng trước: 0 agent → khác
  op-log GĐ1 **chỉ** ở các khối loại `floor-before-walls`, `rim-repaint` trong `order-diff.json`; 16 agent → mỗi chỗ
  khác là `(agent, nút trước, nút sau)` có trong `order-diff.json`.
- [ ] **Bước 2:** mỗi khung: ảnh nền → `drawLife` → lượt phẳng (sàn hôm nay, thảm theo `legacyZ`) → `BuildOrder.walk`
  (tường, cửa, rim, vách, món, người, chó, gấu, thú) → `drawFall`. Xoá `behind`, `backOf`, `behindWalls`.
  `PantryItems.depths` chỉ còn là `legacyZ` (ưu tiên), không quyết định thứ tự → dời-thử `pantry` PASS, chuyển sang
  `MOVABLE`.
- [ ] **Bước 3:** golden 12/12 trong dung sai; xem ảnh diff từng chỗ khác của cảnh 16 agent, ghi bảng vào
  `tools/README.md` ("GĐ2: thứ tự chen của nhân vật"); cập nhật băm `tests/scene-oplog.test.mjs` **một lần**, commit
  riêng nêu lý do. Commit `refactor: the frame walks the draw graph; the strip behind the walls is gone`.

### Task 4: Bàn, khu, đèn thiết bị đọc từ `Built`

**Files:** Create `tests/layout-desks-many.test.mjs`; Modify `web/office-scene.js`, `web/office-agents.js`
(`colOwners`), `web/office-draw-furniture.js` (`drawSeg`), `web/office-draw.js:432`, `web/office-draw-static.js`,
`web/prop-use.js`, `web/office-draw-xmas.js` (`DESK_AT`), `web/layout-build.js`

**Interfaces:** Produces `built.desks = [{ id, gx, gy, zone }]` (thứ tự `legacy.DESKS`); `built.zoneAt(x, y) → number`
(`zones.length` cho pantry, −1 ngoài mọi khu); `export let PANTRY_ZONE` (= `ZONES.length`). `PropUse`: bỏ `DESKS = 16`
và `layoutProps`; `PropUse.DARK` là `let` cỡ `PropUse.size(DESKS.length)` dựng lại trong `onBuilt`; chỉ số đèn của
món luôn là `built.props.index(itemId, prop)` (qua `p.light`).

- [ ] **Bước 1:** test hỏng trước với 0, 1, 32 bàn và một bàn ở `(30, 20)`: `colOwners()` không ném, dài `ZONES.length`;
  `zoneAt(30, 20) === -1`; `zoneAt(22, 5) === PANTRY_ZONE`; 32 agent ngồi 32 bàn, `PropUse.mark` bật 32 chỉ số đèn bàn
  khác nhau; `DESK_AT.length ≥ 64`; op-log một lượt vẽ không có `NaN`.
- [ ] **Bước 2:** mọi chữ `4` của pantry → `PANTRY_ZONE`; `zoneAt` → `built.zoneAt` (memo theo cảnh). Op-log mặc định
  không đổi. Commit `refactor: desks, zones and device lights read the build, for any number of desks`.

### Task 5: Agent giữ chỗ theo id; đứng làm việc

**Files:** Create `web/office-rebuilt.js` (mixin `layoutAdopted`, `standGoal`), `web/build-stand.js`,
`tests/agents-rebuilt.test.mjs`; Modify `web/office-goals.js` (bỏ hai hàm trên, đọc `a.deskId`), `web/office-agents.js`
(`addAgent`, nhánh thức dậy), `web/build-spots.js` (xoá `RANK`), `web/layout-build.js`, `web/prop-use.js`

**Interfaces:**
- `a.deskId` (id món bàn, `null` = đứng) là sự thật; `a.desk` suy lại trong `layoutAdopted` qua `built.desks`.
  `a.spotKey` (`spot.key`, ví dụ `'pantry.fridge#0'`); `a.idleSpot` suy lại theo khoá.
- `BuildStand.make(grid, { seats, spots, door, stairs }) → [{ tile, pt }]` = `built.places.stand`: ô `FLOOR|PERSON`
  trừ ô ngồi, ô chỗ chơi, ô cửa và ô ngay ngoài, ô bậc thang; xếp `(y, x)`. Không có sàn: ô cỏ `PERSON` trong 6 ô quanh
  `DOOR.tile`, xếp theo khoảng cách rồi `(y, x)`. Goal: `{ key: 'stand' + i, tile, pt: [x + 0.5, y + 0.5] }`, `i` = ô
  trống đầu tiên. `addAgent` hết bàn → đứng, không trả `null`. (Nhóm 2–4 và dáng riêng: GĐ5.)

- [ ] **Bước 1:** test hỏng trước: (a) xoá `desk.3` khi chủ đang ngồi → bàn trống cùng khu, rồi bàn trống bất kỳ, rồi
  đứng; **không ai `leaving`**; (b) xoá mọi bàn với 20 agent → 20 người đứng ở 20 ô khác nhau, `agents.length` không
  đổi; (c) dời `desk.5` sang `(30, 20)` → chủ giữ `deskId 'desk.5'`; (d) xoá `pantry.fridge` khi có người dùng → người
  đó `idleSpot null`, rời lệch pha (`LookChange.stagger`), người ở chỗ khác giữ `spotKey`; (e) cha đứng → con đứng cạnh
  cha; (f) B14: nhánh thức dậy với `a.desk === -1` không ném.
- [ ] **Bước 2:** `layoutAdopted`: bàn theo id → `freeDeskFor` cùng khu → luật thường → đứng; chỗ chơi theo khoá;
  người ở ô không còn đi được → ô đi được gần nhất (như `shoo`, `event-landmark.js:56`); đường qua ô đổi → bỏ
  (`LookChange.crosses`).
- [ ] **Bước 3 (B3):** xoá `RANK`: chỗ chơi theo thứ tự tài liệu (khối, cảnh lớn theo vị trí món của chúng; `free:*`
  theo `LayoutDefault.FREE_SPOTS`), event cuối. **Đổi thứ tự một lần:** chỉ số `IDLE_SPOTS` mặc định đổi, không ai nhảy
  chỗ vì agent giữ `spotKey`. Fixture: chỉ khoá `IDLE_SPOTS` (so như tập theo `key`, thứ tự mới ghi lại), cùng băm
  op-log 16 agent mới, một commit riêng nêu lý do. `PropUse` `TODAY` = bảng của `build(LayoutDefault.make())`.
- [ ] **Bước 4:** commit `feat: people keep their desk and spot by id; with no desk left they stand and work`.

### Task 6: Mở khoá các loại còn lại

**Files:** Modify `web/item-paint.js` (`onTile` với `s`), wrapper trong `web/island-art-season.js`, `web/island-art.js`,
`web/sky-island.js` (truyền `inst.s`), `web/season-island.js` (`holidayTrees` theo cờ món), `web/layout-default.js`,
`web/office-draw-fixtures.js` (`drawOfficeShelf`/`drawOfficePot` theo món), `web/office-decor.js`,
`web/pantry-lounge.js`, `web/build-land.js`, `web/build-places.js`, `web/catalog-*.js`, `tests/move-kinds.mjs`,
`tests/item-paint.test.mjs`

**Interfaces:** `ItemPaint.onTile(K, inst) → { d, P }` với ô dáng `s ?? [x, y]`, `P'(x, y, z) = P(x + ax − hx, y + ay −
hy, z)`. Ba cây lễ hội của mặc định mang `holiday: true` (do `LayoutDefault.make` ghi theo ô hôm nay); `holidayTrees()`
đọc cờ: cây lễ hội đi theo món. `BuildLand.DEN = { m: [33, 8] }`; ổ chó = ô `DOG_ROAM` gần `DEN[size]` nhất (Manhattan,
hoà lấy `(y, x)` nhỏ). `surface` mới cho `pantry.cabinet`, `pantry.island`, `shelf`, `bookshelf`, `coffee-bar` (`z` theo
`rz` của `PantryItems.LAYOUT`, `slots` đo từ hình).

- [ ] **Bước 1:** dời-thử hỏng trước cho `tree`, `bush`, `rock`, `mushroom`, `shelf`, `block.smoking`, `igloo`: dời
  `(+2, +1)` với `s` = ô cũ → lệnh vẽ bằng bản gốc dịch `(+16, +24)` px ở 4 mùa và đêm Giáng sinh; cây lễ hội dời vẫn
  là cây lễ hội.
- [ ] **Bước 2:** cài `s` + `P'`, kệ theo ô món; góc hút thuốc và lều đã đọc `SMOKE`/`BEARS` của build. Chuyển các loại
  sang `MOVABLE`; `movable: true` cho chúng và cho đồ pantry, `bookshelf`, `table.*`, `coffee-bar`, `fridge`, `cooler`,
  `vending`, `plants`, `rug`. **Không** mở: đồ treo tường, cửa, bậc thang, toilet, nhà thờ, cảnh lớn, `fishing-chair`,
  `sign.zone`, `blocker`.
- [ ] **Bước 3 (B8):** `desk`, `pot`, `pantry.sofa` đọc `inst.c`; `COLOR_TODO` rỗng; test màu PASS cho cả ba.
- [ ] **Bước 4 (B5):** test: mặc định cho đúng `DOG_PLACES.den` của fixture; cây chiếm `(33, 8)` → ổ ở ô roam gần nhất.
- [ ] **Bước 5 (B9):** ghi quyết định ở `LayoutDefault.HIDDEN`: `fishing-chair` giữ `hide`, không vào kho tới GĐ4b.
  Commit `feat: trees, bushes, rocks, mushrooms, the shelf, the smoking corner and the igloo move`.

### Task 7: Event trong layout của người dùng

**Files:** Create `tests/event-user-layout.test.mjs`; Modify `web/layout-build.js`, `web/scene-layout.js`,
`tests/event-landmark.test.mjs`

**Interfaces:** `built.hidden = [{ id, d, cells }]`: món event trong tài liệu khi event tắt — không dựng, không chặn,
nhưng giữ chỗ cho `fit.overlap` (Task 10) và vẽ nét đứt trong editor (Task 13). `SceneLayout.own() → boolean` (tài liệu
là của server). Giữ chỗ theo tên (`EventLogic.TREE_CELLS`, `EventLandmark.take`) chỉ khi `own() === false` (mặc định).

- [ ] **Bước 1:** test hỏng trước: `layout: null` + Giáng sinh → như hôm nay; tài liệu người dùng không món event +
  Giáng sinh → không cây thông, không ô bị chặn thêm; có `event.big-tree` + event tắt → trong `built.hidden`, ô đi được;
  bật → dựng, ô bị chặn.
- [ ] **Bước 2 (B13):** khẳng định `bfs` phải chứng minh lộ trình **đi qua** vùng giữ chỗ trước khi bật, rồi không qua
  sau khi bật. Commit `feat: a user's own layout never gets the event's pieces by itself`.

### Task 8: Hub — `withBuilt`, bộ nhớ theo `Built`

**Files:** Create `tests/scene-with-built.test.mjs`; Modify `web/scene-hooks.js`, `web/scene-layout.js`,
`web/island-scene.js`, `web/world-draw.js`, `web/layout-build.js` (`rev` theo phần)

**Interfaces:** `SceneLayout.defaultBuilt()` (một lần cho mỗi tập event); `SceneLayout.withBuilt(built, fn)`: nếu
`currentScene() === built.legacy` chỉ gọi `fn`, không thì `adopt(built.legacy)`, `fn()`, `adopt(trước)` trong
`try/finally`. `memoScene` nhớ theo `WeakMap<scene, value>`. `SCENE_ISLAND_CACHE` khoá `k + ':' + rev.all`.
`built.rev`: `land` giữ nguyên khi `size` và món `scenery` không đổi; `items`, `nav`, `all` tăng mỗi lần. Vào hub:
`adopt(defaultBuilt().legacy)` **một lần**; ra hub: `adopt(SceneLayout.built().legacy)`; không đổi qua lại mỗi khung.

- [ ] **Bước 1:** test hỏng trước: layout người dùng có bàn dời; vào hub → op-log hai `IslandScene` bằng op-log mặc
  định; ra hub → thấy bàn dời; 100 lần `withBuilt(A)`/`withBuilt(B)` xen kẽ → mỗi `memoScene` tính đúng 2 lần; cùng
  `rev.all` không vẽ sẵn lại.
- [ ] **Bước 2:** cài đặt; `tests/scene-hub.mjs` PASS. Commit `feat: the hub pins every island to the default layout`.

**Điều kiện xong 2a:** golden trong dung sai; op-log khác GĐ1 chỉ ở chỗ đã duyệt; xoá mọi bàn không làm mất session;
mọi loại trong phạm vi PASS dời-thử và `movable: true`.

---

## Nửa 2b — sửa, kiểm tra, ghi

### Task 9: `layout-ops.js`

**Files:** Create `web/layout-ops.js`, `tests/layout-ops.test.mjs`

**Interfaces** (thuần, trả tài liệu mới chia sẻ cấu trúc, không sửa tại chỗ):
- `addItem(doc, { d, x, y, f = 0, c, on, slot }) → { doc, id }` (`id = 'i' + doc.nextId`, `nextId + 1`; món `top` cần
  `on: [hostId]`, `slot`).
- `moveItems(doc, ids, dx, dy) → doc`: xoá `nudge`; ghi `s = [x, y]` cũ nếu chưa có; con trên mặt đi theo chủ.
- `flipItems(doc, ids)`: đảo `f` nếu `def.flip !== 'none'`, không thì bỏ qua. `removeItems(doc, ids)`: xoá cả con
  trên mặt. `duplicate(doc, ids, dx = 1, dy = 1) → { doc, ids }`: chép `d, f, c, s`, con chép theo chủ.
  `setItem(doc, id, patch)`: chỉ `f`, `c`, `s`. `setCritters(doc, { dogs, bears, birds })`: kẹp vào `Catalog.ANIMALS`.
- `reset(doc, 'default' | 'blank', { events })`: `LayoutDefault.make({ events: [] })` (layout người dùng không tự có
  đồ event) / `LayoutDefault.blank(doc.size)`.
- Ném `OpError { code }`: `d` lạ hoặc `movable: false`; món `mount`/`door.*` (B7, GĐ3).

- [ ] **Bước 1:** test hỏng trước: mỗi lệnh ra tài liệu qua `LayoutSchema.clean`; tài liệu cũ `deepEqual` trước/sau;
  dời một món không `nudge` đi `(+3, +2)` rồi về `(−3, −2)` → `build` cho op-log bằng ban đầu; `nextId` không giảm;
  `removeItems(['pantry.cabinet'])` xoá cả `pantry.espresso`; `flipItems` món `flip: 'none'` trả cùng tham chiếu.
- [ ] **Bước 2:** cài đặt (< 300 dòng). Commit `feat: pure edits of a layout's items`.

### Task 10: `layout-rules.js` — từ chối, dang dở, nhắc

**Files:** Create `web/layout-rules.js`, `web/layout-reach.js`, `tests/layout-rules.test.mjs`; Modify
`tests/heavy-layout.test.mjs`

**Interfaces:** `Issue = { code, cls: 'reject' | 'pending' | 'warn', id | null, cells?, key /* tr() */, args? }`;
`LayoutRules.check(doc, built, { before }) → Issue[]` (`before`: `Reach` trước lệnh, `null` khi nạp);
`LayoutRules.fits(built, cand) → Issue[]` (chỉ luật cục bộ, cho bóng khi kéo; `cand = { id?, d, x, y, f, on, slot }`);
`LayoutReach.of(built) → { seen: Uint8Array, targets: [{ kind: 'seat' | 'door' | 'wc', id, cell, ok }] }`.

- **Từ chối:** `fit.island` mọi ô `#`/`s` trong `ISLAND.cells`, không phải nước; `fit.frame` hộp màn hình (vùng chiếm
  đùn `def.height`) trong `LayoutFrame.of(size)` (`LayoutFrame.fits`); `fit.ground` `floor` → ô `FLOOR`, `grass` → ô cỏ
  không `FLOOR`, `both` → một trong hai, mọi ô cùng loại; `fit.overlap` ô `#` không trùng ô `#`/`s` của món
  `stand`/`block` khác, lối vào khối (`def.entrances`, `SMOKE`/`WC` walk), ô bậc thang, ô ngay ngoài cửa,
  `built.hidden`, `blocker`; `flat` không trùng `flat`; `fit.edge` hai ô kề trong vùng chiếm không bị cắt bởi cạnh
  tường/vách/cửa; `fit.surface` chủ có `surface`, `slot < slots.length`, khe trống, chủ không phải `top`;
  `limit.<nhóm>` theo `Catalog.LIMITS` (`total` đếm mọi món trừ `cover`, `blocker`, `hide`); **`reach.cut`** mục tiêu
  tới được trong `before` mà không còn tới được, hoặc mục tiêu mới (bàn vừa đặt) không tới được.
- **Dang dở** (được trong nháp, Xong tắt): `reach.lost` mục tiêu không tới được mà không do lệnh vừa rồi (tài liệu nạp
  vào đã vậy); `build.failed`; `order.cycle`. (Toà thiếu bậc thang, phòng kín thiếu cửa, toà hai cao độ: GĐ3.)
- **Nhắc:** `warn.unreached` món có `spots` không chỗ nào tới được; `warn.noDesk`; `warn.eventHidden`; `warn.bears` có
  gấu mà không lều (Task 17).
- **Loang:** từ điểm xuất hiện của GĐ2 — ô ngoài cửa (`⌊DOOR.pt⌋`) và chân mỗi bậc thang (`STAIRS`) — BFS 4 hướng bằng
  `built.grid.canStep` (đúng closure người đi); mục tiêu: ô ngồi của mọi `seats`, ô trong của mọi cửa, ô lối vào toilet
  (`WC.walk` giáp sảnh). Tính lại toàn bộ mỗi lệnh, O(ô + món).

- [ ] **Bước 1:** test hỏng trước, mỗi luật một ca: `tree` ở `(10, 3)` (trên sàn) → `fit.ground`; `desk` ở `(-30, 0)`
  → `fit.island`; `pantry.armchair` ở ô `s` của `desk.0` → `fit.overlap`; `pantry.island` vắt qua vách `8,0,w` →
  `fit.edge`; espresso vào khe đã có món → `fit.surface`; món thứ 401 → `limit.total`; bàn thứ 33 → `limit.desk`; dải
  `bookshelf` kín hàng trước cửa `0,7,w` → `reach.cut` liệt kê các bàn bị cắt; xoá bất kỳ món nào không bao giờ ra
  `reach.cut`; mặc định và `heavy()`: 0 issue `reject`/`pending`.
- [ ] **Bước 2:** đo trên `heavy()`: `check` ≤ 2 ms, `fits` ≤ 0,2 ms (trung vị 20 lần). Commit
  `feat: the rules a layout must keep, shared by the page and the server`.

### Task 11: Server ghi layout; nháp; khoá tab

**Files:** Create `tests/server-layout-put.test.mjs`; Modify `lib/layout-store.js`, `server.js`, `web/catalog.js`,
`web/layout-sync.js`, `tests/layout-store.test.mjs`, các test đang gọi `Catalog.reset()`

**Interfaces:**
- `createLayoutStore(dir, { now, check })`: `check(doc) → Promise<Issue[]>` nạp `layout-build.js` + `layout-rules.js`
  bằng `await import()`. `put(doc, baseRev, { tab })` → `{ ok: true, rev }` | `{ status: 409, rev }` | `{ status: 422,
  issues }` (issue `reject` hoặc `pending`); ghi `prev`, file mới, rồi **xoá nháp**.
- `draft() → { layout, baseRev, editor, at } | null`; `putDraft(doc, { tab, baseRev, take }) → { ok, at } | { status:
  409, editor, at }` (khoá của tab khác, `now − at < 60 s`, không `take`); `dropDraft(tab)`. File
  `island-layout.draft.json` `{ editor, at, baseRev, layout }`, ghi trọn rồi đổi tên, 0600.
- Route, cùng lớp gác `'layout'`, body ≤ `LayoutSchema.MAX_BYTES` (quá → 413): `PUT /api/layout { baseRev, layout, tab
  }`, `PUT /api/layout/draft { baseRev, layout, tab, take? }`, `DELETE /api/layout/draft { tab }`; `GET` thêm `draft`.
- B6: `reset` rời `Catalog`, thành `export function resetCatalogForTest()`.
- `LayoutSync.save(host, doc, baseRev) → Promise<{ ok, rev } | { conflict: rev } | { issues }>` (ok → `adopt` bản đã
  gửi, `seen = rev`); `LayoutSync.saveDraft(host, doc, baseRev, { take }) → Promise<{ ok, at } | { taken: { editor, at
  } }>`; `LayoutSync.dropDraft(host)`. Tab id: `sessionStorage['terrarium.tab']`, `crypto.randomUUID()` một lần.

- [ ] **Bước 1:** test kho hỏng trước (thư mục tạm): `put` đúng `baseRev` → `rev + 1`, `prev` = file cũ, nháp mất;
  `baseRev` cũ → 409 với `rev` hiện hành; bàn đè bàn → 422 `fit.overlap`; nháp tab A rồi B không `take` → 409
  `{ editor: 'A' }`; B `take` → ok, nháp kế của A → 409; khoá A cũ hơn 60 s → B lấy không cần `take`.
- [ ] **Bước 2:** test route (cổng riêng, `HOME` tạm): thiếu header → 403; body 300 KB → 413; `PUT` hợp lệ → snapshot
  kế có `layoutRev` mới; `GET` có `draft`. Commit `feat: the server saves the layout, keeps a draft, one builder at a
  time`.

---

## Nửa 2c — editor

### Task 12: `edit-state.js` và `edit-pick.js`

**Files:** Create `web/edit-state.js`, `web/edit-pick.js`, `tests/edit-state.test.mjs`, `tests/edit-pick.test.mjs`;
Modify `web/layout-build.js` (`build(layout, { events, prev })` dùng lại đất khi `rev.land` giữ)

**Interfaces:**
- `EditState.init({ base, baseRev, draft, events, rebuild }) → State`; `rebuild(doc) → { built, issues }` được tiêm
  (trang: `LayoutBuild.build` + `LayoutRules.check`; test: giả). `EditState.reduce(state, action) → State`.
- `State = { base, baseRev, draft, built, issues, past: [{ draft, sel }], future, sel: string[], tool: 'select' |
  'place', placing: { d, f, c } | null, hover: { tile, id } | null, drag: null | { kind: 'move' | 'box', from, to, ids,
  ok, why }, confirm: null | 'default' | 'blank' | 'cancel', view: { grid, light: 'auto' | 'day' | 'night' }, dirty }`.
- Máy trạng thái (lệnh chốt = đẩy `{ draft, sel }` vào `past`, tối đa **200** bỏ cũ nhất, xoá `future`, gọi `rebuild`
  đúng một lần, `dirty = true`; lệnh ra issue `reject` không vào lịch sử, `draft` giữ nguyên):

| Ở | Hành động | Kết quả | Chốt |
|---|---|---|---|
| select | `down` trên món | `drag.move`; `sel` = món đó (giữ `sel` nếu món đã ở trong) | – |
| select | `down` trên món + Shift | đảo món trong `sel` | – |
| select | `down` trên nền trống | `drag.box` | – |
| `drag.move` / place | `move(tile)` | `to`, `ok/why` từ `LayoutRules.fits` (không dựng) | – |
| `drag.move` | `up` | `ok` và dời ≠ 0 → `moveItems`; không → hoàn về | có |
| `drag.box` | `up` | `sel` = món có ô neo trong khung (Shift: hợp thêm) | – |
| select | `pick(d)` | `place`, `placing = { d, f: 0 }` | – |
| place | `down` | `ok` → `addItem`, ở lại `place`; không → giữ, hiện `why` | có |
| bất kỳ | `flip` (R) | place: đảo `placing.f`; select: `flipItems(sel)` | select |
| select | `delete` / `dup` | `removeItems(sel)`, `sel = []` / `duplicate(sel)`, `sel` = bản mới | có |
| bất kỳ | `undo` / `redo` | lấy `past` / `future` | – |
| bất kỳ | `esc` | kéo → huỷ kéo; place → select; còn lại → `sel = []` | – |
| bất kỳ | `reset(how)` → `confirmYes` | `confirm = how` → `LayoutOps.reset(...)` | có |
| select | `prop(patch)` | `setItem` cho mỗi món trong `sel` | có |

- `EditPick.tileToScreen(x, y, z, view) → [sx, sy]`, `EditPick.screenToTile(sx, sy, view, raised) → { x, y, z }`
  (`view = { k, OX, OY, LW, LH, cam: { tx, ty, z }, rect }`; đảo `PG`: `u = (px − OX)/16`, `v = (py − OY + z)/8`,
  `x = (u + v)/2`, `y = (v − u)/2`; thử `z = 8`, nhận nếu `raised(⌊x⌋, ⌊y⌋)`, không thì `z = 0`);
  `EditPick.pickItem(built, view, sx, sy) → id | null` (đi ngược `built.draw.nodes`, món đầu tiên có bao lồi — vùng
  chiếm đùn lên `def.height` — chứa điểm).

- [ ] **Bước 1:** test hỏng trước (`edit-state`): 30 `move` trong một lần kéo → `rebuild` 0 lần, `up` → 1 lần; 250
  lệnh → `past.length === 200`; undo rồi lệnh mới → `future` rỗng; thả ở ô đỏ → `draft` cùng tham chiếu; `delete` với
  `sel` rỗng không vào lịch sử; `reset('blank')` chỉ đổi `draft` sau `confirmYes`.
- [ ] **Bước 2:** test hỏng trước (`edit-pick`): khứ hồi `screenToTile(tileToScreen(x + .5, y + .5, z))` = `(x, y)` cho
  mọi ô của hộp bao đảo × `k ∈ {1, 2, 4}` × `cam.z ∈ {1, 2.5, 4}` × 3 vị trí camera; ô `(5, 5)` ra `z = 8`, ô `(-3, 5)`
  ra `z = 0`; `pickItem` giữa hình `desk.0` → `'desk.0'`; chậu đứng trước bàn → chậu.
- [ ] **Bước 3:** `build(…, { prev })`: dời một ghế trên mặc định ≤ 20 ms (không chạy lại `BuildLand`). Commit
  `feat: the builder's state and picking, pure and tested`.

### Task 13: `edit-overlay.js`

**Files:** Create `web/edit-overlay.js`, `tests/edit-overlay.test.mjs`

**Interfaces:** `EditOverlay.create(wrap) → { canvas, draw(state, view), hide(), destroy() }`: canvas thứ hai trong
cùng khung bọc, cùng cỡ và phép biến đổi với canvas cảnh. Vẽ lưới (một ảnh nhớ theo `k`), ô xanh `#46a75880` / đỏ
`#e5484d80`, bóng (`ItemPaint.get(d)` ở `globalAlpha 0.6`), viền chọn, khung kéo, dấu issue, `built.hidden` nét đứt.
Vẽ lại chỉ khi `state`/`view` đổi danh tính, gộp trong một `requestAnimationFrame`; không theo vòng khung hình.

- [ ] **Bước 1:** test hỏng trước (context ghi lệnh): 10 lần `draw` cùng `state` → 1 lần vẽ; `state` mới → vẽ lại;
  không `shadowBlur`/`filter`/`getImageData`; `hide()` rồi 60 khung cảnh → 0 lệnh của overlay.
- [ ] **Bước 2:** commit `feat: the builder's overlay`.

### Task 14: Vỏ editor — vào, tạm dừng, Xong/Huỷ, nháp, phím

**Files:** Create `web/edit-ui.js` (nút Xây dựng, thanh công cụ, hộp xác nhận), `web/office-build.js` (mixin
`enterBuild`, `leaveBuild`, phím, chuột), `tests/office-build.test.mjs`; Modify `web/office.js` (≤ 10 dòng: nhánh
tạm dừng của `frame()` nhận `this.building`), `web/office-render.js` (gắn nút; người 35% alpha), `web/main.js`

**Interfaces:**
- `ClaudeOffice#enterBuild()`: không chạy ở hình nền hay hub; `GET /api/layout` → có `draft` của tab khác còn khoá thì
  hỏi giành (`build.lock.take`); `EditState.init({ base: SceneLayout.doc(), baseRev, draft })`; `this.building = true`.
- `#leaveBuild('done' | 'cancel')`: done → `LayoutSync.save`: ok → `adopt`, xoá nháp; `conflict` → giữ nháp, tải base
  mới, báo `build.conflict`, lần Xong kế dùng `rev` mới; `issues` → bảng lỗi. cancel → xác nhận nếu `dirty`,
  `dropDraft`, `adopt(SceneLayout.built().legacy)`.
- Nháp: `saveDraft` trễ 1,5 s sau lệnh cuối; giữ khoá mỗi 20 s khi rảnh; `taken` → báo `build.taken`, rời chế độ xây.
- Session tới/đi khi đang xây: `sync(snap)` chỉ cất `this.pendingSnap`; `leaveBuild` áp nó rồi xoá.
- Chuột/phím: chuột trái trên nền trống = kéo khung; kéo camera = Space + kéo hoặc nút giữa; bánh xe zoom như cũ;
  R, Delete/Backspace, Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z, Ctrl/Cmd+D, Esc, mũi tên/WASD (`CameraLogic`); không bắt phím khi
  tiêu điểm ở ô nhập.

- [ ] **Bước 1:** test hỏng trước (node, `ClaudeOffice` không DOM như `scene-oplog`): sau `enterBuild`, `frame()` không
  gọi `updateAgent`; 3 snapshot có một session mới, một session mất → `agents` không đổi tới `leaveBuild`, sau đó đúng;
  `leaveBuild('cancel')` → `currentScene()` cùng danh tính trước khi vào; `?wallpaper=1` → `enterBuild` không làm gì.
- [ ] **Bước 2:** thử tay (cổng riêng, `HOME` tạm): dời bàn, Huỷ → không đổi; dời, đợi 2 s, tải lại → nháp mở lại;
  Xong → tab thứ hai thấy bàn mới không tải lại; mở xây ở tab hai → hỏi giành. Console sạch.
- [ ] **Bước 3:** commit `feat: the Build button: the island pauses, drafts save, Done and Cancel`.

### Task 15: Kho đồ, bảng thuộc tính, dòng trạng thái, Về mặc định, Xoá trắng

**Files:** Create `web/edit-inventory.js`, `web/edit-props.js`, `tests/edit-inventory.test.mjs`; Modify `web/edit-ui.js`

**Interfaces:**
- `EditInventory`: nhóm `office`, `pantry`, `outdoor`, `block`, và `event` khi event bật hoặc tài liệu đã có món event;
  chỉ định nghĩa `movable && Catalog.placeable`; hình xem trước vẽ một lần cho mỗi `(def, look, k)` bằng painter của
  `/assets` (`ItemPaint.get`) vào canvas nhỏ nhớ sẵn; `n/max` của nhóm giới hạn; đạt giới hạn thì mờ với `rule.limit`;
  `build.event.new` khi event bật và tài liệu là của người dùng.
- `EditProps`: một món → kiểu (variant theo nhãn), màu (trục `def.colors`), lật (tắt nếu `flip: 'none'`); nhiều món →
  lật, xoá. Không chọn gì → bảng con vật (Task 17).
- Dòng trạng thái: lý do ô đang trỏ (`tr(key, args)`), `n/400`, bàn, cây, đèn. Xong tắt khi có `pending`, kèm danh
  sách bấm được (chọn món liên quan). Nút Về mặc định, Xoá trắng (xác nhận, undo được), lưới, ngày/đêm/tự động
  (`view.light` đè `dayFactor` chỉ khi đang xây). `GET` trả `notice` → thông báo nhỏ `layout.notice.*`.

- [ ] **Bước 1:** test hỏng trước (`h` giả, như các test React hiện có): nhóm `event` vắng ngoài mùa; `desk` hiện
  `16/32`; với `heavy()` mọi định nghĩa `plant` mờ (`limit.plant`); chọn `tree` → ô lật tắt; chọn `desk` → có ô màu.
- [ ] **Bước 2:** thử tay theo nhịp PO (~15 phút): xoá hết bàn, đặt 8 bàn hai dãy, 10 cây, 2 đèn, Xong, tải lại trang
  và mở hình nền → thấy đúng. Commit `feat: the inventory, the item panel and the status line`.

### Task 16: Đặt lên mặt, nhân bản, chọn nhiều

**Files:** Modify `web/edit-state.js`, `web/edit-pick.js`, `web/layout-ops.js`, `web/layout-build.js` (món có `on` mà
không `nudge` đặt theo `surface.slots`), `tests/edit-state.test.mjs`, `tests/layout-ops.test.mjs`

**Interfaces:** `EditPick.pickSlot(built, view, sx, sy, d) → { host, slot } | null` (khe trống gần con trỏ nhất trên mặt
của món dưới chuột); `place` với `def.layer === 'top'` bám khe, không khe → `fit.surface`. Kéo món `top`: thả lên khe
khác → `moveItems` đổi `on/slot`; thả xuống sàn → từ chối. `dup`: lệch `(1, 1)`, đỏ thì thử `(1, 0)`, `(0, 1)`,
`(2, 0)`, `(0, 2)`, `(2, 2)`, hết → báo `rule.fit.overlap`, không lệnh. Chọn nhiều: dời/lật/xoá/nhân bản là một
lệnh, hợp lệ khi mọi món hợp lệ.

- [ ] **Bước 1:** test hỏng trước: espresso lên `pantry.cabinet` khe 1 → vẽ ở `surface.z`; dời cabinet → espresso
  theo; khung chọn 5 cây, dời `(+3, 0)` → một mục `past`, undo → cả 5 về; nhân bản 3 bàn → 3 bàn mới, `limit.desk` đúng.
- [ ] **Bước 2:** commit `feat: pieces on counters, duplicates and multi-select`.

### Task 17: Con vật

**Files:** Create `web/office-critters-sync.js` (mixin `syncCritters(built)`), `tests/critters-layout.test.mjs`; Modify
`web/layout-build.js`, `web/build-spots.js` (xoá `[7, -10]`), `web/build-places.js`, `web/office-rebuilt.js`,
`web/edit-props.js`

**Interfaces:** `built.critters = { dogs, bears, birds, why: { bears: 'need-igloo' | null } }`: `dogs ≤ 3`, chó thứ `i`
ở nhà `DOG_HOUSES[i]` nếu có, không thì ngủ ở ổ ngoài trời; không có món `igloo` → `bears = 0`, `why.bears =
'need-igloo'` (B5: bỏ dự phòng `[7, -10]`). `layoutAdopted` gọi `syncCritters`: thêm/bớt chó, gấu cho đúng số (thêm ở
ô roam có hạt giống, bớt từ cuối); chó ở ô ngoài `DOG_ROAM` mới → ô roam gần nhất; nhà chó theo id món chuồng.
(`dog-logic.js` 699 dòng: không sửa.)

- [ ] **Bước 1:** test hỏng trước: `dogs: 1` → 1 chó; xoá 3 chuồng với `dogs: 3` → 3 chó, đêm xuống cả 3 ngủ ở ổ;
  `bears: 2` không lều → 0 gấu và `warn.bears`; đặt lều → 2 gấu; `birds: false` → op-log không có lệnh vẽ đàn chim.
- [ ] **Bước 2:** bảng con vật trong `EditProps`: 0–3 chó, 0–2 gấu (tắt kèm `build.critters.needIgloo` khi chưa có lều),
  ô chim; mỗi đổi là một lệnh `setCritters`. Commit `feat: the animals by kind and count; bears need an igloo`.

### Task 18: Đo, dán hình nếu cần, i18n, tài liệu

**Files:** Modify `tools/README.md`, `CHANGELOG.md`, `README.md`, `web/i18n/*.js`; Create (khi cần) `web/item-stamp.js`

- [ ] **Bước 1:** cổng hiệu năng ở "Ràng buộc chung", ba lượt xen kẽ, mặc định 3 cảnh và `heavy-eval.js`.
- [ ] **Bước 2 (đòn bẩy 3, chỉ khi bước 1 trượt):** `web/item-stamp.js` dán hình món đứng yên, khoá `(def, s, c, f,
  sáng theo bậc 1/10, tuyết, look, k)`; bàn trống, đồ pantry không `use` dán hình, `lit > 0` vẽ trực tiếp. Golden vẫn
  trong dung sai; đo lại.
- [ ] **Bước 3:** i18n: mọi khoá dưới đây đủ 7 bảng (`tests/i18n.test.mjs`); tên dài nhất (es, ja) không tràn ô kho.
- [ ] **Bước 4:** golden 12/12 trong dung sai; `node --test tests/*.test.mjs` hai lần; số đo vào `tools/README.md`,
  CHANGELOG, đoạn "Xây dựng" trong README. Review toàn nhánh (superpowers:requesting-code-review), một vòng sửa.

**Khoá i18n mới** (tên món `catalog.*` đã có từ GĐ0): `build.button`, `build.done`, `build.cancel`, `build.undo`,
`build.redo`, `build.flip`, `build.delete`, `build.duplicate`, `build.grid`, `build.light.auto|day|night`,
`build.reset.default`, `build.clear.button`, `build.clear.confirm`, `build.confirm.default|cancel|yes|no`,
`build.inventory`,
`build.group.office|pantry|outdoor|block|event`, `build.props`, `build.props.style|color|flip`, `build.count`
(`{n}/{max}`), `build.pending`, `build.saving`, `build.saved`, `build.conflict`, `build.taken`, `build.lock.other`,
`build.lock.take`, `build.event.new`, `build.event.hidden`, `build.critters`,
`build.critters.dogs|bears|birds|needIgloo`, `build.what.seat|door|wc`, `rule.fit.island|frame|overlap|edge|surface`,
`rule.fit.ground.floor|grass`, `rule.limit` (`{group}`, `{max}`), `rule.reach.cut` (`{what}`), `rule.reach.lost`,
`rule.warn.unreached|noDesk|eventHidden|bears`, `layout.notice.resetBad|resetNewer|migrated`.

---

## Review Focus

1. **Nhân vật chen sai** ở đầu mút tường, quanh khối nhiều phần, người ngồi sofa/ghế quầy (con của nút chủ). Ghim:
   `tests/build-order.test.mjs` (5.000 điểm, vét cạn cặp), `tests/order-diff.test.mjs` (mọi chỗ khác đã duyệt bằng ảnh).
2. **Chỉ số cũ sau `adopt`** (`a.desk`, `a.idleSpot`, nhà chó trỏ sang món khác khi thứ tự đổi). Ghim:
   `tests/agents-rebuilt.test.mjs` (xoá `desk.3`; xoá mọi bàn với 20 agent; xoá `pantry.fridge` khi đang dùng),
   `tests/critters-layout.test.mjs` (xoá 3 chuồng).
3. **`reach.cut` sai hai chiều** (loang sai điểm, đi chéo qua góc, bỏ sót cạnh tường). Ghim:
   `tests/layout-rules.test.mjs` (dải kệ trước `0,7,w`; xoá không bao giờ cắt; mặc định và `heavy()` sạch).
4. **Hai tab, rev cũ** (Xong với `baseRev` cũ ghi đè; tab đã bị giành vẫn ghi nháp). Ghim:
   `tests/server-layout-put.test.mjs` (409 theo `baseRev`, 409 sau `take`, khoá hết hạn 60 s).
5. **Hiệu năng trôi** (dựng theo chuột, overlay theo khung, hub adopt mỗi khung). Ghim: `tests/edit-state.test.mjs`
   (30 `move` = 0 lần dựng), `tests/edit-overlay.test.mjs` (0 lệnh khi ẩn), `tests/scene-with-built.test.mjs` (memo
   đúng 2 lần) và cổng `perf-frame` với `heavy-eval.js`.

## Điều kiện xong GĐ2 (lộ trình)

- Bày lại văn phòng mặc định rồi Xong: tải lại trang và hình nền đều thấy (Task 14, 15).
- Dời mọi món đi rồi về chỗ cũ cho op-log như ban đầu (Task 9; món có `nudge` về ô neo là đổi chấp nhận, spec 12.1).
- Xoá hết bàn thì agent đứng làm việc, không session nào biến mất (Task 5).
- Không đặt được món cắt lối tới bàn/cửa/toilet (Task 10).
- Mặc định trong dung sai 2/255, 0,1% trên 12 cảnh; fixture nặng p50 ≤ 9 ms, p95 ≤ 12 ms, ≤ 45.000 lệnh (Task 18).

## Đẩy sang giai đoạn sau

- **GĐ3:** cửa cùng cạnh `open: 'door'` (B7); đồ treo tường; cửa sổ 1 cạnh (B15); sàn, tường, lối, khu; toilet; nhà thờ
  là món thường; quét sàn hàng loạt; luật dang dở của toà; `ShellPaint` thay `office-draw-walls.js`.
- **GĐ4a:** đổi cỡ đảo; fixture nặng trên đảo lớn; `kMax`; tự trượt camera khi kéo sát mép.
- **GĐ4b:** `fishing-chair` (B9), hồ, núi, thác, đình.
- **GĐ5:** đứng làm việc theo nhóm có dáng riêng; bến thuyền (ô dành riêng, điểm xuất hiện); agent con ngồi bàn gần cha.
