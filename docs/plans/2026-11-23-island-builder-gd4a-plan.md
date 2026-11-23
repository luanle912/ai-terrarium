# Xây Đảo GĐ4a: ba cỡ đảo — kế hoạch triển khai

> **Cho agent thực hiện:** BẮT BUỘC dùng superpowers:subagent-driven-development (khuyến nghị) hoặc
> superpowers:executing-plans để làm theo từng task. Các bước dùng checkbox (`- [ ]`).

**Mục tiêu:** đảo có ba cỡ nhỏ, vừa, lớn (vừa = đảo hôm nay, giống từng bit). Trong bảng Xây, mục **Đảo**, người dùng đổi cỡ
(hộp xác nhận "xoá toàn bộ vật thể", một lệnh undo được, chỉ thành thật khi Xong). Giới hạn đồ theo cỡ (bảng của PO) và
theo chỗ trống của đảo. Đảo lớn kéo xem mượt tới hết mép, tự trượt khi kéo món sát mép màn hình, mũi tên/WASD; hình nền
thu cho vừa cả đảo. Chạm dùng được trong chế độ xây trên màn cảm ứng của máy tính. Đảo lớn ở trần giới hạn vẫn trong ngân
sách khung hình nhờ cắt nút ngoài vùng nhìn.

**Kiến trúc:** **4a-A** (thuần, không UI): `IslandLand.landOf(size)` sinh đất theo cỡ (hình lục giác theo `SHAPES`, hồ và
núi của cỡ vừa dịch nguyên khối theo ô), `BuildLand.LAND/LANDING/DEN` theo cỡ, `LayoutFrame.of(size)` ghim cho cả ba cỡ,
`LayoutBuild.build` dựng thật cỡ `s`/`l` (bỏ issue `size`), `Catalog.limitsOf(size)`/`maxOf(def, size)` và mọi người đọc
giới hạn. **4a-B**: cảnh đổi khung lúc chạy (canvas, ảnh nền, lớp phủ theo `built.frame`), camera theo cỡ, cắt nút ngoài
vùng nhìn. **4a-C**: đổi cỡ trong bảng Xây; chạm. **4a-D**: nợ nhỏ (khoá nháp theo đồng hồ đơn điệu, `TAP`, cấp phát của
`fits`) rồi đo. Cảnh vẫn chỉ đổi qua `adopt(built)`.

**Công nghệ:** ES module thuần, Canvas 2D, React UMD sẵn có (`h()`, `tr()`), `node --test`, `tools/golden.mjs`,
`tools/perf-frame.mjs`, Pointer Events.

**Spec:** `docs/specs/2026-11-20-island-builder-design.md` mục 1, 4.4, 4.6, 5.2–5.4, 7.4, 7.4b, 7.5, 8, 9, 12, 13;
`…-requirements.md` R§1, R§2, R§4, R§5; lộ trình `…-roadmap.md` mục GĐ4a; sổ GĐ2 (`.superpowers/sdd/2026-11-20-island-
builder-gd2-plan/progress.md` dòng "limits must also follow island space"); sổ GĐ3 và `final-review.md`.

## Trạng thái (23/11)

Chưa bắt đầu. Cần trước: vòng sửa cuối của GĐ3 (final review I1, M1, M2, M5) đã commit — đang làm trong worktree này.

## Quyết định (đề xuất) — PO xem và gạt

Spec và yêu cầu để ngỏ các điểm dưới đây. Mỗi dòng là một đề xuất kèm lý do; PO gạt dòng nào thì sửa task ghi bên cạnh.

| # | Quyết định (đề xuất) | Lý do | Task |
|---|---|---|---|
| Q1 | Hình đảo: tâm giữ `cx 18.5, cy 7`; `s`: `R 16, K 21.5`; `m`: `R 23, K 30.5` (hôm nay); `l`: `R 26, K 34.5`. Không phần đất phụ, không khối văn phòng ép đất ở `s`/`l`. Số ô 968 / 1965 / 2500 (≈ 49% / 100% / 127%). **PO 23/11 (Task 12):** `s` và `l` bớt một phần năm số ô so với Task 1 (`s` `R 18, K 23.5`, 1201 ô; `l` `R 29, K 38.5`, 3097 ô) → 0,806 và 0,807; `m` giữ từng bit. | Lộ trình nói nhân 0,775 và 1,265; làm tròn `R` về số nguyên để mũi trên/mũi dưới dời đúng số ô nguyên (Q2 cần), `K` giữ đuôi ,5 như `m`. Task 12: `R` nguyên gần nhất cho 0,8 × số ô cũ (±2%); hồ và núi vẫn trọn trên đất, cách nhau 12 (`s`) / 32 (`l`) ô; `SHIFT` = ΔR: `s` hồ (−7, −7), núi (7, 7); `l` hồ (3, 3), núi (−3, −3). | 1, 12 |
| Q2 | Trên `s`/`l`, hồ (cùng thác, đình, ghế câu, vịt, sen, bèo) và núi **là đất của cỡ đó như ở `m`**: hồ của `m` dời nguyên khối theo mũi dưới (`(ΔR, ΔR)`), núi theo mũi trên (`(−ΔR, −ΔR)`); "Xoá hết" và đổi cỡ giữ chúng như `m` cho tới GĐ4b. | Mọi code hồ/núi hôm nay giả định đúng một hồ, một núi (spec 11); làm chúng thành món là GĐ4b. Dời nguyên khối giữ đúng mặt nạ của `scenery.lake.l`/`scenery.mountain.l` (mặt nạ = ô hôm nay) và đúng hình vẽ. | 1, 2 |
| Q3 | Giới hạn theo cỡ: tổng/bàn/cây/đèn theo bảng PO (dưới); ghế đá `bench` 6/12/14 (PO; Task 4: 8/12/18); **đá `rock` 30/60/72** (theo tỉ lệ tổng; Task 4: 38/60/90); bậc thang 3/6/6 (đợt sửa: 4/6/8); các định nghĩa có `max` bằng trần nhóm (`desk`, `pot`, `tree`, `bush`, `mushroom`, `lamp`, `lamp.desk`) theo trần nhóm của cỡ. Không đổi theo cỡ: các món `max` nhỏ, khối (toilet, góc hút thuốc, nhà thờ 1; chuồng chó 3), cảnh lớn (hồ 3, núi 2, thác 2 — GĐ4b), con vật (chó 3, gấu 2, chim 1). | Sổ GĐ2: "unique places stay 1; per-def small maxes unchanged". PO không nói về đá; 60 không phải "nhỏ", giữ 60 trên đảo nhỏ thì đá chiếm 24% tổng. Con vật không chiếm ô. | 3 |
| Q4 | "Giới hạn theo chỗ trống" = các luật đặt sẵn có (`fit.island`, `fit.overlap`, `fit.ground`, `floor.margin`, `reach.cut`) cộng trần theo cỡ tỉ lệ diện tích. Không thêm luật "còn chỗ ở đâu đó" (đắt: O(ô × định nghĩa) mỗi lệnh). Thẻ kho đồ vẫn chỉ xám theo số. | Hiệu năng trước; một lệnh đặt vào chỗ không vừa đã bị từ chối kèm lý do. | 3, 4 |
| Q5 | Đổi cỡ: ba nút Nhỏ/Vừa/Lớn trong mục **Đảo** của bảng Xây (nút đang dùng tô đậm, dưới mỗi nút trần tổng 250/400/600). Tài liệu mới = `blank(newSize)`, **giữ** `critters` (công tắc con vật, không phải vật thể; gấu vẫn cần lều), xoá `zones`, `nextId` không giảm. "Về mặc định" từ `s`/`l` đưa về đảo hôm nay (`m`). | R§2 "đổi cỡ xoá toàn bộ vật thể"; spec 7.5 không nói về con vật/khu/`nextId`. | 8 |
| Q6 | Camera: trang mở mỗi cỡ ở **zoom nhà** `zHome = max(1, LW_cỡ / LW_m)` (ô to bằng ô của đảo vừa; `l` ≈ 1,26, `s` = 1 — đảo nhỏ vừa khung, ô to hơn), nhìn giữa đảo; thu được về 1 (cả đảo); `zoomMax = 4 · max(1, LW_cỡ / LW_m)`. Hình nền: luôn zoom 1, cả đảo vừa khung. | R§2 "kéo xem tới hết mép" chỉ có nghĩa khi đảo lớn hơn màn hình; giữ cảm giác cỡ ô quen thuộc. | 6 |
| Q7 | `kMax = min(4, 4·√(LW_m·LH_m / (LW·LH)))` (`l` ≈ 3,59 từ Task 12, khung 1232 × 1038; trước đó ≈ 3,24); quá đó trình duyệt phóng kiểu pixel như hôm nay. | Spec 4.6, giữ mỗi canvas ≤ 16,4 MP. | 2, 6 |
| Q8 | `LANDING`: `s [5, 7]`, `l [−4, 7]`; `DEN`: `s [29, 8]`, `l [35, 8]` (độ lệch của `m` so với tâm nhân `R_cỡ/R_m`, làm tròn; ô không qua test thì lấy ô qua test gần nhất và ghi lại; Task 12: cả bốn qua nguyên như thế; Task 1 là `s [3, 7]`/`[30, 8]`, `l [−6, 7]`/`[37, 8]`). | Spec không nói; GĐ5 thay `LANDING` bằng bến thuyền. | 1, 12 |
| Q9 | `FRAME[s|l]` = hộp màn hình của đất cỡ đó cộng **đúng lề của khung `m`** quanh đất `m` (trái, phải, trên, dưới; `FH` cùng cách). Ghim thành hằng số. | Spec 1 chỉ nói "hằng số theo cỡ"; cùng lề thì món cao nhất đặt được ở `m` cũng vừa khung ở mọi cỡ. | 2 |
| Q10 | Chạm (R§1/R§9 nói không cảm ứng; sổ GĐ2/GĐ3 dời "chạm" sang GĐ4a): **tối thiểu cho màn cảm ứng của máy tính và máy tính bảng nằm ngang**, không điện thoại. Trong chế độ xây: một ngón = chuột trái của công cụ (chạm chọn/đặt; kéo dời món, quét sàn/tường); một ngón trên nền trống ở công cụ Chọn = kéo camera (không kéo khung); hai ngón = pinch/kéo camera, huỷ nét đang kéo (không lệnh). Nút **Chọn nhiều** trong bảng thay Shift; nút **Nhân bản** trong thuộc tính. Dưới `narrowMq` (điện thoại) nút Xây dựng ẩn. | Pinch xem đã có (`CameraLogic.pinch`); phạm vi nhỏ nhất làm chế độ xây dùng được bằng tay mà không mở phạm vi điện thoại R§9 loại trừ. | 9 |
| Q11 | Ngân sách đảo lớn: `town('l')` ở trần của `l` (480 món, 38 bàn, 144 cây, 24 đèn, 14 ghế đá từ Task 12; trước đó 600, 48, 180, 30, 18) giữ **cùng** cổng của spec 9 cho "nặng nhất (400 món, 32 bàn)": p50 ≤ 9 ms, p95 ≤ 12 ms, ≤ 45.000 lệnh trang, ở zoom nhà **và** zoom 1. | PO nâng trần `l` lên 600 sau khi spec viết ngân sách; ưu tiên số một là hiệu năng nên không nới. | 4, 11 |
| Q12 | Khoá nháp: "tươi" đo bằng đồng hồ đơn điệu của tiến trình server; `at` trên file chỉ để hiện. Khoá server mới đọc thấy (sau khởi động lại) tươi thêm một `LOCK_MS` kể từ lúc đọc thấy. | Đồng hồ tường lùi (NTP, ngủ máy) làm khoá sống mãi hoặc chết ngay; tab đang giữ lưu lại trong `HOLD_MS` 20 s nên không ai mất việc. | 10 |
| Q13 | Tự trượt khi kéo: dải 32 px sát mép vùng nhìn (trừ bảng), tốc độ tới 12 px mỗi khung theo độ sâu vào dải, chỉ khi đang kéo (dời món, bóng đặt, nét sàn/tường/lối). | R§2; số theo cảm giác kéo chuột hôm nay (`PAN_PX` 48 mỗi phím). | 6 |

