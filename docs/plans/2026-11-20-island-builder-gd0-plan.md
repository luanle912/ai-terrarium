# Xây Đảo GĐ0: kho đồ và bộ kiểm chứng — kế hoạch triển khai

> **Cho agent thực hiện:** BẮT BUỘC dùng superpowers:subagent-driven-development (khuyến nghị) hoặc
> superpowers:executing-plans để làm theo từng task. Các bước dùng checkbox (`- [ ]`).

**Mục tiêu:** mọi thứ đang có trên đảo, và mọi món mới mà các giai đoạn sau cần, có một định nghĩa trong kho (vùng
chiếm, nền, mặt đặt, lật, màu, giới hạn, cách agent dùng); và bộ công cụ chứng minh "giống hệt" tồn tại **trước** khi
có dòng code cảnh nào bị sửa.

**Kiến trúc:** `web/catalog.js` (đăng ký, tra cứu, kiểm tra hình dạng) + `web/catalog-*.js` (dữ liệu thuần theo nhóm)
+ `web/item-paint.js` (đăng ký hàm vẽ theo id, đặt cạnh code đang vẽ). Trang `/assets` đọc kho để hiện vùng chiếm.
Game chưa đọc kho ở giai đoạn này.

**Công nghệ:** ES module thuần trong `web/`, Canvas 2D, `node --test`, Chrome headless qua `tools/cdp.mjs`.

**Spec:** `docs/specs/2026-11-20-island-builder-design.md` mục 3 (kho), 9 (kiểm chứng), 12 (điểm lệch);
`docs/specs/2026-11-20-island-builder-requirements.md`.

## Ràng buộc chung

- Mọi ràng buộc ở `docs/plans/2026-11-20-island-builder-roadmap.md`, mục "Ràng buộc chung".
- **Không sửa module nào của cảnh sống** ngoài việc thêm `export` hoặc thêm lời gọi `ItemPaint.register` bọc một hàm
  vẽ sẵn có. `tools/golden.mjs --check` phải bằng nhau từng bit sau mỗi task chạm `web/`.
- `catalog*.js` không import `office-scene.js`, React hay DOM. Test: `tests/catalog.test.mjs` nạp chúng trong node mà
  không cần `globalThis.React`.
- Id định nghĩa: `nhóm.tên` bằng chữ thường, gạch nối; không đổi sau khi phát hành (layout lưu id này).
- Giới hạn (R§4): `total` 400; `desk` 32; `plant` 120; `lamp` 20; `lake` 3; `mountain` 2; `falls` 2; `restroom` 1;
  `smoking` 1; `church` 1; `kennel` 3. Con vật: chó 3, gấu 2, chim 1.

## Review Focus

1. Một định nghĩa khai `block: 'mask'` cho món mà hôm nay người đi xuyên qua (ghế băng, bàn cà phê, máy game, bàn bi
   lắc), hoặc `block: 'none'` cho món hôm nay có chặn (sofa: hàng sau của nó nằm trong `BLOCK`): `BLOCK` của mặc định
   sẽ lệch ở GĐ1. Test ở Task 4 so vùng chiếm của kho với `BLOCK` hôm nay.
2. Hàm vẽ đọc ngữ cảnh tại ô (cao độ qua `PA`, tuyết, chỉ số đèn, cây lễ hội theo vị trí) bị coi là "dịch được": dời
   thử sẽ vẽ sai độ cao. Bảng soát ở Task 5 phải phủ mọi hàm vẽ của món đặt được.
3. Món gác lên hai món đỡ (lò vi sóng) và món treo trần (đèn thả) không vừa mô hình "một chủ": test ở Task 3.
4. Ảnh vàng lệch vì đồng hồ thật, thời tiết thật hoặc `Math.random` không hạt giống: Task 2 phải cho hai lần ghi
   liên tiếp trên cùng commit ra cùng băm.
