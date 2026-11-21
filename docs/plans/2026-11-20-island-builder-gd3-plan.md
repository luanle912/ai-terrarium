# Xây Đảo GĐ3: xây văn phòng — kế hoạch triển khai

> **Cho agent thực hiện:** BẮT BUỘC dùng superpowers:subagent-driven-development (khuyến nghị) hoặc
> superpowers:executing-plans để làm theo từng task. Các bước dùng checkbox (`- [ ]`).

**Mục tiêu:** trong chế độ Xây dựng, người dùng kéo để lát sàn (6 kiểu, phẳng mặc định, công tắc nền nâng theo toà),
kẻ lối, quét hoa, xây tường theo cạnh (4 kiểu; tường, vách thấp, bồn cây), đặt cửa, cửa sổ (cả cửa sổ 1 cạnh) và đồ
treo, bậc thang ở cạnh nam/đông; khu tự thành từ tường và được gán project; toilet là khối dời được áp vào mép sàn; nhà
thờ là món thường. Nhiều toà tuỳ ý. Agent vào đúng cửa và ngồi đúng khu theo project. Bộ vẽ vỏ cũ (hộp `W × H` cố định)
bị xoá sau khi bộ vẽ mới qua A/B trên mặc định.

**Kiến trúc:** **3a** (thuần, không UI): `web/build-shell.js` (toà, cao độ, bit cạnh, dải tường có góc/nóc, mép và mặt
nền nâng, bậc thang, cửa, `ground`) và `web/build-zones.js` (khu, khe ≤ 2 cạnh, project) thay `shellOf`/`zoner` trong
`layout-build.js`; lưới đi lại và đồ thị vẽ đọc từ vỏ thay vì hộp `W × H`. **3b**: `ShellPaint` vẽ vỏ từ `built.shell`,
trước tiên song song với bộ vẽ cũ (A/B), rồi thay hẳn: sàn và lối vào ảnh nền (`rev.shell`), màu khu và chữ vẽ đè. **3c**:
lệnh sửa vỏ trong `layout-ops-shell.js`, luật vỏ trong `layout-rules.js`. **3d**: agent theo khu/project và cửa; toilet,
nhà thờ, đồ event dời được. **3e**: công cụ editor (`web/edit-tools.js`), lớp phủ, thanh công cụ. Cảnh vẫn chỉ đổi qua
`adopt(built)`.

**Công nghệ:** ES module thuần, Canvas 2D, React UMD sẵn có (`h()`, `tr()`), `node --test`, `tools/golden.mjs
--tolerance / --ab shell / --ruled`, `tools/perf-frame.mjs`.

**Spec:** `docs/specs/2026-11-20-island-builder-design.md` mục 1, 2, 4.3–4.5, 5.2, 5.4, 5.5, 6, 7, 8, 9, 11, 12, 13;
`…-requirements.md` R§3, R§4, R§6; lộ trình `…-roadmap.md` mục GĐ3.

## Trạng thái (cập nhật 21/11)

- Xong, qua review: Task 1–14 và 14b (thêm). Đang làm: Task 15. Còn: Task 15b (thêm, theo thử tay của PO), Task 16, review
  toàn nhánh và một vòng sửa. PO dặn: xong GĐ3 thì dừng, chưa sang GĐ4a.
- Quyết định đã ghi ở các task: `town()` ≤ 45k lệnh dời sang phần đồ vật (Task 7, 16); tủ treo và neon pantry đứng trên ô
  không cần tường bằng cờ `onCells` (Task 9); phím công cụ Tường là **T** vì W đang kéo camera (Task 13); toilet vắng ở
  `blank` (Task 11).

## Ràng buộc chung

- Mọi ràng buộc ở "Ràng buộc chung" của lộ trình: module `web/` ≤ 700 dòng, dòng ≤ 120 ký tự, `npx --yes
  prettier@3.3.3 --write` trên file `web/` đã sửa, module mới vào đồ thị import của `web/main.js` và/hoặc
  `web/assets-main.js`, chữ qua `tr()` đủ 7 bảng (vi en ja ko zh es th), module thuần (`layout-*`, `build-*`,
  `catalog-*`) không import `office-scene.js`/React/DOM và chạy được trên Node 18 (server nạp bằng `await import()`),
  không push, không đụng cổng 4317, `~/.claude-terrarium`, `~/.claude/sessions`; dừng tiến trình theo PID; công cụ dùng
  `__office.useLayout(doc)`.
- **Hiệu năng là ưu tiên số một (R§1).** Mỗi khung hình (vòng vẽ, bước agent/chó/thú, lớp phủ): không cấp phát theo
  món/agent/ô/dải (không mảng, đối tượng, closure, chuỗi mới trong vòng lặp; dùng lại bộ đệm), không dựng Map/Set, không
  nối chuỗi làm khoá, không `getImageData`/`shadowBlur`/filter/gradient/canvas mới. Mọi thứ suy từ layout tính một lần
  mỗi `Built` hoặc mỗi lệnh đã chốt, không bao giờ theo khung hình hay theo chuột nhúc nhích. Logic: O(ô + món) mỗi lệnh;
  O(n²) chỉ lúc dựng và có chặn (≤ 600 nút). Mỗi task vẽ ghi số lệnh canvas trước/sau trên mặc định và `heavy()` (op-log
  node); tăng trên mặc định phải nêu lý do.
- **Cổng hiệu năng cuối GĐ3** (ba lượt xen kẽ gốc/mới, `tools/perf-frame.mjs`, gốc = đầu nhánh GĐ2): mặc định p50 ≤
  +10%, lệnh canvas **không tăng** (dự kiến giảm vì sàn vào ảnh nền); `heavy()` và `town()` p50 ≤ 9 ms, p95 ≤ 12 ms,
  ≤ 45.000 lệnh; dựng `Built` ≤ 70 ms (`town()`), có `prev` ≤ 20 ms; `BuildShell.make` + `BuildZones.make` ≤ 3 ms
  (`town()`); `LayoutRules.check` ≤ 2 ms mỗi lệnh; `bfs` ≤ 1,5 ms; vẽ lại ảnh nền sau một lệnh sàn ≤ 1,6 lần ảnh nền đảo
  của GĐ2 và chỉ khi chốt; lớp phủ 0 lệnh ngoài chế độ xây.
- **Hình ảnh:** `node tools/golden.mjs --check <base-gd2> --tolerance 2/255,0.1 --ruled tools/fixtures/golden-ruled-gd3.json`
  12/12, `<base-gd2>` ghi ở đầu nhánh GĐ2 (C0). Mọi thay đổi được phép nằm trong `golden-ruled-gd3.json` với `maxPx` riêng
  (C19) và được nêu ở task gây ra nó; `--ab shell` trong dung sai 2/255, 0,1% trên 12 cảnh.
- **Sau mỗi task:** `node --test tests/*.test.mjs` PASS (test thời gian chập chờn: chạy lại riêng file đó); không làm yếu
  khẳng định nào của test cũ (sửa dòng import thì được); fixture `scene-default.json`/`scene-oplog` chỉ ghi lại ở bước nói
  rõ, một commit riêng nêu lý do.
- File sát trần: `dog-logic.js` 699, `island-life.js` 697, `office-draw-people.js` 688, `office.js` 639,
  `office-agents.js` 592, `office-draw-restroom.js` 562 → code mới vào file mới; tại chỗ chỉ sửa dòng đọc.
- **Tên thật sau GĐ2** (dùng đúng các tên này): `Built = { rev: { all, land, shell, items, nav }, frame, island, holiday,
  zones, zoneAt, desks, grid, items: [{ it, def, light }], byId, seats, spots, places: { stand }, critters, props, draw,
  issues, hidden, legacy }`; `LayoutBuild.build(layout, { events, own, prev })`; `BuildOrder.make({ items, walls, segs,
  floors, grid, legacyZ })` → `{ nodes, pos, slot, issues, inBlock, blocks, cap }`, `Node.kind ∈ item | part | wall |
  door | rim | seg`; `NODE_DRAW = { NONE, OWN, WALL, RIM, ENTRY }` (`office-draw-static.js`); `BuildGrid` cờ `PERSON DOG
  BEAR CRITTER FLOOR PAVED WATER`, `grid.canStep(a, b, to)`, `grid.cost(b)`, `grid.start(x, y)`; `LayoutReach.of/ok/seeds`;
  `Issue = { code, cls, id, cells?, key: 'rules.' + code, args? }`; `LayoutOps.{ addItem, moveItems, moveOn, flipItems,
  removeItems, duplicate, setItem, setCritters, reset, clear, OpError, CODES }`; `EditState.init/reduce`,
  `EditPick.{ tileToScreen, screenToTile, raisedOf, pickItem, pickAny, box, pickSlot, slots }`,
  `EditOverlay.create(wrap, { raf, caf })`; `Catalog.FLOOR_STYLES/WALL_STYLES/WALL_KINDS/FLOOR_COLORS/WALL_COLORS`;
  `BuildArt.{ floorTile, wallRun, door, window, stairs, WALL_Z, FLOOR_Z, KIND_Z, WT }`; tài liệu: `zones: [{ cell: [x, y],
  project }]`, tường `{ e, n, k, st, open }`, sàn `{ y, x, n, st, lv }`, đồ treo `{ at, u }`.

## Tên mới chốt ở GĐ3 (mọi task dùng đúng các hình dạng này)

```js
// web/build-shell.js — thuần
BuildShell.make({ layout, items, grid, island }) → Shell
BuildShell.key(layout) → string            // sàn, lối 'tiles' và 'trail', cover: thứ vào ảnh nền → rev.shell
BuildShell.E = { WALL: 1, LOW: 2, PLANTER: 4, DOOR: 8, STAIR: 16 }   // bit theo cạnh
Shell = {
  level: Int8Array, bld: Int16Array, style: Uint8Array, colour: Uint8Array,  // theo grid.idx; -1 / 0 = không sàn
  edgeN: Uint8Array, edgeW: Uint8Array,                                     // bit E của cạnh 'x,y,n' / 'x,y,w'
  buildings: [{ id, cells: Int32Array, box: [x0, y0, x1, y1], lv: 0 | 1 | -1 /* lẫn */, stairs: [id], doors: [id] }],
  strips: [{ key, side, x, y, n, k, st, c, door, cap0, cap1, end1 }],   // cap: 'mitre' | 'flat'; end1: đầu cắt lộ
  rims:  [{ key, side, x, y, n, strip /* chỉ số dải nó cưỡi hoặc -1 */ }],  // mép nền nâng phía sau, đã gộp
  faces: [{ side: 's' | 'e', x, y, n }],                                     // mặt nền nâng phía trước (ảnh nền)
  stairs: [{ id, side: 'east' | 'south', x, y, len, top: [edgeKey] }],       // = legacy STAIRS cộng id, top
  doors: [{ id, d, at, inner: [x, y], outer: [x, y], pt: [x, y], bld }],
  ground(x, y) → px                                                          // thay SkyLogic.groundZ(…, W, H, …)
}
// web/build-zones.js — thuần
BuildZones.make({ shell, grid, desks, seeds /* layout.zones */ }) → { zones: Zone[], zoneAt, cellZone: Int16Array,
  work /* số khu làm việc */, issues }
Zone = { i, bld, cells: Int32Array, x0, y0, x1, y1, desks: [deskId], work, seed: [x, y], label: [x, y],
  runs: Int16Array /* (y, xa, xb) từng dải hàng */, wood /* sàn wood-light */, project: string | null }
// Built thêm: shell, buildings (= shell.buildings), zones (Zone[], khu làm việc trước), entries (Map deskId → chỉ số cửa
// | -1), landing ([x, y] = BuildLand.LANDING[size]); legacy thêm DOORS, GROUND; legacy ZONES = khu làm việc { zx, zy }.
```