**Bảng giới hạn theo cỡ** (PO; sổ GĐ2; PO 23/11, Task 12: `s` và `l` thấp đi một phần năm): `s` 200 món / 16 bàn / 64 cây / 10
đèn / 6 ghế đá; `m` 400 / 32 / 120 / 20 / 12; `l` 480 / 38 / 144 / 24 / 14 (Task 3: `s` 250 / 20 / 80 / 12 / 8; `l` 600 / 48 /
180 / 30 / 18). "Cây" là nhóm `plant` (cây, bụi, nấm, chậu, cây lớn event); "đèn" là nhóm `lamp`; ghế đá là
`max` của định nghĩa `bench` (nhóm `total`).

## Ràng buộc chung

- Mọi ràng buộc ở "Ràng buộc chung" của lộ trình và của GĐ3: module `web/` ≤ 700 dòng, dòng ≤ 120 ký tự, `npx --yes
  prettier@3.3.3 --write` trên file `web/` đã sửa, module mới vào đồ thị import của `web/main.js` và/hoặc
  `web/assets-main.js`, chữ qua `tr()` đủ 7 bảng (vi en ja ko zh es th), module thuần (`layout-*`, `build-*`, `catalog-*`,
  `island-land*`) không import `office-scene.js`/React/DOM và chạy trên Node 18, không push, không đụng cổng 4317,
  `~/.claude-terrarium`, `~/.claude/sessions`; dừng tiến trình theo PID; công cụ dùng `__office.useLayout(doc)`.
- **Hiệu năng là ưu tiên số một (R§1, PO).** Mỗi khung hình (vòng vẽ, bước agent/chó/thú, lớp phủ, cắt nút, tự trượt):
  không cấp phát theo món/agent/ô/nút (không mảng, đối tượng, closure, chuỗi mới; dùng lại bộ đệm), không dựng Map/Set,
  không nối chuỗi làm khoá, không `getImageData`/`shadowBlur`/filter/gradient/canvas mới. Mọi thứ suy từ layout hay từ cỡ
  tính một lần mỗi `Built` (hoặc mỗi cỡ, nhớ trong module), không theo khung hình hay theo chuột nhúc nhích. Logic: O(ô +
  món) mỗi lệnh. Đổi cỡ là một lần dựng không `prev` và một lần vẽ lại ảnh nền, chỉ khi chốt.
- **Cỡ vừa không đổi một bit.** `landOf('m')` là đúng `buildIsland({ W: 27, H: 14 })`; `LayoutFrame.of('m')`, `kMax` của `m`
  (= 4), zoom nhà của `m` (= 1) và cắt nút ở zoom 1 (không cắt gì) giữ mặc định y hệt GĐ3: op-log `scene-oplog` và golden
  bằng nhau **từng bit** với `<base-gd3>`.
- **Mọi món đặt được thì thấy được, ở mọi cỡ (PO).** Quét `tests/placed-drawn.test.mjs` chạy trên cả ba cỡ; món cao đặt sát
  mép trên của đất phải vẽ trong khung hoặc bị `fit.frame` từ chối.
- **Đặt tới `max` thì về công cụ Chọn (PO)** dùng `maxOf(def, size)` và `limitsOf(size)`.
- **Chỗ có hành vi agent chỉ chạy khi được đặt (PO).** `blank('s'|'l')` không có toilet, góc hút thuốc, ghế đá, bàn → không
  chỗ chơi của chúng, agent đứng làm việc; hồ của đất (Q2) giữ chỗ tắm/câu như `blank('m')`.
- **Bảng Xây là một bảng bên phải (PO).** Nút đổi cỡ, nút Chọn nhiều, Nhân bản đều nằm trong bảng; không thêm thanh/hộp nổi.
- **Sau mỗi task:** `node --test tests/*.test.mjs` PASS (test thời gian chập chờn: chạy lại riêng file đó); không làm yếu
  khẳng định nào của test cũ (sửa dòng import thì được; thay test "`s`/`l` chưa có" của `layout-frame.test.mjs` bằng test
  thật là chủ ý của Task 2); fixture `scene-default.json`/`scene-oplog` **không** ghi lại ở GĐ4a.
- File sát trần: `dog-logic.js` 699, `island-life.js` 697, `office-draw-people.js` 688, `layout-rules.js` 642, `office.js`
  639, `shell-paint.js` 603 → code mới vào file mới; tại chỗ chỉ sửa dòng đọc. `island-land.js` 532: thêm ≤ 80 dòng, quá
  thì tách `web/island-land-size.js`.