5. Khoá `tr()` mới thiếu ở một trong 7 bảng, hoặc tên món tràn ô kho ở tiếng Tây Ban Nha/Nhật: Task 7.

---

### Task 1: Fixture dữ liệu của cảnh hôm nay

**Files:**
- Create: `tools/capture-scene.mjs`, `tests/fixtures/scene-default.json`, `tests/scene-default.test.mjs`

**Interfaces:**
- Produces: `tests/fixtures/scene-default.json` = `{ commit, exports: { <tên>: <giá trị đã tuần tự hoá> } }`; hàm
  `snapshotScene()` (export từ `tests/scene-default.test.mjs` hoặc một helper `tests/scene-snapshot.mjs`) mà GĐ1 gọi lại.

- [ ] **Bước 1:** viết `tests/scene-snapshot.mjs`: `snapshotScene()` nạp `office-scene` (sau khi đặt
  `globalThis.React ??= { createElement: () => null }` và `loadI18n('vi')`), tuần tự hoá **mọi** export dữ liệu:
  `W, H, TW, TH, WALL, FLOOR_Z, LW, LH, OX, OY, FH, STAIRS, WALL_REACH, DRAW_REACH, SMOKE, WC, BACK_X1, DOG_HOUSES,
  LAWN_WALK_ALL, PAVED, DOG_ROAM, DOG_CLEAR, DOG_PLACES, BEARS, DOG_ROAM_WINTER, DOG_PLACES_WINTER, CRITTER_PLACES,
  EVENT_IDLE, FATE_PLACES, EVENT_LAND, ZONES, DESKS, BLOCK, IDLE_SPOTS, SEGS, EDGE, DOOR` và các trường dữ liệu của
  `ISLAND` (cells, list, decor, lamps, paths, pond, mountain, waterfall, pavilion, rest, spots, stairs…). Set → mảng
  **giữ thứ tự chèn**; Map → mảng cặp; hàm bị bỏ qua và liệt kê tên ở `skipped`. Thêm bảng kiểm `PG`, `P`, `PA`,
  `zoneAt`, `behindWalls`, `outdoors` trên mọi ô của hộp bao đảo (giá trị, không phải hàm).
- [ ] **Bước 2:** `tools/capture-scene.mjs` ghi fixture kèm `git rev-parse HEAD`. Chạy một lần trên commit hiện tại.
- [ ] **Bước 3:** `tests/scene-default.test.mjs`: `assert.deepStrictEqual(snapshotScene(), fixture.exports)`; một test
  phụ khẳng định mọi export của `office-scene.js` hoặc có trong fixture, hoặc có trong danh sách `NOT_DATA` viết tay
  (hàm, hằng số giao diện) — để export mới không lọt.
- [ ] **Bước 4:** `node --test tests/scene-default.test.mjs` → PASS. Sửa tạm một số trong `ZONES`, chạy lại → FAIL;
  hoàn nguyên.
- [ ] **Bước 5:** commit `test: a fixture of every layout export of today's scene`.

### Task 2: Op-log và ảnh vàng

**Files:**
- Create: `tests/scene-oplog.mjs` (helper), `tests/scene-oplog.test.mjs`, `tests/fixtures/scene-oplog.json`,
  `tools/golden.mjs`
- Modify: `tools/cdp.mjs` (móc đồng hồ đóng băng), `tools/README.md`

**Interfaces:**
- Produces: `recordScene({ at, agents, seed }) → { hash, count, bakes: { island, props } }` (node, không trình duyệt);
  CLI `node tools/golden.mjs --record <dir> | --check <dir> [--ab <tên>] [--tolerance <n/255>,<phần trăm>]`.