## Bàn giao từ GĐ2

| # | Việc | Ở đâu | Task |
|---|---|---|---|
| C0 | Ghi `<base-gd2>` golden và đo nền hiệu năng (mặc định, `heavy()`) ở đầu nhánh GĐ2; ghi vào dòng này | `tools/golden.mjs`, `tools/perf-frame.mjs` | trước Task 1 |
| C1 | B7: đặt cửa tạo cạnh `open: 'door'` cùng lệnh (`LayoutOps` đang từ chối `mount`/`door.*`) | `layout-ops.js` | 8 |
| C2 | B15: cửa sổ 1 cạnh (PO) | `catalog-build.js`, `build-art.js` | 8, 15 |
| C3 | Công cụ sàn, tường, lối, khu | `edit-*` | 13, 14, 15 |
| C4 | `office-draw-walls.js` cứng hộp hôm nay (`W, H, WINDOWS, EXIT, CLOCK`) → `ShellPaint` | `office-draw-walls.js`, `office-draw-floor.js` | 6, 7 |
| C5 | `zoneAt` đọc khu của build (hộp) → khu tổng quát | `layout-build.js` `zoner` | 2 |
| C6 | Toilet xoá được, dời được (`def.fixed` ở GĐ2; các chốt "vắng chỗ" đã có ở reach/rules/build) | `catalog-blocks.js`, `restroom-logic.js` | 11 |
| C7 | Nhà thờ quanh năm là món thường (cần hình không trang trí) | `catalog-blocks.js`, `office-draw-cathedral.js` | 12 |
| C8 | Một hàm vẽ nhà thờ (`edit-thumb.js` đang chép lại) | `edit-thumb.js` | 12 |
| C9 | Nhà thờ của người dùng thiếu `ROAM_OFF` thêm của chó | `event-landmark.js` | 12 |
| C10 | Đồ event dời được → chỗ chơi `gift` không còn cố định ở `TREE_AT` | `event-idle.js`, `build-places.js` | 12 |
| C11 | Xoá trắng: `LayoutOps.clear` giữ phần cố định; `reset(doc, 'blank')` có ở `edit-state.js:276` mà UI chưa gọi → nối khi `blank` lưu được, hoặc xoá | `layout-ops.js`, `edit-ui.js` | 8, 15 |
| C12 | Miễn trừ `fit.overlap` theo chữ ký `LayoutDefault.make()`: xét lại khi sàn/tường dời được | `layout-rules.js` | 9 |
| C13 | Vách ngăn (`partition`) bị loại khỏi `heavy()` (luôn ra `order.inside`) → luật ô đi được trong khối + fixture có vách | `build-order.js`, `heavy-layout.js` | 4, 5 |
| C14 | Luật dang dở theo toà: toà không bậc thang, phòng kín không cửa, toà hai cao độ | `layout-rules.js` | 9 |
| C15 | Người đọc chỉ số bàn trong lúc xây (`drawSleeper` qua `DESKS[a.desk]`, `office-draw-items.js:66` chủ màn hình, `colOwners`) → tra theo `deskId` | các file đó | 10 |
| C16 | Sau `build.conflict` base có thể cũ → hỏi "giữ bản của tôi / lấy bản mới" | `office-build.js`, `edit-ui.js` | 15 |
| C17 | `standGoal` cấp phát chuỗi `'stand:' + ô` mỗi khung cho mỗi agent không bàn → khoá cất trên agent | `office-rebuilt.js` | 10 |
| C18 | Nháp cũ cùng `rev` xếp hàng lại không giới hạn → lùi dần | `office-build.js` | 15 |
| C19 | `--ruled`: `maxPx` theo từng luật | `tools/golden.mjs` | 16 |
| C20 | Test dời pantry ngoài các cặp miễn trừ | `tests/layout-rules.test.mjs` | 9 |
| C21 | Cấp phát theo dải trong `drawRim`/`wallPieces` (`ShellPaint` thay) | `office-draw-walls.js` | 7 |
| C22 | Kiểm lớp `low` của món vẽ trực tiếp | `office-draw-static.js` | 7 |
| C23 | Test đường dự phòng của hình dán khi ảnh nền chưa có | `sky-render.js` | 7 |
| C24 | Đồng hồ vẽ qua `Painted.scene()` thay cho `drawOfficeClock` gọi thẳng trong tường | `office-draw-fixtures.js` | 6 |
| C25 | `EditPick.box` chỉ lấy nút đầu của món | `edit-pick.js` | 4 |
| C26 | Lớp phủ dùng chung màu hổ phách/xám cho hai nghĩa | `edit-overlay.js` | 14 |
| C27 | Thứ tự nhặt món chủ của khối (bồn/quầy trong khối) | `edit-pick.js` | 13 |
| C28 | Ma trận thứ tự chỗ chơi còn hở | `tests/agents-rebuilt.test.mjs` | 11 |
| C29 | Test chỗ tương đối của khối theo hình chữ nhật của `built` | `tests/build-spots*.test.mjs` | 11 |

Các dòng của bàn giao thuộc Hub, GĐ4a, GĐ5: ở mục "Đẩy sang giai đoạn sau" cuối tài liệu.

---

## Nửa 3a — vỏ là dữ liệu (không UI)

### Task 1: `build-shell.js` — toà, cao độ, cạnh, dải tường, mép, bậc thang, cửa