- **Tên thật sau GĐ3** (dùng đúng các tên này): `Built = { rev: { all, land, shell, items, nav }, frame, island, holiday,
  shell, buildings, zones, zoneAt, entries, landing, desks, grid, items: [{ it, def, light }], byId, seats, spots,
  places: { stand }, critters, props, draw, issues, hidden, legacy }`; `LayoutBuild.build(layout, { events, own, prev })`;
  `BuildLand.make(layout, placed, issues, own, base)`, `BuildLand.{ LAND, DEN, LANDING }`; `IslandLand.buildIsland({ W, H
  })`, `IslandLand.trailsOf`; `LayoutFrame.{ M, of, fits }`; `LayoutDefault.{ make, blank, eventItems, HIDDEN }`;
  `LayoutOps.reset(doc, 'default' | 'blank')`; `LayoutRules.{ check, fits, counts, RULES }`; `Catalog.{ LIMITS, maxOf,
  problems, placeable }`; `EditState.reduce` (`confirm: 'default' | 'blank' | 'cancel'`, `atMax`), `EditPanel` (`data-panel`
  `head | tools | status | main | view | animals | island`), `EditThumb.{ of, sprite }`; `CameraLogic.{ clamp, zoomAt, panBy,
  pinch, renderScale, ZOOM_MAX }`; `camBox() → { stageW, stageH, ox, oy, cw, ch }`; `SceneLayout.withBuilt`; `staticDraw`,
  `NODE_DRAW` (`office-draw-static.js`), vòng đi nút `office-draw-walk.js`; `createLayoutStore` (`LOCK_MS`, `heldBy`).

## Tên mới chốt ở GĐ4a (mọi task dùng đúng các hình dạng này)

```js
// web/island-land.js — thuần
IslandLand.SHAPES = { s: { cx: 18.5, cy: 7, R: 16, K: 21.5 }, m: { cx: 18.5, cy: 7, R: 23, K: 30.5 },
                      l: { cx: 18.5, cy: 7, R: 26, K: 34.5 } }                  // Q1 (Task 12); m = centre(27, 14) hôm nay
IslandLand.SHIFT = { s: { lake: [-7, -7], mountain: [7, 7] }, m: { lake: [0, 0], mountain: [0, 0] },
                     l: { lake: [3, 3], mountain: [-3, -3] } }                  // Q2: (ΔR, ΔR) và (−ΔR, −ΔR)
IslandLand.landOf(size) → Island   // nhớ theo cỡ trong module (không bao giờ ghi vào); m: buildIsland({ W: 27, H: 14 });
                                    // s, l: cùng các trường của Island với spots [], decor [], lamps [], paths trailsOf([]),
                                    // hồ (pond, waterfall, pavilion, lotus, duckweed, ducks, rest) và núi (cells, pool,
                                    // peaks, gap, rim…) của m dời theo SHIFT
// web/build-land.js — thuần
BuildLand.LAND = { s: { office: null }, m: { office: { W: 27, H: 14 } }, l: { office: null } }
BuildLand.LANDING = { s: [5, 7], m: [-1, 7], l: [-4, 7] }; BuildLand.DEN = { s: [29, 8], m: [33, 8], l: [35, 8] }  // Q8
BuildLand.anchors(island) → { 'scenery.lake.l': [x, y], 'scenery.mountain.l', 'scenery.falls', pavilion }  // nay export
// web/layout-frame.js — thuần
LayoutFrame.of(size) → { LW, LH, OX, OY, FH }        // s, l: hằng số ghim (Q9); m: M như hôm nay
LayoutFrame.MARGIN = { left, right, top, bottom, fit }  // lề của M quanh hộp màn hình của đất m
LayoutFrame.kMax(frame) → number                     // Q7; m → 4
// web/catalog.js — thuần
Catalog.SIZE_LIMITS = { s, m /* = LIMITS */, l }     // bảng đóng băng theo cỡ (bảng trên + các nhóm không đổi)
Catalog.limitsOf(size = 'm') → SIZE_LIMITS[size]
Catalog.maxOf(def | id, size = 'm') → def.maxBy?.[size] ?? def.max  (Infinity: internal / id lạ)
def.maxBy = { s, l }                                  // tuỳ chọn; problems() kiểm (Task 3)
// Built thêm: size, limits (= Catalog.limitsOf(size)), draw.box (Float32Array 4·n, Task 7)
// web/layout-ops.js
LayoutOps.resize(doc, size) → doc                     // Q5: blank(size) + critters của doc, nextId = max(doc.nextId, …)
// web/edit-state.js
action { type: 'reset', how: 'size', size } → confirm 'size', confirmSize; confirmYes → commit(resize), tool 'select'
view.multi: boolean                                   // Q10: chạm/nhấp thêm-bớt chọn như Shift
// web/camera-logic.js — thuần
CameraLogic.home(frame, b) → cam                      // Q6
CameraLogic.zoomMax(frame) → number                   // Q6; m → 4 = ZOOM_MAX
CameraLogic.renderScale(clientW, dpr, z, LW, kMax = 4)
CameraLogic.edgePan(px, py, b, out) → out | null      // Q13; out = [dx, dy] dùng lại
// camBox() thêm zMax; clamp/zoomAt/pinch đọc b.zMax ?? ZOOM_MAX
// web/draw-cull.js — thuần (Task 7)
DrawCull.boxes(draw, built) → Float32Array            // hộp màn hình logic (px khung) của mỗi nút, một lần mỗi Built
DrawCull.view(cam, b, frame, out) → out | null        // vùng nhìn theo px khung; null khi cả khung trong vùng nhìn
DrawCull.off(boxes, i, view) → boolean
```

## Bàn giao từ GĐ3 (và GĐ2) cho GĐ4a

| # | Việc | Ở đâu | Task |
|---|---|---|---|
| D0 | Vòng sửa cuối GĐ3 (I1 tường không `st`, M1 tài liệu rỗng, M2 trần `zones`/tên project, M5 test thời gian) đã commit; nhánh `claude/island-builder-gd4a` từ đầu đó; ghi `<base-gd3>` golden và đo nền hiệu năng (mặc định 3 cảnh, `heavy()`, `town()`) ở đầu nhánh; ghi vào dòng này | `tools/golden.mjs`, `tools/perf-frame.mjs` | trước Task 1 |
| D1 | `LAND`, `LANDING`, `DEN` theo cỡ (kế hoạch GĐ3 "Đẩy sang → GĐ4a") | `build-land.js`, `island-land.js` | 1 |
| D2 | `LayoutFrame.of('s'|'l')` ném lỗi "phase 4a" | `layout-frame.js` | 2 |
| D3 | `build` dựng mọi cỡ thành `m` kèm issue `size`; `blank(size)` cỡ khác `m` "chưa giữ gì" | `layout-build.js:215-220`, `layout-default.js:214-226` | 2 |
| D4 | `maxOf(def, size)` và bảng giới hạn theo cỡ (sổ GĐ2, Kiet 21/11) | `catalog.js`, mọi người đọc `Catalog.LIMITS` | 3 |
| D5 | `town()` trên đảo lớn | `tools/fixtures/town-layout.js` | 4 |
| D6 | Canvas cảnh chỉ đổi cỡ khi `k` đổi (`office-draw.js:263-268`): khung đổi mà `k` giữ → canvas sai cỡ | `office-draw.js` | 5 |
| D7 | `kMax`, cắt nút ngoài vùng nhìn, ảnh nền dán theo hình chữ nhật nguồn (spec 4.6, đòn bẩy 4) | `camera-logic.js`, `office-draw*.js` | 6, 7 |
| D8 | `setsOf` của kế hoạch `ShellPaint` O(dải²) (final review M3: "đợi GĐ4a, đảo lớn") | `shell-paint.js:158` | 7 |
| D9 | Đổi cỡ trong chế độ xây (spec 7.5, R§2) | `layout-ops.js`, `edit-state.js`, `edit-panel.js` | 8 |
| D10 | Chạm: "touch tap" (sổ GĐ2 Task 16, hoãn), "touch / sizes" (final review GĐ3) | `office-build-input.js`, `office.js` | 9 |
| D11 | 15b m5: mỗi thẻ kho `withBuilt` hai lần (14 thẻ = 28 lần `adopt`) → một lượt cho cả bảng | `edit-thumb.js:35` | 9 |
| D12 | 15b m7: thẻ Gờ kính gần như vô hình | `edit-thumb.js` | 9 |
| D13 | 15b m8: tab "Xây dựng" trùng tên chế độ Xây | `web/i18n/*.js` `build.group.build` | 9 |
| D14 | `?` mở bảng phím khi hộp xác nhận đang mở: chưa có test | `office-build-input.js` | 9 |
| D15 | Bảng bị cắt dưới 450 px chiều cao | `edit-panel.js` | 9 |
| D16 | Khoá nháp "tươi" theo đồng hồ tường (sổ GĐ2 Task 11) | `lib/layout-store.js:233-236` | 10 |
| D17 | `TAP` của trang /assets đo lúc nạp module từ `PropUse.DARK` (cũ sau khi `adopt` 32 bàn) (sổ GĐ2 Task 4) | `web/assets-cat-rooms.js:72` | 10 |
| D18 | `pairOk` cấp phát trong `fits()` mỗi lần chuột nhúc nhích (GĐ3 T9 M5: "perf-first, làm ở GĐ4a") | `layout-rules-shell.js`, `layout-rules.js:443` | 10 |
| D19 | Lệnh vẽ của đồ vật trên `town()` (op-log node 60–66k; cổng trang 22–25k đạt) | `office-draw-*.js` | 11 (chỉ khi cổng `l` cần) |