- [ ] **Bước 1:** `tests/scene-oplog.mjs`: dựng `document.createElement('canvas')` giả trả về context ghi lệnh (mở
  rộng từ `AssetsStage.recordingCtx`, `web/assets-stage.js:344`: ghi tên lệnh + đối số làm tròn 2 chữ số + các thuộc
  tính `fillStyle/strokeStyle/globalAlpha/lineWidth/font` tại lúc gọi), `Math.random` có hạt giống (mulberry32), `Date`
  cố định theo `at`. `recordScene` tạo `ClaudeOffice` ở chế độ mô phỏng với `agents` agent, chạy 300 bước mô phỏng với
  `dt` cố định, gọi `draw(t0)`, trả băm SHA-256 của chuỗi lệnh.
- [ ] **Bước 2:** test: 6 thời điểm (20/7 12:00, 20/7 21:00, 20/10 12:00, 20/12 12:00, 20/12 21:00, 24/12 21:00) ×
  `agents ∈ {0, 16}`; so băm với `tests/fixtures/scene-oplog.json`. Lần đầu chạy với `UPDATE_OPLOG=1` để ghi.
- [ ] **Bước 3:** chạy test hai lần liên tiếp → cùng băm. Nếu khác: tìm nguồn ngẫu nhiên còn sót (25 chỗ
  `Math.random` trong `web/`) và đưa vào hạt giống.
- [ ] **Bước 4:** `tools/cdp.mjs`: thêm `freezeClock(at)` (ghi đè `Date.now`, `new Date()` và `performance.now` về giá
  trị cố định, tiến bằng tay), cạnh `dateShim` hiện có.
- [ ] **Bước 5:** `tools/golden.mjs`: mở trang trên cổng thử với `HOME` tạm, chặn POST, ép thời tiết `clear` qua
  `localStorage` trước khi tải, hạt giống `Math.random`, `dataSource: 'sim'`; với mỗi cảnh của ma trận: tạm dừng, gọi
  `__office.draw(t0)`, băm `getImageData` của canvas cảnh, ảnh nền đảo và từng hình prop. `--record` ghi PNG + băm ra
  thư mục ngoài repo; `--check` so, khi lệch ghi ảnh hiệu và số pixel khác; `--tolerance` cho GĐ2+.
- [ ] **Bước 6:** ghi rồi kiểm ngay trên cùng commit → 12/12 bằng nhau. Chạy lại lần nữa → vẫn bằng.
- [ ] **Bước 7:** ghi cách dùng vào `tools/README.md`; commit `test: an op-log of the scene and a golden-image tool`.

### Task 3: Khung kho đồ

**Files:**
- Create: `web/catalog.js`, `web/item-paint.js`, `tests/catalog.test.mjs`

**Interfaces:**
- Produces:
  - `Catalog.register(defs: Def[])`, `Catalog.get(id) → Def | undefined`, `Catalog.all() → Def[]`,
    `Catalog.byGroup(group) → Def[]`, `Catalog.problems() → string[]`
  - `Catalog.footprint(def, flip) → { w, h, cells: [[dx, dy, '#' | 's']] }`
  - `Catalog.LIMITS`, `Catalog.GROUPS`, `Catalog.LAYERS`, `Catalog.GROUNDS`
  - `ItemPaint.register(id, fn)`, `ItemPaint.get(id)`, `ItemPaint.missing(ids) → string[]`
- Hình dạng `Def`: spec mục 3.1, đúng tên trường.

- [ ] **Bước 1:** test hỏng trước: `Catalog.problems()` trả lỗi cho từng trường hợp — id trùng; `size` không khớp
  `mask`; `ground` hay `layer` ngoài danh sách; `layer: 'top'` mà có `surface`; `limit` không có trong `LIMITS`;
  `spots[].tile` nằm trong ô `#` mà không khai `host: true`; `seats` trên món không thuộc `limit: 'desk'`;
  `flip` ngoài `kit|mirror|none`; `colors` quá 4 trục hoặc trục dưới 2 màu.