**Files:** Create `web/build-shell.js`, `tests/build-shell.test.mjs`, `tests/fixtures/shell-shapes.mjs` (tài liệu nhỏ:
`L`, `U`, `two` (hai toà), `gap2`, `gap3`, `ring` (phòng kín không cửa)); Modify `web/layout-build.js` (gọi `make`,
`rev.shell` theo `key`, thôi issue `floors.office`, `door.missing`, `stairs.anchor`), `web/build-land.js` (`LANDING`, bỏ
`floorsOf`'s kiểm 27 × 14), `web/layout-schema.js` (`c` tuỳ chọn cho sàn và tường: chỉ số màu nguyên ≥ 0)

**Interfaces:** Produces `Shell` (khung trên). `BuildLand.LANDING = { m: [-1, 7] }`: điểm vào đảo khi không có cửa (GĐ5
thay bằng bến thuyền). `built.shell`, `built.buildings`; `rev.shell` = số của `BuildShell.key(layout)` (như `LANDS`: cùng
khoá, cùng số; tường và đồ treo **không** vào khoá vì chúng là nút vẽ, không vào ảnh nền). Legacy `STAIRS` = `shell.stairs`
bỏ `id, top` (cùng hình dạng hôm nay), `DOORS = shell.doors`, `DOOR` = cửa `door.exit` nếu có, không thì cửa đầu tiên, không
có cửa nào thì `{ tile: LANDING, pt: LANDING + 0,5 }`; `W, H` = hộp từ gốc toạ độ của toà chứa `DOOR.tile` (chỉ cho người
đọc chưa chuyển, Task 7 liệt kê), 0 khi không có toà.

**Thuật toán (chốt ở đây):**
1. **Ô.** Mỗi dải sàn ghi `level`, `style` (chỉ số `FLOOR_STYLES` + 1), `colour`. Toà = thành phần liên thông 4 hướng của
   ô sàn, **bỏ qua tường và cao độ**; id `'b' + thứ tự` theo ô đầu `(y, x)`. `lv` của toà: chung thì 0/1, lẫn thì −1.
2. **Cạnh.** Mỗi cạnh của dải tường: bit `WALL` (`k: 'wall'`), `LOW`, `PLANTER`; `open: 'door'` thêm `DOOR`. Cạnh trên
   của mỗi bậc thang (`top`): `STAIR` (unflipped ở `(x, y)`: `x,y,w` và `x,y+1,w`; flipped: `x,y,n` và `x+1,y,n`).
3. **Dải tường** (chỉ `k: 'wall'`; `low`/`planter` vẫn là nút `seg` như GĐ2): cắt ở mọi điểm một dải khác loại cạnh bắt
   đầu/kết thúc/đi qua, ở chỗ đổi `st`/`c`, và quanh mỗi cạnh cửa (cửa là dải `door: true`, `n = 1`). **Góc và nóc:**
   tại điểm góc nơi một dải `n` và một dải `w` gặp nhau ở đầu `(x, y)` của cả hai, ô góc `[−WT, 0]²` thuộc dải `n`
   (`cap0 = 'mitre'`, nóc bắt đầu từ `−WT`), dải `w` bắt đầu ở 0 (`cap0 = 'flat'`); đầu không gặp gì: `'flat'`. **Đầu cắt
   lộ** (`end1`): đầu `+x` của dải `n`/đầu `+y` của dải `w` được vẽ mặt cắt khi điểm đó không có dải cùng loại đi tiếp và
   không có dải vuông góc đi qua hay bắt đầu ở đó; đầu `−x`/`−y` quay lưng người xem, không vẽ. Ngã ba chữ T: dải chạm vào
   mặt dải kia bắt đầu ở mặt đó (0), không mitre.
4. **Mép (rim):** cạnh `n`/`w` của ô `lv 1` mà ô phía sau thấp hơn (không sàn hoặc `lv 0`); gộp thành dải theo đường,
   cắt ở ranh giới dải tường, `strip` = dải tường trùng cạnh hoặc −1. **Mặt (face):** cạnh nam/đông của ô `lv 1` mà ô phía
   trước thấp hơn, gộp dải (vẽ vào ảnh nền, Task 7).
5. **Cửa:** món `door.*` trên cạnh `at`; `inner` = ô có sàn trong hai ô hai bên cạnh (cả hai có sàn: ô `+y`/`+x`),
   `outer` = ô kia, `pt` = `outer` lệch 0,1 ô về phía cạnh (hôm nay: `[-0.9, 7]`), `bld` = toà của `inner`.
6. **`ground(x, y)`:** ô sàn → `8 · lv`; trong tầm `STAIR_RUN` ra ngoài từ cạnh `top` của một bậc thang → dốc như
   `groundZ` hôm nay; sàn toilet → cao độ của toà nó áp vào (Task 11; mặc định 8); còn lại 0. Tra bảng `Int8Array` theo ô
   cộng một vòng trên `stairs` (≤ 4 bậc thang mỗi toà), không cấp phát.

- [ ] **Bước 1:** test hỏng trước (`build-shell.test.mjs`), mặc định: 1 toà, `lv 1`, `box [0, 0, 27, 14]`; `strips` đúng 4:
  `0,0,n` n27 `cap0 'mitre'` `end1 true`, `0,0,w` n7 `cap0 'flat'`, cửa `0,7,w` `door true`, `0,8,w` n6 `end1 true`;
  `rims` 4 dải cưỡi 4 dải tường, tổng 41 cạnh; `faces` `{ s, 0, 14, 27 }`, `{ e, 27, 0, 14 }`; `stairs` (bỏ `id, top`)
  `deepEqual` `STAIRS` của fixture; `doors[0]` `{ inner: [0, 7], outer: [-1, 7], pt: [-0.9, 7] }`; `ground(x, y)` bằng
  `SkyLogic.groundZ(x, y, 27, 14, STAIRS, 8)` trên lưới bước 0,25 phủ hộp đảo.
- [ ] **Bước 2:** test hình (`shell-shapes.mjs`): `L` (sàn `[0, 0, 8, 4] ∪ [0, 4, 4, 8]`, tường bao) → 1 toà, 6 dải tường,
  góc lõm `(4, 4)` không mitre, đúng 2 `end1`; `U` → 1 toà, 8 dải; `two` → 2 toà, id theo `(y, x)`; dải `lv 0` → 0 rim,
  0 face; toà `lv` lẫn → `lv −1`. `rev.shell` giữ nguyên khi chỉ tường hay món đổi, đổi khi một ô sàn, lối hay hoa đổi.
- [ ] **Bước 3:** cài đặt (< 400 dòng), gắn vào `build`; `make` ≤ 1 ms mặc định (trung vị 9). `LayoutDefault.blank('m')`
  dựng không issue nào ngoài `scenery.*` (Task 8 bỏ nốt). Op-log mặc định không đổi. Commit
  `feat: the shell as data: buildings, levels, wall strips with corners, rims, stairs and doors`.

### Task 2: `build-zones.js` — khu, khe, project

**Files:** Create `web/build-zones.js`, `tests/build-zones.test.mjs`; Modify `web/layout-build.js` (xoá `shellOf`'s phần
khu và `zoner`; `built.zones`, `built.zoneAt` từ `BuildZones`), `web/office-scene.js` (`zoneAt` đọc `cellZone`)

**Interfaces:** Produces `BuildZones.make` → `Zone[]` (khung trên). `built.zoneAt(x, y)` = chỉ số khu, −1 ngoài sàn;
legacy `ZONES` = khu làm việc `{ zx: x0, zy: y0 }` theo thứ tự `(y0, x0)`; legacy `zoneAt` (người đọc cũ tới Task 7) = chỉ
số khu làm việc, `ZONES.length` cho ô của khu không bàn có sàn không phải `wood-light` (pantry hôm nay), −1 còn lại — trên
mặc định bằng `zoner` hôm nay ở mọi ô. `PANTRY_ZONE` giữ tới Task 7 rồi xoá cùng người đọc của nó. Legacy `SEGS` (cạnh
`low`/`planter`, `zi` = khu làm việc ở một bên như hôm nay, bồn cây `zi = ZONES.length`) và `EDGE` phát từ `shell` + khu,
cùng thứ tự hôm nay. `BuildZones.assign(zones, seeds) → Zone[]`: bản sao nông với `project` gắn lại, không loang lại (cho
`carryZones`, Task 8).

**Thuật toán (chốt ở đây):**
1. **Cạnh kín:** cạnh có bit `WALL | LOW | PLANTER | DOOR` (cửa vẫn là ranh giới khu). **Khe:** duyệt từng đường (mỗi
   `y` cho cạnh `n`, mỗi `x` cho cạnh `w`) theo thứ tự; một dải tối đa các cạnh không kín nằm giữa hai cạnh kín **trên cùng
   đường** mà dài ≤ 2 thì cũng kín (`GAP`, giữ trong một `Uint8Array` riêng của khu, không vào `shell`). Mép sàn không phải
   đầu tường: khe giữa đầu tường và mép sàn không tính.
2. **Khu:** loang 4 hướng trên ô sàn cùng toà qua cạnh không kín và không `GAP`, ô hạt theo `(y, x)`. Khu có ô ngồi của ít
   nhất một bàn là khu làm việc (`work`, `desks` theo thứ tự `built.desks`). Thứ tự: khu làm việc theo `(y0, x0)`, rồi khu
   khác theo ô đầu. `runs` gộp từng hàng; `label` = `[x0 + ⌊w/2⌋ − 0.88, y0 + h/2]` của hộp bao (mặc định: đúng `zx + 3.12,
   zy + 3`), không nằm trong khu thì ô của khu gần nhất (Manhattan, hoà `(y, x)`).
3. **Project:** mỗi `seeds[j] = { cell, project }`: khu chứa `cell` là khu làm việc → `project` (hạt đầu thắng); không thì
   issue `{ code: 'zone.seed', id: null, cells: [cell] }` (Task 9 xếp `warn`).

- [ ] **Bước 1:** test hỏng trước: mặc định → 4 khu làm việc, ô của mỗi khu đúng hộp 8 × 6 của `ZONES` hôm nay, `label`
  của khu 0 `[3.12, 3]`; legacy `zoneAt` bằng `zoner` hôm nay ở mọi ô của hộp đảo; `gap2` (phòng 6 × 4, khe 2 cạnh ở tường
  nam) → phòng là 1 khu riêng; `gap3` → phòng nhập với ngoài; cửa ở khe → kín; `L` không vách → 1 khu; hai hạt cùng khu
  → hạt đầu thắng, một `zone.seed`; hạt ở hành lang → `zone.seed`, không project.
- [ ] **Bước 2:** cài đặt (< 250 dòng); `make` ≤ 1 ms mặc định. Op-log mặc định không đổi. Commit
  `feat: zones from any walls, gaps of two edges closed, a project per zone`.

### Task 3: Lưới đi lại và `ground` từ vỏ

**Files:** Create `tests/nav-shell.test.mjs`, `tests/fixtures/nav-gd2.json` (ghi ở đầu nhánh GĐ2: `canStep` theo cặp,
`cost`, `start` theo ô của mặc định, dạng bitset base64); Modify `web/build-grid.js` (`walk`, `nav`), `web/layout-build.js`,
`web/office-scene.js` (`PA` dùng `GROUND`), `web/restroom-logic.js` (`step` nhận `isFloor` thay `inside`), `web/sky-logic.js`
(`groundZ` chỉ còn cho test so sánh)

**Interfaces:** `BuildGrid.nav(grid, L, shell)`. Một bước `a → b` qua cạnh `E`: (1) `E` có `WALL | LOW | PLANTER` không
`DOOR` → không; (2) cùng cao độ → được (luật toilet và `EDGE` của góc hút thuốc giữ như cũ); (3) khác cao độ → được khi và
chỉ khi `E` có `STAIR`. `cost`: ô `FLOOR`, `PAVED`, sàn toilet, lối vườn → 1, còn lại `GRASS`. `grid.start(x, y)`: ô đứng
được → chính nó; ô `outer` của một cửa → `inner` của cửa đó; còn lại → ô đứng được gần nhất (loang ≤ 3 vòng, bảng `Int32Array`
tính một lần mỗi `nav`, hoà `(y, x)`). `GROUND(x, y)` = `shell.ground`.

- [ ] **Bước 1:** test hỏng trước, mặc định so `nav-gd2.json`: `canStep(a, b)` và `canStep(a, b, b)` bằng nhau ở mọi cặp
  ô kề của hộp đảo (≈ 8.000), `cost` bằng nhau ở mọi ô; `start` bằng nhau ở mọi ô **trừ** tập `D` = ô cỏ có `y < 0` hoặc
  (`x < 0` và `y < 14`) (hôm nay kẹp vào văn phòng — đổi có chủ ý, ghi vào README; Task 7 đưa vào luật golden); 500 lộ trình có
  hạt giống từ chỗ thật (bàn, chỗ chơi, cửa, bậc thang) bằng nhau nguyên vẹn.
- [ ] **Bước 2:** hình: `L` nâng có bậc thang nam → mọi ô sàn tới được từ `LANDING`; bỏ bậc thang → không ô nào; `two`
  phẳng không tường → đi thẳng từ cỏ; tường quây kín có cửa ở toà phẳng → chỉ vào qua cửa; cửa trên toà nâng không bậc →
  không đi qua (agent xuất hiện ở cửa như hôm nay, Task 10).
- [ ] **Bước 3:** `bfs` lộ trình dài nhất ≤ 1,5 ms trên mặc định và `L` (`tests/bfs-time.test.mjs` thêm `L`). Commit
  `feat: people walk the shell: walls, levels, stairs and doors on any edge`.

### Task 4: Đồ thị vẽ từ vỏ; luật ô đi được trong khối

**Files:** Modify `web/build-order.js`, `web/build-order-nodes.js` (`wallNodes` đọc `shell.strips`, `rimNodes` đọc
`shell.rims`), `web/catalog-office.js` (`partition.holes = 'front'`), `web/catalog.js` (`problems()` kiểm `holes`),
`web/edit-pick.js` (`box` hợp mọi phần, C25), `tests/build-order.test.mjs`, `tests/edit-pick.test.mjs`

**Interfaces:** `BuildOrder.make({ items, shell, segs, grid, legacyZ })` (`walls`, `floors` thay bằng `shell`). Nút `wall`/
`door` = một dải `shell.strips`, `ref` = dải. Nút `rim` = một dải `shell.rims` (gộp: mặc định 4 nút thay 41), con của nút
tường `strip` hoặc gốc. **Luật ô đi được trong khối (chốt ở đây):** món có mặt nạ không chữ nhật (có `.`) thành một nút
`part` cho mỗi hình chữ nhật của phủ tham lam (dải hàng các ô không `.`, gộp dọc khi cùng `[x0, x1)`); món vẽ một lần ở
**phần đầu tiên** trong thứ tự, các phần sau chỉ ràng buộc thứ tự. Ô `.` trong hộp bao được đi (`PERSON`) chỉ khi định
nghĩa khai `holes: 'front'`, nghĩa là mọi ô `.` nằm trước (`behind(phần, ô)`) mọi phần có cột màn hình chồng nó —
`Catalog.problems()` kiểm điều này theo mặt nạ, cả hai chiều lật; không khai thì ô `.` bị chặn (`PERSON` tắt).

- [ ] **Bước 1:** test hỏng trước: `partition` ở `(12, 10)` giữa sàn trống → 0 `order.inside`, ô `(12, 11)`, `(13, 11)` đi
  được, `slot` của chúng > `pos` phần đầu của vách; lật → cùng kết quả; một định nghĩa giả mặt nạ `['#..', '###']` khai
  `holes: 'front'` → `problems()` báo; test tính chất 2.000 layout (thêm `L`, `U`, `two` với tường ngẫu nhiên trên cạnh
  trong và vách ngẫu nhiên): 0 vòng, mọi cặp `behind` đúng thứ tự, 5.000 điểm nhân vật không vi phạm; `pickItem` ở giữa
  phần thứ hai của vách → id vách; `EditPick.box` trả hộp hợp hai phần.
- [ ] **Bước 2:** mặc định: tập id nút giống GĐ2 trừ 41 → 4 rim; op-log 6 cảnh × 0/16 agent **không đổi** (rim gộp chỉ đổi
  số nút, không đổi lệnh vẽ: `S.run` đã vẽ theo dải). `make` ≤ 2 ms mặc định, ≤ 10 ms `town()` (Task 5). Commit
  `feat: the draw graph reads the shell; non-rectangular pieces are parts, walkable holes only in front`.

### Task 5: Fixture `town()` (bốn toà bốn góc) và vách trong `heavy()`

**Files:** Create `tools/fixtures/town-layout.js`, `tools/fixtures/town-eval.js`, `tests/town-layout.test.mjs`; Modify
`tools/fixtures/heavy-layout.js` (thêm 8 `partition` trên sàn văn phòng, C13), `tests/heavy-layout.test.mjs`

**Interfaces:** `town() → Layout` (thuần, hạt cố định, cỡ `'m'`), dựng từ `LayoutDefault.blank('m')`:
- **A (bắc, nền nâng):** sàn `[14, −9, 30, −1)` `wood-light` `lv 1`, tường bao trắng, hai khu làm việc 8 bàn mỗi khu tách
  bằng vách kính có khe 2 cạnh, cửa kính trên tường nam, bậc thang flipped ở `(18, −1)` (cạnh tường ở đó để trống), 2 cửa
  sổ rộng, 1 cửa sổ nhỏ, đồng hồ.
- **B (đông, chữ L, phẳng):** `[34, −1, 40, 3) ∪ [34, 3, 37, 9)` `carpet-blue`, tường gạch, 8 bàn, 1 cửa gỗ.
- **C (tây nam, chữ U, nền nâng):** `[2, 15, 12, 21)` trừ `[5, 15, 9, 18)`, `concrete`, tường gỗ, 8 bàn, bậc thang đông,
  1 cửa.
- **D (đông nam, phẳng):** pantry `[12, 15, 22, 22)` `tile`, đủ đồ pantry mặc định, toilet ở `(22, 15)` áp mép đông,
  vách thấp và bồn cây.
- Thêm như `heavy()` cho tới giới hạn: 400 món, `desk` 32, `plant` 120, `lamp` 20, `kennel` 3, 8 `partition`, lối `tiles`
  nối bốn toà, `zones` gán 3 project. `town-eval.js`: `__office.useLayout(town())`, 32 agent mô phỏng.

- [ ] **Bước 1:** test hỏng trước: `LayoutSchema.clean(town()).ok`; < 40 KB; `build(town()).buildings.length === 4`,
  A và C `lv 1`, B và D `lv 0`; khu làm việc 5 (A 2, B 1, C 1, D 0 → pantry), 3 có project; `heavy()` có 8 vách, 0 issue
  dựng. (Task 9 thêm: `LayoutRules.check` cả hai ra 0 `reject`/`pending`, mọi chỗ ngồi tới được.) Ô nào trên không qua
  `floor.margin`/`fit.island` thì dời cả toà theo ô nguyên và ghi toạ độ mới vào header của fixture.
- [ ] **Bước 2:** đo nền `heavy()` mới và `town()` (cái sau chạy được từ Task 7) vào `tools/README.md`. Commit
  `test: a town of four buildings at every limit; partitions in the heavy layout`.

**Điều kiện xong 3a:** mặc định: op-log, `nav`, `STAIRS`, `DOOR`, legacy `zoneAt` không đổi; `L`, `U`, `two`, `town()` dựng
không issue; vách đặt được giữa phòng.

---

## Nửa 3b — vẽ vỏ

### Task 6: `ShellPaint` A — vẽ vỏ từ `built.shell`, song song bộ cũ

**Files:** Create `web/shell-paint.js` (dải tường, đồ treo theo dải, tuyết, đèn và dây trang trí theo dải),
`web/shell-paint-floor.js` (sàn sống như hôm nay: ô, màu khu, chữ, bóng chân tường, thảm cửa, ánh cửa sổ), `tests/shell-
ab.test.mjs`, `tests/fixtures/shell-ab-diff.json`; Modify `web/catalog-build.js` (`wall.ledges`, `wall.books`,
`floor.aisle`, `floor.word`; `mount: [z0, z1]` cho mọi món treo), `web/layout-default.js` (ghi các món đó; sàn pantry
`tile` (y < 9) và `wood-dark` (y ≥ 9)), `web/build-art.js` (`tile`, `wood-dark` với `c` vắng = hình pantry hôm nay),
`web/office-draw-fixtures.js` (đồng hồ qua `Painted.scene()`, C24), `web/office-draw-walk.js` (chọn bộ vẽ theo cờ),
`web/office-draw-xmas.js`/`office-decor.js` (`xmasWallLights`, `dressWalls` nhận dải), `tools/golden.mjs` (`--ab shell`),
`tests/build-art.test.mjs`

**Interfaces:**
- `ShellPaint.strip(G, s, o)`: một dải `shell.strips` theo thứ tự hôm nay — mặt, viền trên, chân, nóc (theo `cap0`), mặt
  cắt (`end1`), tuyết, đèn Giáng sinh, rồi đồ treo trên dải theo `MOUNT_ORDER = ['wall.window', 'wall.window-wide',
  'wall.window-small', 'usage-board', 'wall.ledges', 'wall.books', 'clock', 'wall.decor']`, rồi dây trang trí, rồi `door.*`.
  Kiểu `wall`/`white`/`c` vắng = đường vẽ tường ngoài hôm nay tổng quát theo dải; kiểu khác = `BuildArt.wallRun`. `o =
  { band: [c0, c1], hide }`.
- `ShellPaint.floor(G, built, box)`: thay `drawFloor` gọi-cho-gọi: ô theo kiểu; ô khu làm việc có chủ → trộn màu project
  0,34 (đêm 0,3); khu làm việc trống → đen 0,24 + `EMPTY`; ô không thuộc khu làm việc kiểu `wood-light` → đen 0,14 (hành lang
  hôm nay); kiểu khác (pantry) không trộn; chữ tên khu ở `zone.label`; bóng chân tường theo dải (mitre ở góc); thảm và ánh
  sáng theo từng cửa/cửa sổ trên tường `n`.
- **Mảnh cố định của hai bức tường hôm nay thành món** (để không còn gì cứng): `wall.ledges` (hai gờ kính z 18, `'0,1,w'`
  u 0,3, 3 cạnh), `wall.books` (hàng sách z 20–31, `'0,9,w'` u 0,6, 3 cạnh), `floor.aisle` (vạch đứt và thảm đỏ `floor.corridor`
  dọc lối: ba món ở `x 9,5`, `y 7`, `x 19,5` của mặc định), `floor.word` (chữ `PANTRY` ở `(21,3, 13,2)`). Khi cờ là `'old'`
  các hàm vẽ của chúng không vẽ gì (bộ cũ đã vẽ).
- `office.shellPaint = 'old' | 'new'` (mặc định `'old'` ở task này); `__office.shellAB(which)` khi `?debug`;
  `node tools/golden.mjs --ab shell --tolerance 2/255,0.1`: vẽ 12 cảnh bằng hai bộ, so `getImageData`.

- [ ] **Bước 1:** test hỏng trước (`shell-ab.test.mjs`, node, context ghi lệnh như `scene-oplog`): 6 cảnh × 0 và 16 agent,
  op-log với `'new'` **bằng từng lệnh** op-log với `'old'`; mỗi chỗ khác phải có trong `shell-ab-diff.json` (dải, lý do,
  ảnh đã xem) — mục tiêu rỗng. `build-art.test.mjs`: `tile`/`wood-dark` `c` vắng bằng nhánh pantry của `drawFloor` gọi-cho-gọi.
- [ ] **Bước 2:** cài đặt; `--ab shell` 12/12 trong dung sai; golden với `'old'` không đổi so `<base-gd2>`. Ghi số lệnh hai
  bộ trên mặc định và `heavy()`. Commit `feat: ShellPaint draws walls and floors from the shell, side by side with today's`.

### Task 7: `ShellPaint` B — thay bộ cũ; sàn và lối vào ảnh nền

**Files:** Create `web/shell-paint-bake.js` (sàn, lối `tiles`, mặt nền nâng vào ảnh nền), `tests/shell-paint.test.mjs`,
`tools/fixtures/golden-ruled-gd3.json`; Delete `web/office-draw-walls.js` (`wallPieces`, `drawRim`, `drawWallEnds`),
`web/office-draw-floor.js`, đoạn mặt nền nâng `office-draw.js:244-256`, `snowOnWall` theo `W, H` của
`office-draw-winter.js`, `drawOfficeStairs` theo `W, H` (bậc thang vẽ bằng hàm vẽ của món `stairs` = `BuildArt.stairs`);
Modify `web/sky-render.js` (khoá ảnh nền thêm `rev.shell`), `web/office-draw-static.js` (`NODE_DRAW.WALL` →
`ShellPaint.strip`, `RIM` → `ShellPaint.rim`), `web/office-draw.js`, `web/office-instances.js` (`WALLS` từ
`shell.strips`), `web/build-art.js` (`pathTile`, `Catalog.PATH_STYLES`), `web/catalog.js`, mọi người đọc `W, H`, `PANTRY_ZONE`
còn lại, `tests/move-kinds.mjs`

**Interfaces:**
- `ShellPaint.bake(ctx, P, built, th, look, df, snow)`: trong lượt vẽ ảnh nền đảo, sau đất: ô sàn theo kiểu và màu (ánh
  sáng theo bậc 1/10 như cỏ), lối `tiles` (`BuildArt.pathTile`, `PATH_STYLES = ['stone', 'gravel', 'wood']` — đề xuất),
  mặt nền nâng (`shell.faces`) và bóng của nó. Không màu khu, không chữ.
- `ShellPaint.overlay(G, built, own, depts, box)`: mỗi khung, lượt phẳng: mỗi khu một lần tô theo `zone.runs` (một đa giác
  mỗi dải hàng; màu project / đen 0,24 / đen 0,14 hành lang), chữ tên khu, `EMPTY`, bóng chân tường, thảm cửa, ánh cửa sổ.
  `box` khác null: chỉ phần chạm hộp (cho rim).
- `ShellPaint.rim(G, r)`: dán lại vùng ảnh nền của các ô ngay trước dải rim (`drawImage` theo hình chữ nhật nguồn, cắt theo
  đa giác các ô; đa giác dựng một lần mỗi `Built`), rồi `overlay(…, box)`. Không cấp phát (C21).
- `view.hideWalls` (chỉ trong chế độ xây): `strip` vẽ vệt chân 4 px; đồ treo, cửa vẫn vẽ.
- Người đọc `W, H` chuyển: `office-instances.js` (`WALLS` = dải `k 'wall'`, nhãn `outer`), `office-draw-restroom.js:114`
  (dốc bậc thang từ `shell.stairs`), `assets-*` (hộp toà đầu). Còn giữ `W, H` legacy, ghi trong header `office-scene.js`:
  `SeasonIsland.holidayTrees(ISLAND, W, H, …)`, `EventLandmark.site(ISLAND, { W, H })` (chỉ mặc định dùng).

- [ ] **Bước 1:** test hỏng trước (`shell-paint.test.mjs`): (a) 600 khung liên tiếp của `heavy()` và `town()`: `ShellPaint`
  không tạo mảng/đối tượng/closure (đếm bằng bẫy `Array`/`Object` như test cấp phát GĐ2), không `getImageData`; (b) lệnh
  canvas mỗi khung mặc định **giảm** so GĐ2 (ghi số); (c) dời-thử vỏ: cả văn phòng mặc định (sàn, tường, đồ treo, món trên
  sàn) dời `(+2, +1)` → lệnh vẽ của các nút tường/rim/món bằng bản gốc dịch `(+16, +24)` px; (d) đổi một dải tường không
  vẽ lại ảnh nền, đổi một ô sàn vẽ lại đúng 1 lần; 30 bước kéo sàn → 0 lần vẽ lại; (e) C22: món `low` trong ảnh nền còn
  đúng khi sàn vào ảnh nền; C23: ảnh nền chưa có → `rim` không vẽ gì, không ném.
- [ ] **Bước 2:** xoá bộ cũ và cờ; `scene-oplog` băm ghi lại **một lần**, commit riêng nêu lý do. Golden 12/12 so
  `<base-gd2>` với `golden-ruled-gd3.json`: (1) sàn lúc chạng vạng đổi theo bậc 1/10 (spec 4.3); (2) màu khu là lớp đè
  (sai số làm tròn ≤ 1/255); (3) `start` ngoài tập `D` của Task 3 ở cảnh 16 agent — mỗi luật một `maxPx`. Commit
  `refactor: ShellPaint is the only shell painter; floors and paths are baked by rev.shell`.

**Điều kiện xong 3b:** `office-draw-walls.js`, `office-draw-floor.js` đã xoá; `grep -n "\bW\b.*office-scene"` chỉ còn hai
người đọc đã ghi; golden trong dung sai với các luật đã nêu; lệnh canvas mặc định giảm.

---

## Nửa 3c — sửa và luật

### Task 8: `layout-ops-shell.js` — lệnh sửa vỏ; cửa cùng lỗ trong một lệnh

**Files:** Create `web/layout-ops-shell.js`, `web/layout-runs.js` (chuẩn hoá dải), `tests/layout-ops-shell.test.mjs`;
Modify `web/layout-ops.js` (gộp vào `LayoutOps`; bỏ mã `mount`; `removeItems` cửa/đồ treo; xoá `clear`, C11),
`web/layout-default.js` (`blank` giữ các món cảnh lớn của đất cho tới GĐ4b nên lưu được), `web/catalog-build.js`
(`wall.window-small` 1 cạnh, C2; `movable: true` cho cửa, cửa sổ, đồ treo, `stairs`, `partition`, `sign.zone`),
`web/build-art.js` (đăng ký hàm vẽ `wall.window-small` = `window(…, 1, …)`), `tests/layout-ops.test.mjs`

**Interfaces** (thuần, trả tài liệu mới chia sẻ cấu trúc; hình chữ nhật nửa mở `[x0, y0, x1, y1]`):
- `LayoutRuns.cells(floors) → Map<'x,y', { st, c, lv }>`, `LayoutRuns.floors(map) → runs` (theo `(y, x)`, gộp ô kề cùng
  `st, c, lv`); `LayoutRuns.edges(walls) → Map<edgeKey, { k, st, c, open }>`, `LayoutRuns.walls(map)` (gộp cạnh liên tiếp
  cùng thuộc tính; cạnh cửa luôn là dải `n = 1`). Mọi lệnh vỏ đi qua chuẩn hoá này → cùng hình thì cùng tài liệu.
- `paintFloor(doc, rect, { st, c = 0, lv = null })`: `lv null` = cao độ của toà đầu tiên mà hình chữ nhật chạm, không thì
  0. `eraseFloor(doc, rect)`. `setLevel(doc, [x, y], lv)`: mọi dải của toà chứa ô.
- `paintPath(doc, rect, { st })` (dải `tiles` id mới), `erasePath(doc, rect)`, `removePath(doc, id)` (cả `trail`),
  `paintCover(doc, rect, k | null)`.
- `drawWall(doc, e, n, { k, st, c = 0 })`: thay thuộc tính các cạnh đó; gặp cạnh cửa → `OpError('edge.door')`.
  `eraseWall(doc, e, n)`: xoá cạnh, cùng cửa và đồ treo trên chúng.
- `addMount(doc, { d, at, u = 0 }) → { doc, id }` (không phải cửa); `addDoor(doc, { d, at }) → { doc, id }`: **một lệnh**
  tách dải tường chứa `at` thành `[trước][at, n 1, open: 'door'][sau]` và thêm món cửa; `at` không có tường `k 'wall'` →
  `OpError('door.wall')`. `moveMount(doc, id, at)`: cửa = gỡ + đặt trong một tài liệu; `u` về 0 (spec 2). `removeItems`
  một cửa: cạnh của nó thành tường thường, gộp với hai bên cùng `k, st, c`.
- `setZone(doc, [x, y], project | null)`; `carryZones(doc, before, after)` (`before/after`: `built.zones` trước/sau lệnh).
  **Thuật toán:** với mỗi khu cũ `Z` có project, khu mới `Z'` có `|Z ∩ Z'|` lớn nhất (hoà: `Z'.i` nhỏ) nhận project nếu
  `Z'` là khu làm việc và chưa nhận project từ khu cũ khác với giao lớn hơn; hạt ghi lại là ô hạt cũ nếu còn trong `Z'`,
  không thì `Z'.seed`; khu cũ không ai nhận → bỏ gán. Không dựng lại: trang gọi `BuildZones.assign(zones, doc.zones)` để
  gắn lại `project` trên `built.zones`.
- `reset(doc, 'blank')` lưu được (0 issue `reject`/`pending`); `clear` và hành động `reset { how: 'clear' }` xoá.
- `OpError` mã mới: `edge.door`, `door.wall`, `mount.wall`, `rect`, `zone.cell`.

- [ ] **Bước 1:** test hỏng trước: mỗi lệnh ra tài liệu qua `LayoutSchema.clean`, tài liệu cũ `deepEqual` trước/sau;
  `paintFloor` hai lần cùng hình → cùng tài liệu; lát rồi xoá cùng hình → `floors` như ban đầu; `addDoor` lên `'0,3,w'` của
  mặc định → `clean` ok, đúng 1 dải `open`, `build` không issue; `removeItems([cửa])` → `walls` bằng trước khi đặt; `moveMount`
  cửa `0,7,w` → `0,10,w` rồi về → `walls` và `items` bằng ban đầu; `addDoor` trên cạnh không tường → `door.wall`; tách phòng
  có project bằng một vách → nửa giao nhiều hơn giữ project; nhập hai phòng → project của phòng giao nhiều hơn;
  `wall.window-small` đặt trên 1 cạnh; `reset(doc, 'blank')` → `LayoutRules.check` 0 `reject`/`pending`.
- [ ] **Bước 2:** cài đặt (`layout-ops-shell.js` < 450 dòng). Commit `feat: pure edits of floors, paths, walls, doors and
  zones; a door and its opening in one edit`.

### Task 9: Luật vỏ trong `layout-rules.js`

**Files:** Create `web/layout-rules-shell.js` (luật vỏ, gọi từ `check`/`fits`), `tests/layout-rules-shell.test.mjs`; Modify
`web/layout-rules.js` (`RULES`, miễn trừ chồng, C12), `web/layout-reach.js` (`seeds`), `tests/layout-rules.test.mjs`
(C20), `tests/heavy-layout.test.mjs`, `tests/town-layout.test.mjs`

**Interfaces:** mã mới trong `RULES`:
- **reject:** `floor.margin` (ô sàn không trên đất trống: nước, núi, cảnh lớn, hoặc cách bờ/nước < 1 ô); `wall.island`
  (cạnh tường không có ô đất ở bên nào); `fit.mount` (đồ treo: mọi cạnh của nó có tường đủ cao — `k 'wall'` cho mọi món
  treo, `low` chỉ cho món `mount[1] ≤ 22` —, đúng mặt có sàn, không trên cạnh cửa, không chồng dải `u × mount` của đồ treo
  khác); `stairs.side` (cạnh trên không phải cạnh nam/đông của toà); `stairs.edge` (ô trong không phải sàn `lv 1`, ô ngoài
  không thấp hơn, hoặc cạnh trên có tường không cửa); `block.attach` (luật `attach-floor` của toilet, Task 11).
- **pending:** `building.stairs` (toà `lv 1` không bậc thang), `door.need` (khu mà mọi cạnh biên là `WALL`/`LOW`/`PLANTER`
  — không khe, không mép sàn — và không cửa), `building.levels` (toà `lv −1`).
- **warn:** `zone.seed` (Task 2), `door.step` (cửa trên toà nâng mà ô ngoài không phải bậc thang: chỉ để xuất hiện).
- `LayoutReach.seeds(built)`: `built.landing`, ô `inner` của mọi cửa, mọi ô bậc thang (bỏ `⌊DOOR.pt⌋` riêng).
- `LayoutRules.fitsShell(built, cand) → Issue[]`: luật cục bộ của một nét vỏ đang kéo, không dựng, không loang (`cand =
  { kind: 'floor' | 'path' | 'cover' | 'wall' | 'mount', rect | e + n | d + at, erase }`): `floor.margin`, `wall.island`,
  `fit.mount`, `stairs.*` của món đang treo/đặt; phần còn lại (`fit.ground` của món trên sàn bị xoá, `reach.cut`) chạy khi
  chốt như mọi lệnh.
- C12: miễn trừ chồng giữ theo chữ ký món, chữ ký tính **một lần mỗi module**, thêm điều kiện hai món của cặp còn trên
  sàn cùng toà và không cạnh tường/vách nào cắt giữa chúng.

- [ ] **Bước 1:** test hỏng trước, mỗi luật một ca: sàn ở `(−4, 20)` sát bờ → `floor.margin`; tường `'60,0,n'` →
  `wall.island`; cửa sổ trên vách `low` → `fit.mount`; hai cửa sổ chồng → `fit.mount`; bậc thang ở cạnh bắc → `stairs.side`;
  bậc thang cạnh đông của toà phẳng → `stairs.edge`; `L` nâng không bậc → `building.stairs`; `ring` → `door.need`, thêm
  cửa → hết; `setLevel` nửa toà → `building.levels`; mặc định, `blank`, `heavy()`, `town()` → 0 `reject`/`pending`, mọi
  chỗ ngồi tới được; C20: dời `pantry.island` ra khỏi cặp miễn trừ → `fit.overlap` như món thường; vẽ vách cắt giữa cặp
  miễn trừ → hết miễn trừ.
- [ ] **Bước 2:** đo trên `town()`: `check` ≤ 2 ms, `fits` ≤ 0,2 ms (trung vị 20). Commit
  `feat: the rules of floors, walls, mounts, stairs and buildings`.

---

## Nửa 3d — agent, khối, nhà thờ

### Task 10: Agent theo khu, project và cửa

**Files:** Create `web/office-zones.js` (mixin `colOwners`, `freeDeskFor`, `entryFor`), `tests/agents-zones.test.mjs`;
Modify `web/office-agents.js` (bỏ hai hàm cũ, sinh/rời theo `entryFor`), `web/office-goals.js` (đích `exit`),
`web/office-rebuilt.js` (C17), `web/office-draw-people.js`/`office-draw-items.js:66` (C15: một dòng đọc mỗi chỗ),
`web/layout-build.js` (`built.entries`, `built.deskIndex`), `web/catalog-office.js`/`office-draw-paint.js` (`sign.zone` ghi tên)

**Interfaces:**
- `built.entries`: mỗi bàn → chỉ số cửa trong `shell.doors` có lộ trình từ `inner` tới ô ngồi ngắn nhất (một lần loang
  từ mỗi cửa lúc dựng, O(cửa × ô), cửa ≤ 17); −1 khi toà không có cửa nào tới được. `entryFor(a)` →
  `{ tile: inner, pt }` của cửa đó; −1 → chân bậc thang gần nhất của toà, không có → `built.landing`.
- `colOwners()` → mảng theo khu làm việc: project gán (`this.dept(project).key`) nếu có, không thì dept chiếm đa số của
  agent ngồi bàn trong khu (theo `a.deskId` → `built.desks`), không ai → `null`. Không ném với bất kỳ số khu/bàn.
- `freeDeskFor(dk)`: bàn trống trong khu gán project của `dk` → khu `dk` chiếm đa số → khu chưa ai → bất kỳ → −1
  (đứng). Agent con giữ luật hôm nay.
- C15: mọi chỗ đọc `DESKS[a.desk]` lúc vẽ dùng `deskOf(a)` = `built.desks[built.deskIndex.get(a.deskId)]` (Map dựng
  một lần mỗi `Built`), `null` → không vẽ đồ của bàn.
- C17: `standGoal` cất khoá `a.standKey` khi đổi ô đứng; 0 chuỗi mới mỗi khung.
- `sign.zone` trong khu làm việc vẽ tên project (cắt 12 ký tự như chữ trên sàn); ngoài khu làm việc: biển trống.

- [ ] **Bước 1:** test hỏng trước (`town()`, 24 agent của 3 project): agent project `p1` (gán khu A1) ngồi bàn trong A1
  khi còn trống; A1 đầy → theo luật hôm nay; agent ngồi bàn ở toà B xuất hiện ở `pt` cửa B và lộ trình đầu tiên đi từ
  `inner` cửa B; mặc định: mọi agent xuất hiện ở `[-0.9, 7]` như GĐ2; trong lúc xây, xoá bàn đang có người → không ném ở
  lượt vẽ (C15); 600 khung với 20 agent đứng → 0 chuỗi mới từ `standGoal` (C17); `colOwners()` với 0 và 5 khu không ném.
- [ ] **Bước 2:** cài đặt. Commit `feat: people sit in their project's zone and come in by their building's door`.

### Task 11: Toilet là khối dời được; góc hút thuốc, chuồng chó

**Files:** Create `tests/restroom-move.test.mjs`; Modify `web/catalog-blocks.js` (`block.restroom` `movable: true`,
`flip: 'none'`), `web/restroom-logic.js` (`layout(zone, wall, lv)`, `step` theo `isFloor` và toà áp vào; bỏ `BACK_X1`
nối tường sau), `web/build-spots.js`, `web/layout-build.js` (`WC.lv`), `web/layout-rules-shell.js` (`block.attach`),
`web/office-draw-restroom.js` (độ cao theo `WC.lv`; chỉ sửa dòng đọc), `web/build-order-blocks.js`,
`tests/agents-rebuilt.test.mjs` (C28), `tests/build-spots*.test.mjs` (C29)

**Interfaces:** `block.attach` (luật `attach-floor`, chốt): cạnh tây của mọi ô lối vào (`def.entrances`, sau khi đặt) giáp
một ô sàn; mọi ô đó cùng một toà và cùng cao độ; toilet lấy cao độ đó (`WC.lv`, sàn toilet vẽ và đi ở `8 · lv`). Không
lật trong GĐ3 (lối vào luôn phía tây, toilet áp cạnh đông của toà). Toilet vắng: chỗ chơi `wc` không có (các chốt GĐ2 đã
có). Góc hút thuốc và chuồng chó: GĐ2 đã xếp chúng bằng `BlockTiles` (một nút mỗi mảnh); bước 2 quyết định có cần `parts`.

- [ ] **Bước 1:** test hỏng trước: toilet dời tới `(22, 15)` của `town()` (toà D phẳng) → `WC.lv === 0`, 5 chỗ `wc` tới
  được, người vào/ra không đi xuyên tường (500 lộ trình qua `RestroomLogic.step`); đặt cách mép 1 ô → `block.attach`;
  áp cạnh toà nâng → `WC.lv 1`, giống mặc định; xoá toilet → không ai nhận đích `wc`, không ném; mặc định: op-log và lộ
  trình không đổi. C28: thứ tự chỗ chơi theo tài liệu khi toilet/góc hút thuốc dời (ma trận dời × xoá); C29: chỗ tương
  đối của khối so theo hình chữ nhật của `built.items`.
- [ ] **Bước 2:** đặt `block.smoking` và `block.kennel` ở 50 chỗ hợp lệ ngẫu nhiên: 0 `order.inside`, test tính chất
  vét cạn PASS → ghi vào header `catalog-blocks.js` "BlockTiles thay `parts`", không thêm `parts`; trượt → khai `parts` cho
  khối đó và chạy lại. Commit `feat: the restroom moves as one block against a floor's edge`.

### Task 12: Nhà thờ quanh năm; đồ event dời được

**Files:** Create `tests/church-item.test.mjs`; Modify `web/catalog-blocks.js` (`block.church` `event: null`,
`movable: true`), `web/office-draw-cathedral.js` (một hàm vẽ; trang trí chỉ khi nhãn Giáng sinh bật), `web/edit-thumb.js`
(gọi hàm vẽ đó, C8), `web/event-landmark.js` (`ROAM_OFF` từ hình chữ nhật của món, C9), `web/event-idle.js`/
`web/build-places.js` (chỗ `gift` theo món `event.big-tree`, C10), `web/catalog-event.js` (`event.big-tree` `movable`),
`web/layout-default.js` (`eventItems` vẫn thêm nhà thờ cho mặc định khi có event)

**Interfaces:** nhà thờ của tài liệu người dùng đứng quanh năm; ngoài Giáng sinh vẽ không đèn, không vòng hoa (cùng hình
nền). Mặc định (`layout: null`) giữ đúng hôm nay: có nhà thờ chỉ khi event bật. `EventLandmark.roamOff(rect)` →
`Set` khoá ô, một lần mỗi `Built`. Chỗ `gift` = ô cạnh chân cây theo món, không còn `TREE_AT`.

- [ ] **Bước 1:** test hỏng trước: tài liệu người dùng có nhà thờ ở `(30, −8)` ngày 20/7 → dựng, vẽ không lệnh đèn nào;
  20/12 → có đèn; chó không vào `roamOff` của nó; cây lớn dời `(+3, 0)` → chỗ `gift` dời theo; mặc định 20/7 → không nhà
  thờ, 24/12 → op-log bằng GĐ2; `/assets` và hình kho cùng một hàm vẽ (đếm 1 lần `register`).
- [ ] **Bước 2:** commit `feat: the church stands all year as an item; the event's pieces move`.

---

## Nửa 3e — editor

### Task 13: `edit-tools.js` — công cụ Sàn, Lối, Hoa, Tường, Treo, Khu

**Files:** Create `web/edit-tools.js`, `tests/edit-tools.test.mjs`; Modify `web/edit-state.js` (giao `reduce` cho công cụ
vỏ; `State.tool`, `brush`, `view.hideWalls`), `web/edit-pick.js` (`screenToEdge`; C27), `web/office-build.js` (chuột,
phím: Alt xoá, F/L/W/Z chọn công cụ), `tests/edit-pick.test.mjs`

**Interfaces:**
- `State.tool ∈ 'select' | 'place' | 'floor' | 'path' | 'cover' | 'wall' | 'zone'`; `State.brush = { floor: { st, c, lv },
  path: { st }, cover: 'flower', wall: { k, st, c } }`; `drag.kind` thêm `'rect'` (sàn, lối, hoa: hai góc ô) và `'line'`
  (tường: cạnh đầu, cạnh cuối cùng đường); `drag.erase` (Alt lúc nhấn).
- `EditTools.reduce(state, action)`: `down/move/up` như GĐ2; trong lúc kéo chỉ cập nhật `drag` và `ok/why` từ
  `LayoutRules.fitsShell(built, cand)` (luật cục bộ: `floor.margin`, `wall.island`, `fit.mount`) — **không dựng**; `up` →
  một lệnh (`paintFloor`/`eraseFloor`/`paintPath`/`erasePath`/`paintCover`/`drawWall`/`eraseWall`) rồi `carryZones`.
  Món treo đi theo `place` của GĐ2 với `placing.at` (cạnh) thay ô: `down` → `addMount`/`addDoor`. Công cụ Khu: `down` trên
  khu làm việc → `state.zonePick = { zone }` (bảng project, Task 15); chọn → `setZone`. Hành động `level { lv }` →
  `setLevel` của toà dưới con trỏ.
- `EditPick.screenToEdge(sx, sy, view, raised) → { e, side, x, y } | null`: cạnh gần nhất trong bốn cạnh của ô dưới con trỏ
  khi cách nó dưới ¼ ô, quy về `n`/`w`; không cấp phát (trả bản ghi dùng lại). C27: `pickItem` trong khối nhặt món chủ trên
  mặt trước khối.

- [ ] **Bước 1:** test hỏng trước: kéo sàn 30 `move` → `rebuild` 0 lần, `up` → 1 lần và 1 mục `past`; kéo tường từ cạnh
  `'0,3,n'` sang con trỏ lệch hàng → vẫn trên đường `y = 3`; Alt-kéo → xoá; thả sàn sát bờ → không lệnh, `status.code`
  `floor.margin`; đặt cửa trên tường → 1 mục `past`, undo → `walls` và `items` như trước; khứ hồi `screenToEdge` cho mọi
  cạnh của hộp đảo × `k ∈ {1, 2, 4}`; median `screenToEdge` + `reduce` ≤ 0,05 ms trên `town()`.
- [ ] **Bước 2:** cài đặt (`edit-tools.js` < 400 dòng; `edit-state.js` vẫn < 450). Commit
  `feat: the builder's floor, path, flower, wall, mount and zone tools`.

### Task 14: Lớp phủ cho công cụ vỏ

**Files:** Modify `web/edit-overlay.js` (tách `web/edit-overlay-shell.js` nếu quá 600 dòng), `tests/edit-overlay.test.mjs`

**Interfaces:** vẽ thêm (vẫn chỉ khi `state`/`view` đổi danh tính, một `requestAnimationFrame`): khung sàn/lối/hoa xanh
`#46a75880` hoặc đỏ `#e5484d80` (Alt: viền đỏ đứt), cạnh tường đang kéo (đoạn dày 3 px trên cạnh, đỏ ở cạnh bị luật từ chối),
bóng đồ treo trên cạnh, cạnh sáng dưới con trỏ, công cụ Khu: tô mỗi khu một màu nhạt theo `zone.runs` và tên project.
C26: bảng màu dấu issue tách hẳn — `reject` `#e5484d`, `pending` `#f5a524`, `warn` `#8b93a7` — không dùng lại cho viền
món cố định (viền đó `#5d6578` đứt).

- [ ] **Bước 1:** test hỏng trước (context ghi lệnh): kéo tường 10 lần trong cùng cạnh → 1 lần vẽ; đổi cạnh → vẽ lại; công
  cụ Khu trên `town()` → đúng số đa giác `Σ zone.runs` (đếm); `hide()` rồi 60 khung → 0 lệnh; không màu nào dùng cho hai
  nghĩa (đọc bảng màu).
- [ ] **Bước 2:** commit `feat: the overlay of the shell tools`.

### Task 14b (thêm 21/11, xong): vỏ đứng đúng cao độ của toà mình

**Vì sao:** review Task 14 xác nhận từ Task 7 (`84e6957`) `ShellPaint` vẽ mọi dải tường, nóc, tuyết, cửa, bộ EXIT, cửa
sổ, đồ treo, dây đèn Giáng sinh bằng `P` của cảnh (luôn cộng `FLOOR_Z` 8 px) → trên toà phẳng (`town()` B, D và mọi toà
người dùng lát) tất cả lơ lửng 8 px; thảm lễ hội, vách thấp, `lift` tường trong editor, `hungShadow` cũng vậy. Golden không
thấy vì mặc định toàn nền nâng.

**Đã làm** (`fc114c5`, `408ebb5`): mỗi dải tường có cao độ trong `build-shell.js`, dải cắt ở chỗ đổi cao độ; `ShellPaint`,
`hung()`, thảm, vách thấp, dây đèn, vòng hoa chọn nhấc theo dải lúc dựng/bake (0 cấp phát mỗi khung); hộp nhặt đồ treo
theo dải `mount` của món ở đúng cao độ; tên khu đặt trong ô của khu; đồng hồ trên tường phẳng không `save/translate`.
Mặc định: op-log và golden 12/12 không đổi. Test: `tests/shell-level.test.mjs`.

**Còn lại (nhỏ):** tường chạy qua bậc đổi cao độ để khấc 8 px; thảm kéo ngang x đọc cao độ một hàng.

### Task 15: Thanh công cụ, kho đồ vỏ, bảng toà và khu; Xoá trắng; xung đột; nháp

**Files:** Modify `web/edit-ui.js` (nút công cụ, chọn kiểu, Ẩn tường, Xoá trắng = `reset 'blank'`, C11; hộp xung đột,
C16), `web/edit-props.js` (bảng toà: Nền nâng; bảng khu: project), `web/edit-inventory.js` (nhóm `build`: cửa, cửa sổ ba
cỡ, đồng hồ, bảng usage, tranh, gờ, kệ sách, bậc thang, `sign.zone`; nhóm `block`: toilet, nhà thờ), `web/office-build.js`
(nháp lùi dần, C18), `web/i18n/*.js`, `tests/edit-inventory.test.mjs`, `tests/office-build.test.mjs`

**Interfaces:**
- Thanh công cụ: Chọn, Sàn, Lối, Hoa, Tường, Khu; với Sàn: 6 ô kiểu (`FLOOR_STYLES`) + màu (`FLOOR_COLORS`); Tường: 3
  loại (`WALL_KINDS`) × 4 kiểu + màu; Lối: 3 kiểu; nút "Ẩn tường" (`view.hideWalls`), chỉ trong chế độ xây.
- `EditProps`: ô sàn dưới con trỏ ở công cụ Sàn/Chọn → bảng toà: diện tích, công tắc **Nền nâng** (`level`), số bậc
  thang, số cửa; công cụ Khu → bảng khu: danh sách project (tên thư mục của các session đang có + "Bỏ gán"); khu không bàn
  → "Khu này chưa có bàn".
- C16: `leaveBuild('done')` gặp `conflict` → hộp "Bản trên máy chủ đã đổi" với **Giữ bản của tôi** (lưu lại trên `rev`
  mới) / **Lấy bản mới** (bỏ nháp, mở bản máy chủ).
- C18: nháp bị từ chối vì cũ cùng `rev` → thử lại sau 1,5 s, 3 s, 6 s … tối đa 60 s; thành công thì về 1,5 s.

- [ ] **Bước 1:** test hỏng trước: nhóm `build` có `wall.window-small`, `door.plain`, `stairs`; `block` có `block.restroom`,
  `block.church`; "Xoá trắng" → xác nhận → `draft` = `blank`; `conflict` → hộp hai nút, "Giữ" gửi `baseRev` mới; 5 lần
  nháp cũ liên tiếp → khoảng chờ 1,5/3/6/12/24 s (đồng hồ giả).
- [ ] **Bước 2 (thử tay, cổng riêng, `HOME` tạm — điều kiện xong của lộ trình):** từ Xoá trắng, xây bốn toà riêng (một
  toà chữ L, một nền nâng có bậc thang), tường, hai cửa, cửa sổ 1 cạnh, vách, gán project cho hai khu, dời toilet áp toà
  phẳng, Xong; tải lại trang và mở hình nền → thấy đúng; mở session của project đã gán → agent xuất hiện ở cửa toà đó và
  ngồi khu đó. Console sạch. Ghi thời gian (mục tiêu ≤ 15 phút cho văn phòng cơ bản). Commit
  `feat: the shell tools in the toolbar, the building and zone panels`.

Ghi thêm (21/11): Task 15 dựng mỗi phần UI (nút công cụ, tuỳ chọn, bảng toà, bảng khu, hộp xung đột, nhóm kho) thành
một khối tự chứa và chọn phần tử bằng `data-*`, để Task 15b dời vào một bảng mà không làm lại; tách `office-build.js`
(690 dòng) trước; khoá `build.enter.behind` riêng thay `build.saveFailed`; `await dropDraft`; `pantry.neon` `mount`
`[32, 54]`; màu project ổn định giữa các lần tải.

### Task 15b (thêm 21/11, theo góp ý của PO khi thử tay): một bảng Xây bên phải; nút Di chuyển; lỗi kho đồ

**Vì sao:** thử tay ngày 21/11, PO thấy giao diện xây rải ba chỗ (kho đồ trái, thanh xây giữa trên, Động vật phải) che
đảo và khó dùng; không tìm ra cách kéo màn hình (kéo chuột trái là kéo khung chọn); và gặp các lỗi kho đồ dưới đây.

**Files:** Create `web/edit-panel.js` (bảng phải, ghép các khối của Task 15); Modify `web/edit-ui.js`,
`web/edit-inventory.js`, `web/edit-thumb.js`, `web/edit-state.js` (công cụ `pan`), `web/office-build*.js` (chuột/phím),
`web/i18n/*.js`, CSS của trang; tests tương ứng.

**Bố cục** (một bảng cố định bên phải, gập được thành dải hẹp; từ trên xuống):
1. Đầu bảng ghim: "Xây đảo", Hoàn tác, Làm lại, Huỷ, **Xong** (nổi bật).
2. Hàng công cụ (biểu tượng + chú thích khi rê): **Di chuyển** (H), Chọn, Sàn (F), Lối (L), Hoa, Tường (T), Khu (Z);
   dưới là tuỳ chọn của công cụ đang dùng (kiểu, màu, loại tường, Ẩn tường).
3. Một dòng trạng thái (lỗi đỏ, chờ cam, cảnh báo xám) và bộ đếm gọn (Đồ, Bàn, Cây, Đèn).
4. Vùng giữa đổi theo công cụ: kho đồ (tab Văn phòng, Bếp, Ngoài trời, Khu đặc biệt, Xây dựng; lưới thẻ có hình, tên,
   `n/max`) khi Chọn/đặt; bảng toà khi Sàn; bảng khu khi Khu; thuộc tính món đang chọn.
5. Mục gập: **Hiển thị** (Lưới, Tự động, Ngày, Đêm), **Động vật** (Chó, Gấu, Chim), **Đảo** (Về mặc định, Xoá hết — tách
   xa nút Xong, qua hộp xác nhận); nút **?** mở bảng phím tắt (thay dòng gợi ý dài).

**Công cụ Di chuyển:** bật thì kéo chuột trái kéo camera (con trỏ bàn tay / nắm), không kéo khung chọn; phím H; giữ Space
hoặc nút giữa vẫn kéo tạm ở mọi công cụ; W/A/S/D vẫn kéo camera.

**Lỗi kho đồ từ thử tay (phải sửa ở đây):**
- Đặt món tới đủ `max` (vd nhà thờ 1/1) → thoát chế độ đặt, con trỏ về bình thường (không còn bóng đỏ trên con trỏ). Áp
  cho cả nhân bản (Ctrl+D).
- Thẻ không có hình: Restroom, Smoking area, Kennel (tab Places), Igloo, Stairs (Outdoors) chỉ hiện ô trống/khung đứt.
  Mọi thẻ phải có hình qua cùng hàm vẽ với `/assets` (C8).
- Món đặt được mà không thấy trên đảo: igloo (giả thuyết: chỉ vẽ mùa đông), bậc thang đặt rời trên cỏ (giả thuyết: chỉ vẽ
  khi áp mặt toà nền nâng). Luật: món nào đặt được thì thấy được quanh năm, hoặc luật/kho đồ từ chối chỗ/mùa không vẽ được.
  Quét: mọi định nghĩa trong kho, đặt ở chỗ hợp lệ, vẽ ngày 20/7 và 20/12 → có lệnh vẽ của món.

- [ ] **Bước 1:** test hỏng trước: bảng phải chứa mọi khối (`data-panel` từng mục); công cụ `pan`: 30 `move` khi kéo →
  camera dời, 0 khung chọn; đặt nhà thờ khi 0/1 → sau lệnh `state.tool === 'select'`, không `placing`; mọi thẻ kho có ≥ 1
  lệnh vẽ trong hình; quét "đặt được → vẽ được" cho mọi định nghĩa ở hai ngày.
- [ ] **Bước 2:** thử tay lại kịch bản Task 15 bước 2 trong bảng mới (trình duyệt tự động, cổng riêng, `HOME` tạm), ảnh
  chụp bảng ở 1280 px và 1920 px. Commit `feat: the builder in one panel on the right; a pan tool; every placed piece shows`.

### Task 16: Đo, golden, i18n, tài liệu

**Files:** Modify `tools/golden.mjs` (`--ruled` mỗi luật `maxPx`, C19), `tools/README.md`, `CHANGELOG.md`, `README.md`,
`web/i18n/*.js`

- [ ] **Bước 1:** cổng hiệu năng ở "Ràng buộc chung": ba lượt xen kẽ đầu nhánh GĐ2 / GĐ3, mặc định 3 cảnh (20/12 12:00,
  20/12 21:00, 20/7 12:00, 16 agent); `heavy-eval.js` và `town-eval.js` (32 agent) ba lượt mỗi cảnh; chế độ xây: kéo sàn,
  kéo tường, chốt một lệnh sàn (dựng + vẽ lại ảnh nền), Xong. Ghi bảng như GĐ2.
- [ ] **Bước 2:** C19 rồi golden 12/12 với `golden-ruled-gd3.json` (mỗi luật có `maxPx`, ca vượt `maxPx` thì FAIL);
  `--ab shell` không còn (bộ cũ đã xoá): ghi kết quả của Task 6 vào README.
- [ ] **Bước 3:** i18n: mọi khoá dưới đây đủ 7 bảng; tên kiểu dài nhất (es, ja) không tràn ô. `node --test tests/*.test.mjs`
  hai lần; CHANGELOG, đoạn "Xây dựng" của README (sàn, tường, khu, toilet). Review toàn nhánh
  (superpowers:requesting-code-review), một vòng sửa.

Ghi thêm (21/11): đo thêm một lần chốt lệnh thật trên `town()` (dựng + `check`, ≈ 10,6 ms lúc Task 13) và giảm lệnh vẽ
của **đồ vật** trên `town()` (63,8k tháng 7 / 67,9k tháng 12 trong node, phần vỏ ≈ 11,4k: mục tiêu ≤ 45k của cổng đo nằm
ở đồ vật, không ở vỏ — quyết định ở Task 7); câu riêng cho mọi mã luật mới (hôm nay mã lạ hiện câu chung "bị từ chối" kể
cả với warn/pending).

**Khoá i18n mới:** `build.tool.pan|select|floor|path|cover|wall|zone`, `build.panel.view|animals|island|keys`, `build.style.floor.<6 kiểu>`, `build.style.wall.<4
kiểu>`, `build.kind.wall|low|planter`, `build.style.path.stone|gravel|wood`, `build.hideWalls`, `build.erase.hint` (Alt),
`build.building`, `build.building.raised|area|stairs|doors`, `build.zone`, `build.zone.project|none|noDesk`,
`build.conflict.title|mine|theirs`, `catalog.wall.window-small|ledges|books`, `catalog.floor.aisle|word`,
`rules.floor.margin`, `rules.wall.island`, `rules.fit.mount`, `rules.stairs.side|edge`, `rules.block.attach`,
`rules.building.stairs|levels`, `rules.door.need|step`, `rules.zone.seed`, `ops.edge.door`, `ops.door.wall`,
`ops.mount.wall`.

---

## Review Focus

1. **Khu sai** (khe tính nhầm ở ngã tư hành lang, cửa không đóng khu, project mất hay nhảy khi kéo vách). Ghim:
   `tests/build-zones.test.mjs` (mặc định 4 khu đúng hộp, `gap2`/`gap3`), `tests/layout-ops-shell.test.mjs` (tách và nhập
   phòng có project).
2. **Đi lại hỏng khi tường/cao độ thành dữ liệu** (đi xuyên tường ở góc, lên nền nâng không qua bậc, kẹt sau cửa trên nền
   nâng). Ghim: `tests/nav-shell.test.mjs` (vét cạn so GĐ2 trên mặc định, tập `D` đã duyệt, 500 lộ trình; `L` có/không bậc).
3. **Thứ tự vẽ với toà lõm, vách và rim gộp** (người bị tường chữ L che sai, nửa vách vẽ sau người đứng trong lỗ). Ghim:
   `tests/build-order.test.mjs` (2.000 layout có `L`/`U`/vách, 5.000 điểm), `tests/shell-ab.test.mjs` (op-log hai bộ vẽ).
4. **Cửa và lỗ lệch nhau** (lỗ không cửa, cửa không lỗ sau undo/dời/xoá tường). Ghim: `tests/layout-ops-shell.test.mjs`
   (`addDoor`/`removeItems`/`moveMount` khứ hồi, `clean` sau mỗi lệnh), `LayoutSchema.clean` (`doors`).
5. **Hiệu năng trôi** (vẽ lại ảnh nền mỗi lệnh tường hay mỗi lần kéo, cấp phát trong rim/lớp đè khu, rim/nút bùng nổ ở bốn
   toà). Ghim: `tests/shell-paint.test.mjs` (0 cấp phát, đổi tường không vẽ lại ảnh nền, 30 bước kéo 0 lần vẽ lại),
   `tests/edit-tools.test.mjs` (0 lần dựng khi kéo) và cổng `perf-frame` với `town-eval.js`.

## Điều kiện xong GĐ3 (lộ trình) và cổng đo

- Từ đảo Xoá trắng xây được bốn toà riêng (có toà chữ L) và Xong; tải lại và hình nền thấy đúng (Task 15 bước 2; `town()`
  là bản tự động của cùng điều kiện, Task 5, 9).
- Agent vào đúng cửa và ngồi đúng khu theo project (Task 10).
- Mặc định qua A/B trong dung sai: `--ab shell` 12/12 ở 2/255, 0,1% (Task 6); golden so `<base-gd2>` 12/12 với
  `golden-ruled-gd3.json`, mỗi luật trong `maxPx` của nó (Task 7, 16).
- Bộ vẽ vỏ cũ đã xoá: `office-draw-walls.js`, `office-draw-floor.js`, nhánh `W × H` của tường/sàn/mặt nền nâng/bậc thang
  (Task 7).
- Cổng đo (Task 16): mặc định p50 ≤ +10% và lệnh canvas ≤ GĐ2 trên ba cảnh; `heavy()` và `town()` p50 ≤ 9 ms, p95 ≤ 12 ms,
  ≤ 45.000 lệnh; dựng `town()` ≤ 70 ms, có `prev` ≤ 20 ms; vỏ + khu ≤ 3 ms; `check` ≤ 2 ms; `bfs` ≤ 1,5 ms; vẽ lại ảnh
  nền sau lệnh sàn ≤ 1,6 lần ảnh nền đảo GĐ2; kéo sàn/tường 0 lần dựng; lớp phủ 0 lệnh ngoài chế độ xây.

## Đẩy sang giai đoạn sau

- **GĐ4a:** ba cỡ đảo (`LAND`, `LANDING`, `DEN` theo cỡ), `maxOf(def, size)` và bảng giới hạn theo cỡ của sổ GĐ2,
  `town()` trên đảo lớn, `TAP` đo lúc nạp, độ tươi của khoá theo đồng hồ tường, chạm.
- **GĐ4b:** hồ, núi, thác, đình thành món (bỏ các món cảnh lớn khỏi `blank`). Tới lúc đó "Xoá hết" cố ý giữ hồ, núi,
  thác, đình, ghế câu (PO hỏi 21/11, đã giải thích).
- **GĐ5:** sáu kiểu xuất hiện (thay `LANDING` bằng bến thuyền, đi bộ lên bậc thang vào cửa), "cửa gần nhất" khi rời, đứng
  làm việc theo nhóm; hai bầy chó (tách `dog-logic.js`), gấu nhảy khi dựng lại, đệ quy `syncCritters`/`seePlaces`, chỗ
  vắng tác động khi tới, chó với `rest = null`.
- **Hub:** bộ nhớ một ô của Task 8 GĐ2 (`island-life` `GEO`, `island-lake-life` `DATA`, theo dõi của `prop-use`).
- **Sau:** toilet lật/đứng tự do; tường cong; nhiều tầng (R§9).