Các dòng của sổ thuộc GĐ4b, GĐ5, Hub: ở mục "Đẩy sang giai đoạn sau".

---

## Nửa 4a-A — đất, khung, giới hạn theo cỡ (thuần, không UI)

### Task 1: Đất ba cỡ — `IslandLand.landOf`, `BuildLand.LAND/LANDING/DEN` theo cỡ

**Files:** Create `tests/island-land-sizes.test.mjs`; Modify `web/island-land.js` (`SHAPES`, `SHIFT`, `landOf`; `buildIsland`
nhận `{ shape }` không văn phòng — tách `web/island-land-size.js` nếu thêm quá 80 dòng), `web/build-land.js` (`LAND`,
`LANDING`, `DEN` theo cỡ; `make` gọi `IslandLand.landOf(layout.size)`; export `anchors`), `tests/build-spots.test.mjs`
(`DEN` có ba cỡ: sửa dòng khẳng định bằng nhau thành có `m: [33, 8]`)

**Interfaces:** như "Tên mới chốt". `landOf('m')` **là** `buildIsland({ W: 27, H: 14 })` (cùng kết quả, không đổi thuật toán).
`landOf('s'|'l')`:
1. **Ô:** `hexOut(x, y, SHAPES[size], true) ≤ 0,5` trên hộp `cx ± (R + 3)`, `cy ± (R + 3)`; cắt/lấp mũi một ô như hôm nay
   (bỏ điều kiện "không bao giờ khối văn phòng" vì không có văn phòng); không `annexLand`.
2. **Hồ:** lấy hồ của `landOf('m')` (`pond`, `waterfall`, `pavilion`, `lotus`, `duckweed`, `ducks`, `rest`) dời
   `SHIFT[size].lake` — mọi toạ độ ô và điểm; cấu trúc dữ liệu mới, không chia sẻ với `m`.
3. **Núi:** `mountainOf` của `m` dời `SHIFT[size].mountain` (ô, `pool`, `peaks`, `gap`, viền); thêm mọi ô đất "phía sau dãy"
   theo đúng vị từ `behind` của `mountainOf` với đỉnh đã dời (không ai đứng nơi đỉnh che).
4. **Còn lại:** `list` (độ sâu mặt dưới theo `hexN` của hình mới), `depth`, `bounds`, `shape = SHAPES[size]`, `spots: []`,
   `decor: []`, `lamps: []`, `paths: IslandLand.trailsOf([])`.

- [ ] **Bước 1:** test hỏng trước (`island-land-sizes.test.mjs`): `landOf('m')` `deepEqual` `buildIsland({ W: 27, H: 14 })` và
  `tests/island-land.test.mjs` không đổi một dòng; số ô `s` trong `[0,55; 0,67] × 1.965`, `l` trong `[1,50; 1,68] × 1.965`;
  mọi ô trong `±LayoutSchema.LIMITS.CELL`; ô hồ, ô núi, ô hồ dưới núi ⊂ ô đất; mặt trước `(x, y + 1)` của ô thác không phải
  đất; ô hồ của `s`/`l` = ô hồ `m` dời `SHIFT.lake` (mặt nạ `scenery.lake.l` đứng nguyên), ô núi ⊇ ô núi `m` dời (mặt nạ
  `scenery.mountain.l` nằm trong đất); mọi ô đất phía sau dãy (vị từ `behind`) thuộc núi; `LANDING[size]` là ô cỏ đứng
  được, không thuộc hồ/núi, cách bờ ≥ 1, tới được chỗ tắm bằng lưới đi lại của `blank(size)` (Task 2 bật phần này);
  `DEN[size]` là ô đất; hai lần `landOf` cùng cỡ là cùng một đối tượng (nhớ), `landOf` không ghi vào đối tượng của `m`.
  Ô nào trong `LANDING`/`DEN`/`SHIFT` không qua: lấy ô qua gần nhất (Manhattan, hoà `(y, x)`) và ghi vào header
  `build-land.js` cùng lý do.
- [ ] **Bước 2:** cài đặt; đo: `landOf('l')` lần đầu ≤ 20 ms, `landOf('s')` ≤ 10 ms (trung vị 9, sau khi `m` đã nhớ). Op-log
  mặc định không đổi. Commit `feat: the land of three sizes: the hexagon by size, today's lake and mountain moved whole`.

### Task 2: Khung theo cỡ, `kMax`; `build` dựng `s`/`l`; `blank(size)` giữ cảnh của đất

**Files:** Create `tests/layout-sizes.test.mjs`, `tests/frame-derive.mjs` (chỉ test dùng: hộp màn hình của đất theo cách
`SkyLogic.sceneFrame`, không tường); Modify `web/layout-frame.js` (`of` ba cỡ, `MARGIN`, `kMax`), `web/layout-build.js` (bỏ
nhánh `size !== 'm'` và issue `size`; `built.size`, `built.limits`), `web/layout-default.js` (`blank(size)` cho `s`/`l`:
các món `KEPT` tại `BuildLand.anchors(landOf(size))`, cùng id `lake`, `mountain`, `falls`, `pavilion`, `fish`, ghế câu
`hide` như `m`), `web/layout-rules.js` (bỏ mã `size` khỏi `RULES` nếu có; chỉ dòng đọc), `tests/layout-frame.test.mjs`
(thay test "chưa có")

**Interfaces:** `LayoutFrame.of('s'|'l')` = hằng số đóng băng tính một lần bằng `tests/frame-derive.mjs` (hộp màn hình của
`landOf(size)` + `MARGIN`; `FH` cùng cách tính của `m`) rồi chép vào `layout-frame.js` với chú thích cách tính; `MARGIN` chép
từ `M` và hộp của đất `m`. `kMax(frame)` theo Q7. `built.size = layout.size`; `built.limits = Catalog.limitsOf(size)`
(Task 3 thêm hàm; ở task này tạm `Catalog.LIMITS` cho `m`, không đổi người đọc). `blank('m')` giữ đúng `keptJson` hôm nay.

- [ ] **Bước 1:** test hỏng trước: `of('m')` vẫn 1104 × 931 / 368 / 202 / 834; `of('s')`, `of('l')` `deepEqual`
  `derive(landOf(size))`, `of('s').LW < 1104 < of('l').LW`; mọi ô đất của cỡ đó nằm trong khung (`LayoutFrame.fits`);
  `kMax(of('m')) === 4`, `kMax(of('l'))` ∈ (3; 3,4), `kMax(of('s')) === 4`; `build(blank('s'))` và `build(blank('l'))` (`own`
  true và false): không ném, `built.frame` của đúng cỡ, `built.size`, 0 issue dựng, `LayoutRules.check` 0 `reject`/`pending`
  (lưu được); `blank('m')` không đổi (`deepEqual` bản GĐ3); `scene-oplog` mặc định bằng từng lệnh. `build(blank('l'))` lạnh
  (cả `landOf`) ≤ 70 ms, có `prev` ≤ 20 ms.
- [ ] **Bước 2:** chỗ chơi (PO "chỉ khi đặt"): `built.spots` của `blank('s'|'l')` chỉ có `act ∈ { bath, fish }` (của hồ, như
  `blank('m')`); `places.stand` không rỗng; `DOOR` = `LANDING` của cỡ. Commit
  `feat: frames and kMax per size; small and large islands are built, blank keeps their land's scenery`.
- Phán quyết (review Task 2, m1): "lạnh" = sau khi trang khởi động (mặc định đã dựng, `landOf('m')` đã nhớ), dựng
  `blank('l')` với `own: true`, `landOf('l')` tính trong thời gian đo (≈ 43 ms); tiến trình lạnh hoàn toàn ≈ 68 ms không là cổng.

### Task 3: Giới hạn theo cỡ — `limitsOf`, `maxOf(def, size)`, mọi người đọc