- [ ] **Bước 2:** test `footprint`: món 2×1 lật thành 1×2, ô `s` đổi chỗ theo; món 1×1 không đổi.
- [ ] **Bước 3:** hiện thực `web/catalog.js` và `web/item-paint.js`; test PASS.
- [ ] **Bước 4:** test "kho thuần": nạp `catalog.js` trong node không có `globalThis.React` và không có `document`.
- [ ] **Bước 5:** commit `feat: the item catalogue: definitions, footprints and the painter registry`.

### Task 4: Định nghĩa cho mọi thứ đang có

**Files:**
- Create: `web/catalog-office.js`, `web/catalog-pantry.js`, `web/catalog-outdoor.js`, `web/catalog-blocks.js`,
  `web/catalog-scenery.js`, `web/catalog-event.js`, `tests/catalog-coverage.test.mjs`
- Modify: `web/assets-main.js` (import), các `web/assets-cat-*.js` (thêm `def: '<id>'` vào mục tương ứng)

**Interfaces:**
- Consumes: `Catalog.register`; `PantryItems.LAYOUT`/`I` (`web/pantry-items.js`); `OfficeDecor.ITEMS`;
  `office-instances.js`; fixture Task 1.
- Produces: các id mà GĐ1 dùng trong layout mặc định — `desk`, `pot`, `shelf`, `clock`, `usage-board`,
  `wall.window`, `door.exit`, `pantry.<tên trong LAYOUT>`, `tree`, `bush`, `rock`, `mushroom`, `lamp`, `bench`,
  `fishing-chair`, `pavilion`, `block.restroom`, `block.smoking`, `block.kennel`, `block.church`, `igloo`,
  `scenery.lake.l`, `scenery.mountain.l`, `scenery.falls`, `stairs`, `blocker` (nội bộ), và nhóm `event.*`.

- [ ] **Bước 1:** test phủ hỏng trước (`tests/catalog-coverage.test.mjs`):
  - mỗi tên trong `PantryItems.LAYOUT` có định nghĩa `pantry.<tên>`;
  - mỗi `kind` trong `ISLAND.decor` (trừ hoa) có định nghĩa; hoa có mặt trong `Catalog.COVER`;
  - mỗi danh sách của `office-instances.js` (cửa, cửa sổ, chậu, đồng hồ, kệ, chuồng) có định nghĩa;
  - **vùng chặn:** hợp các ô `#` của món `block: 'mask'` đặt tại vị trí hôm nay (làm tròn xuống ô neo) cộng các
    `blocker` phải **đúng bằng** `BLOCK` trong fixture; phần lệch được in ra theo ô;
  - mỗi phần tử của `IDLE_SPOTS` trong fixture khớp một `spots` của một định nghĩa (cùng `act`, `tile`, `pt` sau khi
    cộng ô neo) hoặc nằm trong danh sách `FREE_SPOTS` viết tay kèm lý do (GĐ5 sẽ dọn);
  - mỗi định nghĩa đặt được có `asset` tồn tại trong `AssetsRegistry`, và mục đó trỏ ngược `def`.
- [ ] **Bước 2:** viết định nghĩa theo nhóm. Bàn: `size [2,2]`, `mask ['##','ss']` (hàng ghế chừa), `seats`, `props`
  (màn hình), `limit 'desk'`, `ground 'both'`. Quầy bếp 7 ô và đảo bếp 4×2 là `layer: 'block'` với `parts`. Lò vi sóng:
  `layer: 'top'`, ghi chú "hai chủ". Đèn thả: `layer: 'ceiling'`. Ghế băng, bàn cà phê, máy game, bi lắc:
  `block: 'none'`; sofa `block: 'mask'` (hàng sau của nó nằm trong `BLOCK` hôm nay). Đá, nấm: `layer: 'low'`. Mọi định
  nghĩa `movable: false`.
- [ ] **Bước 3:** thêm `def` vào các mục `/assets` tương ứng; test PASS.
- [ ] **Bước 4:** `node --test tests/*.test.mjs` xanh; `tools/golden.mjs --check` bằng nhau từng bit (chưa có module
  cảnh nào đổi).
- [ ] **Bước 5:** commit `feat: a catalogue definition for everything on today's island`.

### Task 5: Soát hàm vẽ và đăng ký `ItemPaint`

**Files:**
- Create: `docs/specs/2026-11-20-island-builder-painters.md` (bảng soát), `tests/item-paint.test.mjs`
- Modify: các module đang vẽ món đặt được, **chỉ thêm** lời gọi `ItemPaint.register` bọc hàm sẵn có
  (`web/pantry-kitchen.js`, `web/pantry-lounge.js`, `web/office-decor.js`, `web/island-art*.js`,
  `web/sky-island.js`, `web/office-draw-doghouse.js`…)

**Interfaces:**
- Produces: `ItemPaint.get(id)(K, inst, t, st)` cho mọi định nghĩa đặt được; bảng soát với các cột: id, hàm vẽ
  (file:dòng), kiểu chữ ký (K, PK, IP, SP, M, B theo `2026-11-16-assets-inventory.md` §0), đọc `hash(x,y)`?, đọc ngữ
  cảnh tại ô? (cao độ `PA`, tuyết, mùa, chỉ số đèn, vị trí cây lễ hội, kề nước), có chữ?, `flip` đề xuất, dịch được
  bằng `P'`?.

- [ ] **Bước 1:** lập bảng soát cho mọi định nghĩa của Task 4. Món "đọc ngữ cảnh" ghi rõ ngữ cảnh nào và GĐ1/GĐ2 sẽ
  truyền ô thật ra sao.
- [ ] **Bước 2:** test hỏng trước: `ItemPaint.missing(Catalog.all().filter(placeable).map(id))` rỗng.
- [ ] **Bước 3:** đăng ký từng hàm vẽ. Không đổi thân hàm vẽ nào.
- [ ] **Bước 4:** test vẽ: mỗi định nghĩa vẽ được trên context ghi lệnh ở mọi màu, lật và không lật (với `flip` khác
  `none`), ngày và đêm; số lệnh > 0 và không ném lỗi. Định nghĩa `flip: 'none'` phải có lý do trong bảng soát.
- [ ] **Bước 5:** op-log (Task 2) không đổi; golden bằng nhau từng bit; commit
  `feat: every placeable item has a registered painter; the painter audit`.

### Task 6: Món mới cho các giai đoạn sau

**Files:**
- Create: `web/catalog-build.js` (sàn, tường, cửa, bậc thang), `web/build-art.js` (hình sàn, tường, cửa, cửa sổ, bậc
  thang), `web/assets-cat-build.js`
- Modify: `web/catalog-pantry.js`, `web/catalog-office.js`, `web/assets-cat-office.js` (9 món `catalogueOnly` thành
  đặt được), `web/labels.js` (nhãn mới nếu cần), `web/assets-registry.js` (nhóm `build`)

**Interfaces:**
- Produces: `Catalog.FLOOR_STYLES = ['wood-light','wood-dark','tile','carpet-grey','carpet-blue','concrete']`;
  `Catalog.WALL_STYLES = ['white','brick','wood','glass']`; `Catalog.WALL_KINDS = ['wall','low','planter']`;
  định nghĩa `door.plain`, `door.glass`, `wall.window`, `wall.window-wide`, `stairs`, `table.dining`, `table.pantry`,
  `rug`, `lamp.desk`, `sign.zone`; `BuildArt.floorTile(ctx, P, x, y, style, th)`,
  `BuildArt.wallRun(ctx, P, edge, n, kind, style, th)`, `BuildArt.stairs(ctx, P, edge, th)`.

- [ ] **Bước 1:** `wood-light` phải vẽ ra đúng sàn văn phòng hôm nay và `white` đúng tường hôm nay: test so op-log
  của `BuildArt.floorTile`/`wallRun` với đoạn tương ứng trích từ `office-draw.js` cho một ô và một dải 3 cạnh.