**Files:** Create `tests/limits-size.test.mjs`; Modify `web/catalog.js` (`SIZE_LIMITS`, `limitsOf`, `maxOf(d, size)`,
`problems()` kiểm `maxBy`), `web/catalog-office.js` (`desk`, `pot`, `lamp.desk` `maxBy`), `web/catalog-outdoor.js` (`tree`,
`bush`, `mushroom`, `lamp`, `bench` `{ s: 8, l: 18 }`, `rock` `{ s: 38, l: 90 }`), `web/layout-rules.js` (`limits`, `check`,
`fits` đọc `built.limits`/`limitsOf(doc.size)`, `maxOf(def, size)`; chỉ dòng đọc), `web/layout-op-base.js` (`overMax`),
`web/edit-state.js` (`atMax`), `web/edit-inventory.js` (`whyOff`, `max` thẻ), `web/edit-panel.js` (`counts`),
`web/edit-text.js` (nếu đọc `LIMITS`), `web/assets-ui-place.js:101` (trang /assets: "nhỏ 250 · vừa 400 · lớn 600" và `maxBy`),
`web/i18n/*.js` (`assets.place.limit.sizes`)

**Interfaces:** như "Tên mới chốt". `SIZE_LIMITS.s = { ...LIMITS, total: 250, desk: 20, plant: 80, lamp: 12 }`,
`SIZE_LIMITS.l = { ...LIMITS, total: 600, desk: 48, plant: 180, lamp: 30 }`, `m === LIMITS` (đóng băng). `maxBy` đặt cho
mọi định nghĩa mà `max === LIMITS[limit]` (bằng trần nhóm của cỡ đó), cho `bench` và `rock` (Q3). `problems()`: khoá của
`maxBy` ⊂ `{ s, l }`, số nguyên ≥ 1, `maxBy[size] ≤ limitsOf(size)[limit]` khi `limit ≠ 'total'`, và mọi định nghĩa có
`max === LIMITS[limit]` đều có `maxBy` (để không định nghĩa nào quên theo cỡ). Ngoài `layout-rules`, mọi người đọc trước đây
dùng `Catalog.LIMITS`/`maxOf(def)` nay truyền cỡ của tài liệu nháp (`s.draft.size`) hay của `built.size`.

- [ ] **Bước 1:** test hỏng trước: `limitsOf` ba cỡ đúng bảng PO; `maxOf('bench', 's') === 8`, `maxOf('desk', 'l') === 48`,
  `maxOf('rock', 's') === 38`, `maxOf('pantry.fridge', 's') === 3`, `maxOf('block.church', 'l') === 1`; `problems()` báo một
  định nghĩa giả `max 120 limit plant` thiếu `maxBy` và một `maxBy.s 90 > 80`; trên `blank('s')`: 20 bàn qua, bàn thứ 21 →
  `fits` và `check` ra `limit.desk { max: 20 }`, `LayoutOps.addItem` từ chối, thẻ kho xám `limit.desk`, bộ đếm bảng hiện
  `20/20` đỏ; đặt ghế đá thứ 8 ở công cụ đặt → sau lệnh `tool === 'select'`, không `placing` (PO); cùng chuỗi trên `blank('l')`
  qua 48 bàn; trên `m` mọi con số như GĐ3 (test cũ không đổi).
- [ ] **Bước 2:** đo: `LayoutRules.check` trên `heavy()` không chậm hơn GĐ3 quá 5%. Commit
  `feat: item limits by island size: 250, 400 and 600 pieces, desks, plants, lamps and benches with them`.

### Task 4: Fixture — `town(size)` ở trần của mỗi cỡ

**Files:** Create `tools/fixtures/town-s-eval.js`, `tools/fixtures/town-l-eval.js`, `tools/fixtures/town-l-fit-eval.js`
(cùng `town('l')`, camera zoom 1); Modify `tools/fixtures/town-layout.js` (`town(size = 'm')`), `tests/town-layout.test.mjs`

**Interfaces:** `town('m')` **không đổi một byte** (JSON so với GĐ3). `town('l')` từ `blank('l')`: bốn toà của `town('m')`
dời theo ô nguyên nếu đất cần (ghi toạ độ mới vào header), thêm toà **E** (tây, phẳng, 16 bàn, tường gỗ, 1 cửa) và lối
`tiles` nối E; rồi lấp như `town('m')` tới trần của `l`: 48 bàn, `plant` 180, `lamp` 30, `bench` 18, đá tới `max` hoặc tổng.
`town('s')` từ `blank('s')`: toà A' (nền nâng, 12 bàn, bậc thang) và D' (pantry, toilet áp mép đông), 20 bàn, rồi lấp tới trần
của `s`. Mỗi file `*-eval.js` sinh bằng `node tools/fixtures/town-layout.js` như hôm nay (test hỏng khi cũ); 32 agent mô
phỏng (`l`: 48).

- [ ] **Bước 1:** test hỏng trước: `town()` `deepEqual` bản GĐ3; `LayoutSchema.clean(town(size)).ok`, < 40 KB (`l`: < 60 KB,
  ghi lý do); `LayoutRules.check` 0 `reject`/`pending`, mọi chỗ ngồi tới được; `town('l')`: `desk 48`, `plant 180`, `lamp 30`,
  `bench 18`; `town('s')`: `desk 20`, `plant 80`, `lamp 12`, `bench 8`; tổng đạt hay "nhiều nhất vừa" ghi trong header như GĐ3
  (Q4: chỗ trống là giới hạn thật). Dựng `town('l')` ≤ 70 ms lạnh, ≤ 20 ms có `prev`; `check` ≤ 2 ms; `bfs` lộ trình dài nhất
  ≤ 1,5 ms (`tests/bfs-time.test.mjs` thêm `town('l')`).
- [ ] **Bước 2:** đo nền node (`tests/heavy-calls.mjs` thêm `town('s')`, `town('l')`) vào `tools/README.md`. Commit
  `test: a town at every size's limits, a fifth building on the large island`.
- Phán quyết (Task 4): ngưỡng dựng lạnh của `l` theo diện tích đất: ≤ 110 ms (70 × diện tích `l`/`m` ≈ 1,59); `s`, `m` giữ ≤ 70 ms; có `prev` ≤ 20 ms và `check` ≤ 2 ms giữ nguyên mọi cỡ.

**Điều kiện xong 4a-A:** mặc định: op-log và golden y hệt; `blank` và `town` của ba cỡ dựng và qua luật; giới hạn theo cỡ ở
mọi người đọc.

---

## Nửa 4a-B — cảnh đổi khung, camera, cắt nút

### Task 5: Cảnh theo khung của `Built` lúc chạy

**Files:** Create `tests/scene-sizes.test.mjs`; Modify `web/office-draw.js` (canvas cảnh đổi cỡ khi `Math.round(LW·k)` hay
`Math.round(LH·k)` khác cỡ hiện có, không chỉ khi `k` đổi, D6; `renderK` truyền `kMax`), `web/office-render.js` (khoá render
của khung bọc theo `LW/LH/FH` để bố cục đổi khi khung đổi), `web/sky-render.js`/bộ nhớ ảnh nền (khoá thêm khung),
`web/edit-overlay.js` (đã đọc `built.frame`: chỉ test), `tests/adopt-diff.test.mjs`, `tests/adopt-poison.test.mjs`,
`tests/placed-drawn.test.mjs` (ba cỡ)

**Interfaces:** đổi cỡ đi qua `adopt(built)` như mọi lệnh; mọi bộ nhớ khoá theo khung (`island-art.js` đã khoá theo
`frame`) hay theo `rev.land` (khoá đất có `size`). `onBuilt(prev, next)` khi `prev.frame` khác `next.frame`: camera về
`CameraLogic.home` (Task 6 nối), `this.k = null` để lượt vẽ sau tính lại.

- [ ] **Bước 1:** test hỏng trước: vi sai (`adopt-diff`): nạp module một lần, `adopt` lần lượt `blank('s')`, `town('l')`,
  mặc định; op-log mỗi cái bằng op-log của tiến trình mới được tiêm tài liệu đó trước khi nạp; đầu độc (`adopt-poison`):
  `town('l')` rồi `blank('s')`, đóng băng bản đầu, 600 bước mô phỏng 16 agent + một lượt vẽ không ném; canvas cảnh giả: đổi
  `m → l` cùng `k` → `width = round(LW_l·k)`; `l → m` → về 1104·k; quét đặt-được-thấy-được (`placed-drawn`) chạy trên `s`
  và `l` ở 20/7 và 20/12 (mỗi định nghĩa đặt ở chỗ hợp lệ, có lệnh vẽ của món, trong khung); món cao nhất (`block.church`,
  `tree`) ở ô hợp lệ cao nhất trên màn hình của mỗi cỡ: vẽ trong khung hoặc `fit.frame` từ chối.
- [ ] **Bước 2:** 6 cảnh × 0/16 agent trên `blank('s')`, `blank('l')`, `town('l')` vẽ không ném, không lệnh ngoài khung
  quá lề; mặc định op-log y hệt. Commit `fix: the scene follows its Built's frame when the island's size changes`.

### Task 6: Camera theo cỡ; tự trượt khi kéo; hình nền vừa cả đảo

**Files:** Modify `web/camera-logic.js` (`home`, `zoomMax`, `renderScale(…, kMax)`, `edgePan`; `clamp`/`zoomAt`/`pinch` đọc
`b.zMax`), `web/office-draw.js` (`camBox` thêm `zMax`; `renderK` với `LayoutFrame.kMax(built.frame)`), `web/office-build.js`
hoặc mixin mới `web/office-build-pan.js` (tự trượt trong vòng khung khi đang kéo), `tests/camera-logic.test.mjs`,
`tests/office-build.test.mjs`

**Interfaces:**
- `home(frame, b)`: `z = clamp(frame.LW / LayoutFrame.M.LW, 1, zoomMax(frame))`; `tx, ty` đặt điểm giữa của hộp đất (`island
  .shape.cx, cy` chiếu qua `PG`) vào giữa `stageW × stageH`, rồi `clamp`. `m` → `{ z: 1, tx: 0, ty: 0 }` (như hôm nay).
- Hình nền (`this.wallpaper`): luôn zoom 1 (không gọi `home`); `renderScale` với `kMax` (màn 2880 px: `k = 2880 / LW_l` ≈ 2,1
  < `kMax`).
- `edgePan(px, py, b, out)`: con trỏ trong dải 32 px của `[0, stageW] × [0, stageH]` → `out = [dx, dy]` (tới 12 px, tuyến tính
  theo độ sâu), ngoài dải → `null`. Gọi một lần mỗi khung từ vòng vẽ khi `edit.drag` (dời món, nét `rect`/`line`) hay công cụ
  đặt có bóng và nút chuột/ngón đang giữ: `panBy`, rồi `buildPoint` với toạ độ con trỏ cuối (một lần mỗi khung, không mỗi sự
  kiện) để bóng/nét theo ô dưới con trỏ. 0 cấp phát mỗi khung (dùng lại `out` và bản ghi sự kiện cuối).
- Mũi tên/WASD giữ `PAN_PX`; kéo camera ở zoom nhà tới hết mép đảo (đã có trong `clampAxis`: chỉ test).

- [ ] **Bước 1:** test hỏng trước: `home(of('m'))` là `{ z: 1, tx: 0, ty: 0 }`; `home(of('l'))` `z = LW_l / 1104` (≈ 1,26),
  điểm giữa đảo ở giữa vùng nhìn; `zoomMax(of('l')) = 4 · LW_l / 1104`, `zoomAt` không quá nó, không dưới 1; từ zoom nhà `l`, `panBy` lặp về bốn hướng
  tới khi dừng → bốn mép hộp đất lần lượt nằm trong vùng nhìn (tới hết mép); `renderScale(…, kMax 3,2)` không quá 3,2, `m`
  như cũ (mọi test cũ không đổi); `edgePan` ở 0, 16, 31, 32 px; 120 khung kéo món giữ ở mép phải trên `town('l')` (office giả)
  → camera trượt, bóng theo ô, 0 lần dựng, 0 cấp phát (bẫy `Array`/`Object` như test GĐ3); không kéo → 0 trượt.
- [ ] **Bước 2:** commit `feat: the camera by island size: a home zoom, pan to every shore, slide at the edge while dragging`.

### Task 7: Cắt nút ngoài vùng nhìn; ảnh nền dán theo hình chữ nhật nguồn; `setsOf` theo hàng

**Files:** Create `web/draw-cull.js`, `tests/draw-cull.test.mjs`; Modify `web/office-draw-walk.js` (bỏ qua nút/nhân vật ngoài
vùng nhìn), `web/office-draw.js` (một `DrawCull.view` mỗi khung; ảnh nền `drawImage` 9 tham số theo vùng nhìn), `web/office-
draw-static.js` (gọi `DrawCull.boxes` một lần mỗi `Built`), `web/shell-paint.js` (`setsOf` gom đoạn theo hàng và cột, D8; chỉ
dòng đọc, phần mới vào `web/shell-art.js` nếu quá 610 dòng)

**Interfaces (chốt ở đây):**
- **Hộp nút** (px khung logic): từ hình chữ nhật `[x0, x1] × [y0, y1]` của nút: `sx ∈ [(x0 − y1)·16 + OX − r, (x1 − y0)·16 +
  OX + r]`, `sy ∈ [(x0 + y0)·8 + OY − h − top, (x1 + y1)·8 + OY + 8]`; `h` = `def.height` (tường: `WALL + 3`, khối: cao nhất
  của phần), `r` = `overhang` + nửa bề rộng nhân vật (`ACTOR_HALF`), `top` = 24 px lề an toàn (tuyết, đèn, nhãn). Nút không có
  hình chữ nhật (lượt phẳng, `loose`): không bao giờ cắt.
- **Vùng nhìn:** `DrawCull.view` trả `null` khi `cam.z ≤ 1 + 1e-6` và bảng không che (mặc định: không bao giờ cắt, op-log y
  hệt); không thì hình chữ nhật px khung của `camBox` qua phép biến đổi ngược của camera, nới 32 px.
- **Nhân vật:** cắt theo điểm chân ± 16/48 px trước khi chèn vào khe; bong bóng DOM không đổi.
- **Ảnh nền:** khi `view` khác `null`, dán `drawImage(img, sx·k, sy·k, sw·k, sh·k, sx, sy, sw, sh)` của vùng nhìn.
- `setsOf`: chỉ mục đoạn theo hàng (`y`) và cột (`x`) dựng một lần; kết quả **bằng hệt** bản cũ.

- [ ] **Bước 1:** test hỏng trước: mặc định ở zoom 1: `view === null`, op-log 6 cảnh y hệt; `town('l')` ở zoom nhà nhìn góc
  tây bắc: mọi nút bị bỏ có hộp ngoài vùng nhìn (vét cạn), mọi nút có lệnh vẽ trong vùng nhìn đều được vẽ (op-log cắt so
  op-log không cắt lọc theo hộp lệnh: không thiếu lệnh nào chạm vùng nhìn); lệnh canvas mỗi khung ở zoom 2 trên `town('l')`
  ≤ 45% của zoom 1; 600 khung `DrawCull` 0 cấp phát; `setsOf` trên mặc định, `heavy()`, `town()`, `town('l')` và tài liệu 1.536
  cạnh tường bằng hệt bản cũ, tài liệu 1.536 cạnh ≤ 5 ms (bản cũ ghi số).
- [ ] **Bước 2:** golden mặc định 12/12 bằng từng bit với `<base-gd3>`. Commit
  `perf: nodes, people and the island image off the view are not drawn; the strip plan by row and column`.

**Điều kiện xong 4a-B:** đổi `m → l → s → m` trong một phiên không ném, canvas đúng cỡ; đảo lớn kéo tới hết mép, tự trượt
khi kéo; hình nền vừa cả đảo; mặc định y hệt.

---

## Nửa 4a-C — editor

### Task 8: Đổi cỡ trong bảng Xây (mục Đảo)

**Files:** Modify `web/layout-ops.js` (`resize`), `web/edit-state.js` (`reset { how: 'size', size }`, `confirm 'size'`,
`confirmSize`, `confirmYes`), `web/edit-panel.js` (`island()`: hàng ba nút cỡ trên Về mặc định/Xoá hết), `web/edit-ui.js`
(câu hỏi `size`), `web/office-build.js` (camera về `home` sau lệnh đổi cỡ và sau undo/redo qua cỡ), `web/i18n/*.js`,
`tests/layout-ops.test.mjs`, `tests/edit-state.test.mjs`, `tests/edit-panel.test.mjs`