- [ ] **Bước 2:** vẽ 5 kiểu sàn và 3 kiểu tường còn lại, vách thấp, 2 cửa, 2 cửa sổ, bậc thang; mỗi cái một mục
  `/assets` có trục kiểu, hiện ngày/đêm/tuyết.
- [ ] **Bước 3:** bàn ăn, bàn pantry (có `surface`), thảm (`layer: 'flat'`), đèn bàn (`layer: 'top'`, `light`), biển
  tên khu; 9 món `catalogueOnly` nhận định nghĩa đầy đủ.
- [ ] **Bước 4:** trục màu chỉ cho món đã vẽ theo bảng màu: bàn, ghế, sofa, chậu, sàn, tường (spec 12.8). Mỗi trục
  2–4 màu, màu đầu là màu hôm nay.
- [ ] **Bước 5:** test Task 3–5 chạy trên các định nghĩa mới; golden trang chính bằng nhau từng bit; commit
  `feat: floors, walls, doors, stairs and new furniture in the catalogue`.

Hồ nhỏ và núi nhỏ **không** thuộc GĐ0: hình của chúng cần bộ sinh theo mặt nạ của GĐ4b.

### Task 7: Trang `/assets` hiện thông tin đặt, i18n

**Files:**
- Modify: `web/assets-ui.js`, `web/assets-ui-paint.js` (hoặc file mới `web/assets-ui-place.js` nếu sát 700 dòng),
  `web/i18n/{vi,en,ja,ko,zh,es,th}.js`
- Test: `tests/assets-logic.test.mjs`, `tests/i18n.test.mjs`, `tests/text-fit.test.mjs`

- [ ] **Bước 1:** ngăn chi tiết của mỗi mục có `def`: sơ đồ vùng chiếm (lưới hình thoi nhỏ: ô đặc, ô chừa, chỗ agent
  đứng), dòng "Nền", "Đặt lên được", "Lật", "Giới hạn", "Agent dùng". Nhãn lọc "Đặt được".
- [ ] **Bước 2:** khoá `catalog.*` (tên món, nhóm, nền, giới hạn) đủ 7 bảng; test i18n PASS.
- [ ] **Bước 3:** test tràn chữ: tên món dài nhất của mỗi ngôn ngữ vừa ô kho 72 px ở cỡ chữ 10 px (ngân sách này
  GĐ2 dùng lại).
- [ ] **Bước 4:** mở `/assets` trên server thử (cổng riêng, `HOME` tạm), kiểm bằng mắt 5 món: bàn, tủ lạnh, cây,
  toilet, sàn gỗ; console sạch.
- [ ] **Bước 5:** commit `feat: the assets page shows footprint, ground, limits and use of each placeable item`.

### Task 8: Đo, tổng hợp

- [ ] **Bước 1:** `node --test tests/*.test.mjs` hai lần liên tiếp, xanh.
- [ ] **Bước 2:** `tools/golden.mjs --check` với ảnh ghi ở commit gốc của nhánh: 12/12 bằng nhau từng bit.
- [ ] **Bước 3:** `tools/perf-frame.mjs` ba lượt xen kẽ gốc/mới: p50 và số lệnh trong nhiễu (không module cảnh nào
  đổi hành vi).
- [ ] **Bước 4:** `CHANGELOG.md` mục Unreleased; `README.md` nếu trang `/assets` có đoạn mô tả.
- [ ] **Bước 5:** review toàn nhánh (superpowers:requesting-code-review), sửa một vòng, commit.

**Điều kiện xong GĐ0:** mọi thứ trên đảo hôm nay có định nghĩa; vùng chặn và chỗ chơi của kho khớp fixture; mọi món
đặt được có hàm vẽ đăng ký và một dòng trong bảng soát; ba công cụ kiểm chứng (fixture, op-log, golden) chạy ổn định;
trang chính bằng nhau từng bit.