**Interfaces:** `LayoutOps.resize(doc, size)` → `{ ...LayoutDefault.blank(size), critters: doc.critters, nextId:
max(doc.nextId, blank.nextId) }`; cùng cỡ → `OpError('size.same')`. Hành động `reset { how: 'size', size }` → `confirm:
'size'`, `confirmSize: size`; `confirmYes` → `commit(resize)` (một mục `past`), `tool 'select'`, `placing null`, `sel []`;
undo trả tài liệu và cỡ cũ. Bảng: `data-act="size-s|size-m|size-l"`, nút cỡ đang dùng tắt và tô đậm, chú thích dưới nút
`tr('build.size.cap', { n })` (250/400/600). Hộp: `tr('build.size.title')`, `tr('build.size.warn')` ("Đổi cỡ đảo xoá toàn bộ
vật thể, kể cả sàn và tường. Hồ và núi giữ lại."), nút `tr('build.size.yes')`. Chỉ thành thật khi Xong (như mọi lệnh).

- [ ] **Bước 1:** test hỏng trước: `resize(mặc định, 'l')` → `LayoutSchema.clean` ok, `size 'l'`, `items` = `blank('l').items`,
  `critters` giữ, `nextId` không giảm, `check` 0 `reject`/`pending`; `resize` cùng cỡ → `size.same`; `reduce` hai bước (hỏi →
  có) → 1 mục `past`, `built.frame` của `l`; undo → `draft` `deepEqual` trước, `built.frame` của `m`; hỏi rồi Esc → không lệnh;
  bảng có `size-s|m|l` trong `data-panel="island"`, nút cỡ đang dùng tắt; `?` không mở bảng phím khi hộp cỡ đang hỏi (D14
  cùng chỗ).
- [ ] **Bước 2:** thử tay (cổng riêng, `HOME` tạm, trình duyệt tự động): đổi sang Lớn, xây một toà nhỏ, Xong; tải lại và mở hình
  nền → đảo lớn vừa khung; đổi về Vừa, Về mặc định, Xong → mặc định. Ảnh chụp bảng ở 1280 px. Commit
  `feat: change the island's size from the builder's Island section, asked first, one undoable edit`.

### Task 9: Chạm trong chế độ xây; bảng ở màn cảm ứng và màn thấp; ảnh kho

**Files:** Create `web/office-touch.js` (mixin: ngón tay trong chế độ xây; `office.js` 639 dòng), `tests/office-touch.test.mjs`;
Modify `web/office-build-input.js` (nhánh `pointerType`), `web/edit-state.js` (`cancelDrag`, `view.multi`),
`web/edit-panel.js` (nút Chọn nhiều; `(pointer: coarse)`: nút ≥ 36 px, nhãn chữ dưới biểu tượng công cụ; vùng giữa cuộn, bảng
không cắt dưới 450 px chiều cao, D15), `web/edit-props.js` (nút Nhân bản), `web/edit-thumb.js` (`batch`, D11; món mảnh phóng
2× trên nền tối, D12), `web/edit-inventory.js` (gọi `batch`), `web/office-render.js` (nút Xây dựng ẩn dưới `narrowMq`), `web/
i18n/*.js` (`build.group.build` đổi thành "Tường & cửa" ở 7 bảng, D13; `build.multi`, `build.duplicate`),
`tests/edit-panel.test.mjs`, `tests/edit-inventory.test.mjs`, `tests/office-build.test.mjs`

**Interfaces (Q10, chốt ở đây):**
- `pointerType 'mouse'`: như GĐ3, không đổi.
- `pointerType 'touch' | 'pen'`, một ngón: `down` như chuột trái của công cụ đang dùng, **trừ** công cụ Chọn trên nền trống
  (không món dưới ngón): kéo camera như công cụ Di chuyển (không kéo khung). Không có hover: `move` trước `down` không có;
  bóng đặt hiện tại chỗ ngón chạm, đi theo ngón, đặt khi nhấc (nếu `ok`); nhấc ngoài đảo → không lệnh.
- Ngón thứ hai xuống khi đang kéo: `buildDo({ type: 'cancelDrag' })` (bỏ `drag`, không lệnh, không mục `past`), rồi pinch của
  `office.js` như ngoài chế độ xây. Khi pinch đang chạy: không `move` nào tới `EditState`.
- `view.multi` (nút **Chọn nhiều** trong hàng công cụ, chỉ hiện khi `(pointer: coarse)` hoặc đã bật): chạm/nhấp món thêm-bớt
  chọn như Shift.
- `EditThumb.batch(host, defs)`: một lượt `withBuilt` vẽ mọi thẻ còn thiếu của danh sách đang hiện (nhớ theo `(def, f, rk,
  look)` như hôm nay).

- [ ] **Bước 1:** test hỏng trước (`office-touch.test.mjs`, office giả, sự kiện con trỏ giả): chạm một món ở công cụ Chọn → chọn
  nó; kéo một ngón trên món → 1 lệnh dời; kéo một ngón trên nền trống ở Chọn → camera dời, 0 khung chọn, 0 lệnh; công cụ Sàn
  kéo một ngón → 1 lệnh lát; đang kéo sàn mà ngón thứ hai xuống → 0 lệnh, `drag null`, camera theo pinch; đặt ghế bằng chạm →
  bóng tại ngón, nhấc → 1 lệnh; chuột: mọi test GĐ3 không đổi; `view.multi` + hai chạm → 2 món chọn; bảng: nút Nhân bản gửi
  `dup`; mở tab 14 thẻ chưa nhớ → `withBuilt` 1 lần (đếm), mọi thẻ có ≥ 1 lệnh vẽ, thẻ Gờ kính có ≥ 200 px khác nền; bảng ở
  1280 × 420 cuộn được, đầu bảng và Xong luôn thấy; nhãn tab mới đủ 7 bảng.
- [ ] **Bước 2:** thử tay với giả lập chạm của Chrome (`Emulation.setTouchEmulationEnabled`, cổng riêng) kịch bản: đặt bàn, kéo
  dời, lát sàn, pinch, Xong. Commit `feat: build with a finger: tap, drag and stroke, two fingers for the camera; the panel on
  touch screens`.

---

## Nửa 4a-D — nợ nhỏ và đo

### Task 10: Khoá nháp theo đồng hồ đơn điệu; `TAP` đo lúc vẽ; `fits` không cấp phát

**Files:** Modify `lib/layout-store.js` (`heldBy`, ghi nháp; `opts.mono`), `web/assets-cat-rooms.js` (`TAP`), `web/layout-
rules-shell.js` (`pairOk` không cấp phát), `web/layout-rules.js` (dòng gọi), `tests/layout-store.test.mjs`,
`tests/assets-logic.test.mjs` hoặc `tests/web-assets.test.mjs`, `tests/layout-rules-shell.test.mjs`

**Interfaces:**
- `createLayoutStore(opts)`: `opts.mono = () => performance.now()` (test tiêm). Trong bộ nhớ: `seen = { editor, at, mono }`.
  Ghi nháp của tab `T` → `seen = { T, at, mono() }`. `heldBy(tab)`: đọc nháp `d`; `d.editor === tab` → `null`; `seen` khác
  `(d.editor, d.at)` → `seen = { d.editor, d.at, mono() }` (khoá mới đọc thấy: tươi từ bây giờ, Q12); tươi khi `mono() −
  seen.mono < LOCK_MS`. `at` vẫn ghi và trả như cũ (hiển thị, tương thích).
- `TAP`: `tapOf()` dựng lại khi `PropUse.DARK` đổi danh tính (so tham chiếu, không cấp phát khi không đổi).
- `LayoutRulesShell.pairOk(built, a, b)`: không tạo mảng/đối tượng (dùng lại bản ghi), kết quả bằng hệt.

- [ ] **Bước 1:** test hỏng trước: đồng hồ tường giả lùi 1 giờ sau khi tab A lưu → tab B vẫn bị từ chối 409 cho tới 60 s
  đơn điệu rồi giành được; đồng hồ tường tiến 1 giờ → khoá A vẫn tươi tới 60 s đơn điệu; server mới (store mới) đọc nháp có
  `at` một ngày trước → tươi 60 s đơn điệu kể từ lúc đọc; `GET /api/layout` vẫn trả `at` như cũ; mọi test khoá GĐ2/GĐ3 không
  đổi. `adopt` cảnh 32 bàn rồi vẽ mục `rooms.restroom` của /assets → `TAP.length === PropUse.DARK.length`, vòi sáng.
  200 lần `fits` trên `town()` (một món kéo qua sàn có cặp miễn trừ) → 0 mảng/đối tượng từ `pairOk` (bẫy), kết quả `fits`
  bằng hệt.
- [ ] **Bước 2:** commit `fix: a draft's lock is fresh by the server's own steady clock; the restroom tap sized when drawn;
  fits allocates nothing per move`.

### Task 11: Đo, golden, i18n, tài liệu

**Files:** Modify `tools/golden.mjs` (`--eval @file.js` như `perf-frame.mjs`, để ghi ảnh của tài liệu khác mặc định),
`tools/README.md`, `CHANGELOG.md`, `README.md` (đoạn "Xây dựng": cỡ đảo, chạm), `web/i18n/*.js`

- [ ] **Bước 1 — cổng hiệu năng** (ba lượt xen kẽ đầu nhánh GĐ3 / GĐ4a, cách đo của GĐ3 Task 16, Chrome có GPU):
  - Mặc định 3 cảnh (20/12 12:00, 20/12 21:00, 20/7 12:00, 16 agent): p50 ≤ +10%, lệnh canvas **không tăng**.
  - `heavy()`, `town()` (32 agent): p50 ≤ 9 ms, p95 ≤ 12 ms, ≤ 45.000 lệnh trang, không tệ hơn GĐ3 quá 10%.
  - `town('l')` (48 agent) ở zoom nhà (`town-l-eval.js`) **và** zoom 1 (`town-l-fit-eval.js`), `town('s')` (32 agent): p50 ≤
    9 ms, p95 ≤ 12 ms, ≤ 45.000 lệnh trang (Q11).
  - Node (trung vị 9 sau 2 lần khởi động): `landOf('l')` lạnh ≤ 20 ms (đợt sửa: ghim ≤ 25 ms, thấp nhất của tối đa 10
    tiến trình, `tests/island-land-sizes.test.mjs`); `build(town('l'))` ≤ 110 ms lạnh (phán quyết Task 4: theo diện tích
    đất; `s`, `m` ≤ 70 ms), ≤ 20 ms có `prev`;
    `check` ≤ 2 ms; `bfs` ≤ 1,5 ms; vẽ ảnh nền `l` ≤ 1,6 lần ảnh nền `m` của GĐ3; mỗi canvas ≤ 16,4 MP ở `kMax`.
  - Chế độ xây trên `town('l')`: lệnh đổi cỡ (dựng không `prev` + `check` + vẽ lại ảnh nền) ≤ 150 ms; kéo sàn/tường 30 bước 0
    lần dựng; tự trượt 120 khung 0 lần dựng; lớp phủ 0 lệnh ngoài chế độ xây.
  - Trượt cổng `l`: kéo đòn bẩy theo thứ tự spec 9 (đã có: 1, 2; thêm 3 — dán hình món đứng yên cho đồ vật của `town`, D19),
    mỗi đòn một commit, đo lại; ghi vào README.
- [ ] **Bước 2 — hình ảnh:** `node tools/golden.mjs --check <base-gd3>` 12/12 **bằng từng bit** (không `--tolerance`, không
  `--ruled`); ghi ảnh vàng của `blank('s')`, `blank('l')`, `town('l')` (6 cảnh, `--eval`) làm nền cho GĐ4b, xem bằng mắt (hồ,
  núi dời đúng chỗ, không món nào lơ lửng hay mất), ghi đường dẫn vào README.
- [ ] **Bước 3:** i18n: mọi khoá dưới đây đủ 7 bảng; nút cỡ và "Tường & cửa" không tràn ở es, ja. `node --test tests/*.test.mjs`
  hai lần; CHANGELOG, README. Review toàn nhánh (superpowers:requesting-code-review), một vòng sửa. Commit
  `docs: phase 4a's perf gate and golden results, island sizes in the changelog and the readme`.

**Khoá i18n mới:** `build.size.s|m|l`, `build.size.cap`, `build.size.title|warn|yes`, `build.multi`, `build.duplicate`,
`assets.place.limit.sizes`, `ops.size.same`; đổi chữ (không đổi khoá) `build.group.build`.

---

## Review Focus

1. **Cỡ vừa xê dịch** (một bit của mặc định, `landOf('m')` khác `buildIsland`, khung, `k`, zoom nhà hay cắt nút chạm `m`).
   Ghim: `tests/island-land-sizes.test.mjs` (`deepEqual`), `tests/layout-frame.test.mjs`, `scene-oplog`, golden bằng từng bit
   (Task 7, 11).
2. **Hồ/núi dời sai** (mặt nạ món lệch ô hồ thật, thác không ở mép, người đứng sau đỉnh núi, chó vào vùng cấm). Ghim:
   `tests/island-land-sizes.test.mjs` (mặt nạ, `behind`, thác), ảnh vàng `blank('s'|'l')` xem bằng mắt (Task 11).
3. **Giới hạn không theo cỡ ở một người đọc** (luật nói 250 mà kho nói 400; đặt tới trần không về Chọn trên `s`). Ghim:
   `tests/limits-size.test.mjs` (rules, ops, inventory, bảng, `atMax` trên `s` và `l`), `Catalog.problems()` (`maxBy`).
4. **Chụp lúc tải theo khung** (canvas, ảnh nền, lớp phủ, bộ nhớ hình giữ khung cũ sau đổi cỡ). Ghim: `adopt-diff`/`adopt-
   poison` với `s`/`l` (Task 5), test canvas đổi cỡ cùng `k`.
5. **Cắt nhầm** (món, tường, người biến mất ở mép vùng nhìn; tuyết/đèn/nhãn vượt hộp). Ghim: `tests/draw-cull.test.mjs`
   (vét cạn hộp, op-log lọc), op-log mặc định ở zoom 1.
6. **Chạm làm hỏng chuột** (nhánh `pointerType` đổi hành vi chuột; pinch để lại lệnh nửa chừng). Ghim: `tests/office-touch.
   test.mjs` cùng mọi test chuột GĐ3 không đổi.
7. **Hiệu năng trôi** (cấp phát trong cắt nút/tự trượt, dựng lại khi trượt, `landOf` chạy lại mỗi lần dựng). Ghim: bẫy cấp phát
   (Task 6, 7, 10), cổng `perf-frame` với `town-l-*-eval.js` (Task 11).

## Điều kiện xong GĐ4a (lộ trình) và cổng đo

- `tests/island-land.test.mjs` không đổi; `landOf('m')` bằng hệt đất hôm nay; mặc định golden 12/12 bằng từng bit so
  `<base-gd3>` và `scene-oplog` y hệt (Task 1, 7, 11).
- Đổi cỡ trong bảng Xây, mục Đảo, qua hộp xác nhận, undo được, chỉ thật khi Xong; tải lại và hình nền thấy đúng cỡ; hình nền
  vừa cả đảo (Task 8, 6).
- Giới hạn theo cỡ đúng bảng PO ở luật, lệnh, kho, bộ đếm, `atMax`; `town(size)` chứng minh trần và chỗ trống (Task 3, 4).
- Đảo lớn: kéo tới hết mép, tự trượt khi kéo món sát mép, mũi tên/WASD (Task 6); chạm trong chế độ xây (Task 9).
- Cổng đo (Task 11): mặc định p50 ≤ +10%, lệnh không tăng; `heavy()`/`town()` như GĐ3; `town('l')` ở zoom nhà và zoom 1,
  `town('s')`: p50 ≤ 9 ms, p95 ≤ 12 ms, ≤ 45.000 lệnh trang; `build(town('l'))` ≤ 110 ms lạnh (phán quyết Task 4: 70 ×
  diện tích đất `l`/`m` ≈ 1,59; `s`, `m` ≤ 70 ms), có `prev` ≤ 20 ms; `landOf('l')` lạnh ≤ 25 ms (thấp nhất của tối đa 10
  tiến trình; đợt sửa, final review M3); `check` ≤ 2 ms;
  `bfs` ≤ 1,5 ms; ảnh nền `l` ≤ 1,6 lần `m`; mỗi canvas ≤ 16,4 MP; đổi cỡ ≤ 150 ms; kéo và tự trượt 0 lần dựng.

## Đẩy sang giai đoạn sau

- **GĐ4b:** hồ, núi, thác, đình, ghế câu thành món dời được (bỏ chúng khỏi `blank` của mọi cỡ, bỏ `SHIFT`); `lake.s`,
  `mountain.s`; mở giới hạn 3 hồ, 2 núi (có thể theo cỡ: xét khi đó); cửa sổ trên cạnh `w` thiếu trang trí lễ/đèn Giáng sinh
  (GĐ3 T7 M7, "lượt lễ hội GĐ4"); `event.fixed` chết trong luật/lệnh (final review M4).
- **GĐ5:** bến thuyền thay `LANDING` theo cỡ; `start` loang 3 vòng bỏ qua tường/cao độ (GĐ3 T3); "cửa gần nhất"; `standGoal`
  closure mỗi khung (T10 M4); hai bầy chó, gấu nhảy khi dựng lại (kế hoạch GĐ3).
- **Hub:** đảo của người khác ở cỡ `s`/`l` trong toàn cảnh (khung khác nhau trên một trang); bộ nhớ một ô của Task 8 GĐ2.
- **Sau:** hành lang rộng 2 bị hai phòng chia (T2), khu vụn (T2), biển khu trên cỏ (câu hỏi cho PO, T16), điện thoại (R§9),
  toilet lật/đứng tự do, tường cong, nhiều tầng.
