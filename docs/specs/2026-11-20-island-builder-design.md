# Xây Đảo (island builder) — thiết kế kiến trúc

> **Trạng thái (06/12/2026): đã làm xong GĐ0–GĐ5 và bảng Build B; vẫn là chuẩn mà chú thích trong code dẫn
> tới.** Những chỗ code đã đi khác bản này: lật `f` của đồ nội thất được thay bằng xoay 4 hướng `r` (mục 2, 3.1, 7.4:
> xem `docs/history.md#rotation`); có thêm cỡ đảo Rất nhỏ `xs` (vòng PO R5 của GĐ5); các khối "Đã quyết ở GĐ…" bên
> dưới thắng phần chữ cũ quanh chúng. Yêu cầu gốc (R§n), lộ trình và các plan GĐ0–GĐ5 đã được gộp vào
> `docs/history.md#island-builder`; bản đầy đủ đọc bằng `git show ea0c990:<đường dẫn>`. Số đo "đo" bên dưới là của
> ngày viết.

Ngày 20/11/2026. Yêu cầu gốc: `2026-11-20-island-builder-requirements.md` (viết tắt R§n; đã gộp vào
`docs/history.md`). Thiết kế này là kết quả của hai bản đề xuất độc lập (một bản ưu tiên chuyển đổi an toàn, một bản
ưu tiên mô hình đích), mỗi bản được một reviewer khác phản biện một vòng và đối chiếu với code. Mọi số đo ghi "đo" lấy
trên nhánh `claude/island-builder` @ 6f35ad9.

Số đo nền: đảo 1.965 ô (x −5..43, y −17..30); khung cảnh 1104×931 (OX 368, OY 202); 39 cây, 20 bụi, 13 đá, 16
nấm, 57 hoa, 3 đèn; `BLOCK` 55, `EDGE` 158, `LAWN_WALK` 1.126, `IDLE_SPOTS` 40; `buildIsland` 17–19 ms, tải cả
`office-scene.js` 38 ms; đường đi dài nhất 0,78 ms; khung hình 3,6–3,7 ms p50, 18,5–19 nghìn lệnh canvas.

## 0. Tóm tắt một trang

1. **Một tài liệu layout, một mô hình dựng sẵn.** Thứ duy nhất được lưu là `Layout` (JSON thuần). Hàm thuần
   `LayoutBuild.build(layout, { events })` cho ra `Built`: đảo, lưới đi lại, chỗ ngồi, chỗ chơi, khu, danh sách
   vẽ, khung cảnh. Người, chó, gấu, phần vẽ, editor, bộ kiểm tra (và hub sau này) chỉ đọc `Built`.
2. **Bóp dần, không viết lại.** `web/office-scene.js` vẫn là cửa ngõ mà 46 module import. Các `export const`
   thành `export let`, được gán lại bởi một hàm `adopt(built)`. Binding của ES module là "sống", nên module nào
   đọc tên lúc chạy sẽ thấy giá trị mới mà không phải sửa dòng import.
3. **Layout mặc định do chính code hôm nay sinh ra**, không chép tay: `LayoutDefault.make()` gọi các hàm sinh
   hiện có rồi xuất thành tài liệu. "Về mặc định" gọi đúng hàm đó.
4. **Chứng minh bằng bốn lớp:** so dữ liệu (fixture chụp từ code hôm nay), so chuỗi lệnh vẽ (op-log, chạy trong
   `node --test`), so pixel (`tools/golden.mjs`), đo hiệu năng (`tools/perf-frame.mjs`).
5. **GĐ1 không đổi thứ tự vẽ, không đổi thuật toán tìm đường.** Trang giống hệt từng bit. Thứ tự vẽ mới (đồ thị
   có hướng, mục 4.2) chỉ vào ở GĐ2, khi đồ bắt đầu dời được.
6. **Mở khoá theo loại.** Từ GĐ1 tài liệu mô tả mọi thứ trên đảo, nhưng mỗi định nghĩa trong kho mang
   `movable: false` cho tới khi code suy ra và code vẽ của nó không còn phụ thuộc vị trí cũ. Editor chỉ cho
   chỉnh những gì đã mở khoá.

Tên gọi tránh chữ `world`: trong code hiện tại `this.world` và `web/world-*.js` là chế độ xem hub
(`web/office.js:498`).

## 1. Không gian lưới

- **Ô** `(x, y)` nguyên, có thể âm. Phép chiếu giữ nguyên: `PG(x,y,z) = [OX + (x−y)·16, OY + (x+y)·8 − z]`
  (`web/office-scene.js:58`). `+x` đi xuống phải, `+y` đi xuống trái. Đảo cỡ vừa giữ gốc toạ độ hôm nay (góc
  sau của văn phòng), nên layout mặc định viết bằng đúng các con số hôm nay.
- **Góc** `(x, y)` là góc sau của ô `(x, y)`.
- **Cạnh** có đúng một tên: `"x,y,n"` là đoạn góc(x,y)→góc(x+1,y), nằm giữa ô (x,y−1) và (x,y); `"x,y,w"` là
  đoạn góc(x,y)→góc(x,y+1), nằm giữa (x−1,y) và (x,y). Cạnh nam và đông của một ô là cạnh `n`/`w` của ô kế
  tiếp. Đây đúng là cách vách ngăn hôm nay được đánh địa chỉ (`addV`/`addH`, `office-scene.js:417-426`). Tường
  `n` lộ mặt +y, tường `w` lộ mặt +x.
- **Lớp của mỗi ô:** đất (không có, cỏ, nước, đá — suy từ cỡ đảo và cảnh lớn); mặt (không, lối đi, kiểu sàn);
  cao độ (0 = mặt cỏ, 1 = nền nâng 8 px, là `FLOOR_Z` hôm nay); vật đứng (tối đa một); vật phẳng (thảm); các
  món con đặt trên mặt của vật đứng. **Lớp của mỗi cạnh:** tường (loại, kiểu), ô trống (cửa), đồ treo.
- **Vùng chiếm** của một món: hình chữ nhật `w×h` ô tính từ **ô neo** (x, y nhỏ nhất), kèm mặt nạ từng ô
  (`#` đặc, `s` chừa cho chỗ ngồi: giữ trống nhưng đi qua được, `.` trống). Lật = đổi chỗ x và y quanh ô neo:
  `w×h` thành `h×w`, mọi toạ độ con (chỗ ngồi, chỗ chơi, mặt đặt) đổi theo.
- **Khung cảnh chỉ phụ thuộc cỡ đảo.** Hôm nay `sceneFrame` lấy cả ngọn từng cây và góc tường
  (`web/sky-logic.js:92-136`), nên dời một cây sát mép sẽ đổi kích thước canvas, vứt mọi ảnh vẽ sẵn và xê dịch
  camera. Từ GĐ1: `FRAME[size]` là hằng số; cỡ vừa ghim đúng 1104×931/OX 368/OY 202, có test khẳng định
  `sceneFrame` của đảo mặc định bằng hằng số đó. Món nào có hình vượt khung thì bị luật `fit.frame` từ chối.

## 2. Tài liệu layout

```js
// web/layout-schema.js — thuần, không DOM; trang, server và sau này hub cùng nạp
{
  v: 1,
  size: 'm',                                   // 's' | 'm' | 'l'
  floors: [{ y: 0, x: 0, n: 27, st: 'wood-light', lv: 1 }],   // dải ô theo hàng; lv 0 phẳng | 1 nền nâng
  paths:  [{ id: 'p1', k: 'tiles', y: 15, x: 22, n: 2, st: 'stone' },   // người dùng kẻ: dải ô
           { id: 'p0', k: 'trail', pts: [[22, 15], [24.5, 19]] }],      // lối vườn của mặc định: đường gấp khúc
  cover:  [{ x: 8, y: -9, k: 'flower' }],      // lớp phủ thấp: chỉ hoa; không chặn, không tính giới hạn
  walls:  [{ e: '0,0,n', n: 27, k: 'wall', st: 'white' },     // dải cạnh thẳng, một loại, một kiểu
           { e: '8,0,w', n: 3,  k: 'low',  st: 'glass' },      // k: 'wall' | 'low' | 'planter'
           { e: '0,7,w', n: 1,  k: 'wall', st: 'white', open: 'door', door: 'exit' }],
  items:  [{ id: 'desk.0', d: 'desk', x: 1, y: 1 },
           { id: 'i31', d: 'pantry.cabinet', x: 21, y: 0, c: [2, 0], f: 1, s: [21, 0] },
           { id: 'i32', d: 'pantry.espresso', on: ['i31'], slot: 0 },   // đứng trên mặt của i31
           { id: 'i40', d: 'wall.window', at: '1,0,n', u: 0.6 },        // treo trên một cạnh
           { id: 'i50', d: 'scenery.lake.l', x: 21, y: 16, o: { ducks: true, fish: true, weed: true, lotus: true } },
           { id: 'wc', d: 'block.restroom', x: 27, y: 0 }],
  critters: { dogs: 3, bears: 2, birds: true },
  zones:  [{ at: [3, 2], project: 'ai-terrarium' }],   // ô hạt giống nằm trong khu, không phải id khu
  nextId: 71
}
```

- **Trường của món:** `d` id định nghĩa trong kho; `f` lật (0/1); `c` chỉ số màu theo từng trục màu của định
  nghĩa; `s` hạt giống dáng (mục 3.3); `o` tuỳ chọn (hồ); `on` danh sách món đỡ (thường một; lò vi sóng hôm nay
  gác lên hai món, `web/pantry-items.js:116-137`); `at` + `u` cho đồ treo tường; `nudge: [fx, fy]` lệch dưới
  một ô.
- **Lệch ô chỉ dành cho layout mặc định.** R§4 yêu cầu bám ô, nhưng pantry hôm nay đặt theo phân số
  (`['fridge', 0.45, 0.05, 0]`, `pantry-items.js:74-110`), chậu ở 8,5 và 13,5, cửa sổ ở 1,6 và 4,8
  (`web/office-instances.js:41-51`). `nudge` và `u` lẻ chỉ do `LayoutDefault.make()` ghi. Editor không bao giờ
  ghi, và xoá chúng ngay lần đầu người dùng dời món đó (món bám vào ô). Vùng chiếm luôn tính từ ô neo nguyên.
- **Id:** chuỗi ngắn, không bao giờ dùng lại, không suy từ vị trí. Layout mặc định dùng id đọc được (`desk.0` …
  `desk.15`, `pantry.espresso`, `tree.12.-12`, `wc`, `smoke`) để fixture và test gọi tên được. Món mới:
  `'i' + nextId++`.
- **Lối đi có hai loại.** Lối vườn hôm nay là đường gấp khúc bo tròn kèm đá bước (`web/island-land.js:371-409`,
  `web/sky-island.js:127-155`), không dựng lại được từ ô, nên mặc định giữ nó dưới dạng `trail`: xoá được
  nguyên dải, không sửa hình. Người dùng kẻ lối mới bằng `tiles` (kéo thả như sàn, đúng R§3).
- **Hoa là lớp phủ, nấm và đá là món.** Hoa hôm nay bước qua được và vẽ thấp; nấm thì chặn đường
  (`web/sky-logic.js:58-63`). Nếu 57 bông hoa là món thì mặc định đã chiếm gần hết giới hạn.
- **Suy ra, không bao giờ lưu:** ô của đảo, bờ, mặt dưới; ô hồ và núi; toà nhà (các vùng sàn liền nhau); khu và
  tên khu; mọi tập đi lại; chỗ ngồi, chỗ chơi, chỉ số đèn thiết bị; danh sách và thứ tự vẽ; khung cảnh; số đếm
  giới hạn; lỗi. Cũng không lưu: ai ngồi đâu (trạng thái của trang), lịch sử undo.
- **Kích thước:** mặc định dưới 12 KB; nặng nhất (400 món, bốn toà) dưới 40 KB. Giới hạn body server 256 KB cho
  riêng các route layout.

## 3. Kho đồ

### 3.1 Định nghĩa (dữ liệu thuần, `web/catalog-*.js`, không import canvas)

```js
{
  id: 'pantry.fridge', group: 'pantry',
  name: 'catalog.pantry.fridge',            // khoá tr(), đủ 7 ngôn ngữ
  size: [1, 1], mask: ['#'],                // vùng chiếm trước khi lật
  ground: 'floor',                          // 'floor' | 'grass' | 'both' | 'water' | 'shore'
  layer: 'stand',                           // 'stand' | 'low' (đá, nấm: vẽ trong ảnh nền, vẫn đặc) |
                                            // 'flat' (thảm) | 'top' (trên mặt) | 'mount' (treo tường) |
                                            // 'ceiling' (đèn thả) | 'block' (khối) | 'scenery'
  block: 'mask',                            // 'mask' | 'none' — ghế băng, bàn cà phê hôm nay không chặn
  height: 30,                               // px: nhặt chuột, luật treo tường, tầm che
  surface: null,                            // hoặc { z: 14, slots: [[0.2, 0.1], [0.9, 0.1]] }
  flip: 'kit',                              // 'kit' (dựng lại với trục đổi chỗ) | 'mirror' | 'none'
  colors: [['#e8e2d6', '#3e8ed0', '#e5484d']],   // 0–4 trục, mỗi trục 2–4 màu
  limit: 'total',                           // nhóm đếm: total, desk, plant, lamp, lake, mountain, falls, …
  spots: [{ act: 'fridge', tile: [0, 1], pt: [0.35, 0.95], front: false, prop: 'door', host: false }],
  seats: [],                                // bàn: [{ tile: [1, 1], pt: [1, 1.45] }]
  props: ['door'],                          // ô đèn/thiết bị món này sở hữu (PropUse)
  light: null,                              // hoặc { z: 22, r: 40 } — tính vào giới hạn đèn
  label: 'pantry.item', asset: 'pantry.fridge',   // nhãn theme và mục trang /assets
  event: null,                              // hoặc 'christmas'
  parts: null, entrances: null,             // chỉ khối: các hình chữ nhật con và cạnh vào
  rules: [],                                // luật riêng theo tên: 'shore-edge', 'touches-water', 'floor-edge', 'attach-floor'
  movable: false                            // mở khoá theo giai đoạn
}
```

Hàm vẽ đăng ký tách khỏi dữ liệu, ngay cạnh code đang vẽ món đó, theo kiểu `Paint.variant` hiện có
(`web/paint.js`): `ItemPaint.register('pantry.fridge', (K, inst, t, st) => …)`. Nhờ vậy server nạp được kho thuần
để kiểm tra layout; trang báo lỗi to nếu một định nghĩa thiếu hàm vẽ. Không dời hàng loạt code vẽ sang file mới.

### 3.2 Quan hệ với Labels và trang /assets

- **Labels/Theme/Paint vẫn quyết định "mặc dáng nào"** (`web/labels.js`, `theme.js`, `paint.js`). Định nghĩa nêu
  `label`; hàm vẽ hỏi `look.of(label)` như hôm nay. Các danh sách `Labels.setInstances`
  (`web/office-instances.js:61-74`) thành góc nhìn trên `built.items` lọc theo nhãn, nên "vòng nguyệt quế trên
  mọi cánh cửa" tự theo cửa người dùng đặt.
- **Trang /assets vẫn là wiki** và thành nơi vẽ hình xem trước cho kho. Mỗi định nghĩa đặt được trỏ tới một mục
  (`asset`); mỗi mục như vậy trỏ ngược lại (`def`). Test kiểm tra ánh xạ đủ cả hai chiều, mỗi định nghĩa có hàm
  vẽ, nhãn và khoá `tr()` ở 7 bảng.
- Chín món của bộ nội thất mà game chưa từng vẽ (`catalogueOnly`, `web/assets-cat-office.js:62-70`) là những
  món đặt được rẻ nhất: hình đã có.

### 3.3 Dáng không đổi khi dời (bài toán `hash(x, y)`)

Dáng hôm nay lấy từ ô: 178 chỗ gọi `hash(`. Quy tắc: món có **toạ độ dáng** `s = [hx, hy]`; vắng mặt nghĩa là
"chính ô neo". Lần đầu dời, editor ghi `s` = ô neo trước khi dời; nhân bản chép `s`; đổi kiểu trong bảng thuộc
tính đặt `s` về một ô đại diện (cách trang /assets đang tìm, `findTile`, `web/assets-cat-plants.js:50`).

Hàm vẽ nhận `d = { …inst, x: hx, y: hy }` và một phép chiếu đã dịch `P'(x,y,z) = P(x + ax − hx, y + ay − hy, z)`.
Độ dịch là số nguyên ô nên là số nguyên pixel. **Không áp mù quáng:** GĐ0 phải soát từng hàm vẽ có đọc ngữ cảnh
tại ô hay không (cao độ qua `PA`, tuyết, mùa, chỉ số đèn, cây lễ hội chọn theo vị trí); những hàm đó nhận ô
thật một cách tường minh. Kết quả soát là một bảng trong tài liệu GĐ0 và một test dời-thử cho từng loại.

## 4. Vẽ

### 4.1 GĐ1: giữ nguyên

Thứ tự hôm nay: ảnh nền đảo → sinh hoạt mặt nước → danh sách `behind` (thứ nằm sau hai bức tường) → tường →
sàn vẽ trực tiếp → `items` xếp theo số `z ≈ x + y` (`web/office-draw.js:219-666`). GĐ1 giữ đúng từng lệnh. Thay
đổi duy nhất được phép: phần tĩnh của danh sách xếp một lần cho mỗi `Built`, mỗi khung hình chỉ trộn thêm các
nhân vật động — với điều kiện op-log không đổi.

### 4.2 Từ GĐ2: thứ tự bằng đồ thị

Một con số `z` không xếp đúng được đồ nhiều ô: quầy 6×1 xếp theo góc gần thì bị vẽ sau cái ghế đứng trước đầu
xa của nó; xếp theo góc xa thì bị vẽ trước chậu cây sau đầu gần. Pantry hôm nay sống nhờ các khoá chỉnh tay
(`PantryItems.depths`).

**Nút.** Mọi thứ đứng lên là một nút với hình chữ nhật theo trục `[x0,x1]×[y0,y1]`: vùng chiếm của món đứng;
từng `part` của khối; mỗi dải tường là hình chữ nhật suy biến (cắt ở góc, ở chỗ đổi kiểu và ở mỗi cửa; cửa là
nút riêng); **mép nền nâng** phía sau (cạnh `n`/`w` nơi ô nâng giáp ô thấp hơn) là một nút cạnh cao 8 px, vẽ lại
dải sàn ngay trước nó; núi là vài hình chữ nhật theo từng dải hàng của mặt nạ. Luật đặt bảo đảm các hình chữ
nhật đôi một rời nhau, hoặc lồng nhau theo quan hệ chủ–con (món trên mặt bàn, đồ treo trên dải tường).

**Quan hệ.** Với A, B rời nhau:

```
A sau B  ⇔  (A.x1 ≤ B.x0 hoặc A.y1 ≤ B.y0)  và không  (B.x1 ≤ A.x0 hoặc B.y1 ≤ A.y0)
```

Khi cả hai vế cùng đúng thì hai hình tách nhau theo hai hướng ngược, cột màn hình `(x − y)` không chồng nhau,
không cần thứ tự. Chủ trước con. Quan hệ này không có vòng (reviewer đã thử 200.000 layout ngẫu nhiên: 0 vòng).

**Thứ tự tĩnh.** Lúc dựng `Built`: lập đồ thị (n² cặp, n ≤ khoảng 600), chạy Kahn với hàng đợi ưu tiên theo
`(z cũ của loại đó, thứ tự chèn)`. Ưu tiên chỉ phân xử các nút không ràng buộc nhau, nên ở đâu thứ tự hôm nay đã
hợp lệ thì kết quả vẫn là thứ tự hôm nay.

**Nhân vật động.** `built.draw.slot[ô]` = 1 + chỉ số lớn nhất của nút nằm sau ô đó. Mỗi khung hình: xếp tối đa
~45 nhân vật theo `(slot, x + y)`, rồi đi một lượt danh sách nút, chèn nhân vật vào đúng khe. Ba bổ sung so với
bản đề xuất gốc, do reviewer chỉ ra:

- **Nhân vật không phải là điểm.** Hình người rộng ~12 px. Khi tính `slot`, các nút cao (tường, cây, khối) được
  nới 0,375 ô theo trục cột màn hình; nếu sau khi nới mà vẫn mơ hồ ở đầu mút tường thì xét riêng từng cặp.
- **Nhân vật ở trong vùng chiếm** (ngồi ghế băng, sofa, ghế quầy, ghế câu cá; chó uống nước ở hồ trong núi):
  chỗ chơi khai `host: true` thì nhân vật được vẽ như con của nút chủ, với độ lệch do định nghĩa cho.
- **Bất biến phải nêu rõ:** hình của một nút không được tràn khỏi các cột màn hình của vùng chiếm quá nửa ô;
  định nghĩa vi phạm (tán cây rộng) phải khai `overhang` để phép nới tính tới.

Cả hai mệnh đề (không vòng; luôn tồn tại khe cho mọi nhân vật) được ép bằng test tính chất: layout hợp lệ ngẫu
nhiên, điểm nhân vật ngẫu nhiên, kiểm tra vét cạn rằng chuỗi vẽ không vi phạm ràng buộc cặp nào
(`tests/build-order.test.mjs`). Danh sách `behind` và `behindWalls` bị xoá ở bước này, không sớm hơn.

### 4.3 Sàn, nền nâng, bậc thang, tường (GĐ3)

- Một bộ vẽ vỏ nhà tổng quát (`ShellPaint`) vẽ từ `built.buildings`: sàn của mọi toà, mặt nền nâng ở các cạnh
  hướng về người xem (cạnh nam và đông không có ô cùng toà phía ngoài), tường trên cạnh bất kỳ.
- **Sàn do người dùng lát được vẽ vào ảnh nền** (khoá theo `rev.shell`), vì hôm nay sàn vẽ trực tiếp mỗi khung
  hình tốn 1–4 lệnh mỗi ô và diện tích sàn không có giới hạn. Hệ quả chấp nhận: lúc chạng vạng sàn đổi sáng theo
  bậc 1/10 như bãi cỏ, thay vì liên tục. Màu khu và biển tên thay đổi theo agent nên vẽ đè trực tiếp (vài đa
  giác).
- Bậc thang là món gắn trên cạnh nam hoặc đông của toà có nền nâng; cạnh bắc/tây bị từ chối (`stairs.side`): sẽ
  bị che và chưa có hình. `groundZ` (`web/sky-logic.js:75-85`) tổng quát thành "trong tầm `STAIR_RUN` của một
  cạnh có bậc thang".
- Tường cao trên cạnh gần che những gì phía sau: R§3 chấp nhận. "Ẩn tường" chỉ có trong editor: tường vẽ thành
  một vệt chân 4 px.
- Chứng minh cho mặc định: A/B ngay trong trang. Trong một bản phát hành, cả bộ vẽ cũ lẫn mới cùng tồn tại;
  `tools/golden.mjs --ab shell` vẽ mặc định bằng cả hai và so `getImageData`. Đạt ngưỡng thì xoá bộ vẽ cũ.

### 4.4 Ảnh vẽ sẵn

- Ảnh nền đảo: khoá hôm nay `(k, sáng, tuyết, mùa, look)` (`web/office-draw.js:200-222`) thêm `built.rev.land`
  (và `rev.shell` từ GĐ3).
- Hình từng món đứng yên: bộ nhớ theo `(định nghĩa, dáng, màu, lật, sáng, tuyết, look, k)`. Dời một cây thì
  dùng lại hình của nó, chỉ đổi chỗ dán. Món có trạng thái "đang dùng" được dán từ hình khi rảnh và vẽ trực tiếp
  khi `lit > 0`.
- Trong editor: sau mỗi lệnh đã chốt, `Built` nháp dựng lại và chỉ những lớp có `rev` đổi mới vẽ lại. Trong lúc
  kéo không vẽ lại gì; bóng nằm trên lớp phủ.

### 4.5 "Giống hệt" nghĩa là gì

- **GĐ0 và GĐ1: giống từng bit** trên ma trận cảnh (mục 9). Đây là tái cấu trúc thuần, chứng minh được miễn phí.
- **Từ GĐ2:** layout mặc định ở thời điểm không có event phải khác hôm nay không quá 2/255 trên không quá 0,1%
  pixel (do dán hình thay cho vẽ trực tiếp), cộng thay đổi đã nêu ở 4.3 (sàn đổi sáng theo bậc lúc chạng vạng)
  và thứ tự chen của nhân vật giữa các món không ràng buộc nhau.

### 4.6 Đảo lớn

Canvas hôm nay tối đa `k = 4`: 4416×3724 = 16,4 MP, và ảnh nền đảo là một canvas thứ hai cùng cỡ. Đảo lớn
(≈1,26 lần mỗi chiều) sẽ là 26 MP mỗi cái. Chặn: `kMax = 4·√(diện tích vừa / diện tích)` (≈3,2 cho đảo lớn);
quá ngưỡng trình duyệt tự phóng kiểu pixel như hiện nay sau 4×. Cắt bỏ phần ngoài màn hình: mỗi nút mang hộp màn
hình, nút nằm ngoài vùng nhìn bị bỏ qua; ảnh nền dán theo hình chữ nhật nguồn. Hình nền thu cho vừa cả khung.

## 5. Suy ra `Built`

### 5.1 Module (thuần, mỗi file dưới 700 dòng, đặt phẳng trong `web/` như quy ước repo)

| Module | Việc |
|---|---|
| `layout-schema.js` | `clean(doc)`, `LIMITS`, kiểu sàn và tường; kiểm cấu trúc, không hình học |
| `layout-migrate.js` | chuỗi nâng cấp theo `v` |
| `layout-default.js` | `make({ events })`, `blank(size)`; bọc các hàm sinh cũ |
| `layout-ops.js` | sửa thuần: `addItems`, `moveItems`, `flipItems`, `paintFloor`, `drawWall`, `erase`…; trả tài liệu mới |
| `layout-build.js` | `build(layout, { events }) → Built`; điều phối các chặng |
| `build-land.js` | hình đảo theo cỡ, mặt nạ cảnh lớn, bờ (bọc `IslandLand`) |
| `build-grid.js` | lưới mảng số: mặt, cao độ, cạnh, vật chiếm, cờ đi lại cho người/chó/gấu/thú |
| `build-zones.js` | toà nhà, khu, gán project |
| `build-spots.js` | chỗ ngồi, chỗ chơi, bảng đèn thiết bị, điểm xuất hiện và rời đảo |
| `build-order.js` | nút vẽ, thứ tự, `slot`, hộp màn hình (GĐ2) |
| `layout-rules.js` | `check(layout, built) → Issue[]`; trang, server, hub dùng chung |

### 5.2 `Built`

```js
{
  rev: { all, land, shell, items, nav },         // bộ đếm; ảnh và bộ nhớ khoá theo phần mình phụ thuộc
  frame: { LW, LH, OX, OY, FH },                 // từ FRAME[size]
  island,                                        // đối tượng ISLAND hôm nay, cùng trường
  grid: { x0, y0, w, h, surface, level, edgeN, edgeW, occ, flags },   // Uint8Array / Int16Array
  buildings, zones, desks, seats, spots, props, items, byId,
  draw: { statics, nodes, slot, behind },
  places: { dogs, dogsWinter, critters, bears, fate, arrive, stand, eventIdle },
  issues, counts,
  legacy: { W, H, ZONES, DESKS, BLOCK, EDGE, SEGS, LAWN_WALK, WC, SMOKE, STAIRS, DOG_HOUSES, IDLE_SPOTS, … }
}
```

`legacy` mang đúng tên và đúng hình dạng các export hôm nay; `adopt` chép chúng vào các `let` của cửa ngõ.

### 5.3 Chuyển các hằng số tính lúc tải module

**Bước A (không đổi hành vi).** 200 dòng câu lệnh cấp cao nhất của `office-scene.js` (47–244, 262–340, 415–443)
dời nguyên văn vào `buildLegacy()` trả một đối tượng; module gọi `adopt(buildLegacy())` lúc tải; `export const`
thành `export let`.

**Bước B: các chỗ "chụp lúc tải"** — nơi binding sống không cứu được. Danh mục hiện biết (gộp từ hai bản đề
xuất và hai bản review; GĐ1 mở đầu bằng việc rà lại cho đủ):

| Chụp | Ở đâu |
|---|---|
| `PROP_OF` | `office-draw-furniture.js:10` |
| `WALLS`, `DOORS`, `WINDOWS`, `POTS`, `CLOCK`, `SHELF`, `ISLAND_TREES` | `office-instances.js:14-55` |
| `DOOR_KIT`, `HOLIDAY_TREES` | `office-draw.js:62, 47` |
| `DESKS = 16`, bảng `NAMES` cố định | `prop-use.js:5-25` |
| `DESK_AT` (Float32Array cho 16 bàn: 32 bàn sẽ tràn), `WREATHS` | `office-draw-xmas.js:214-222` |
| `WIN_AT`, `CLOCK_AT`, `TREE` | `office-draw-festive.js:98, 236, 32` |
| `DOOR_SX/SY` | `office-draw-fall.js:21` |
| `DROP_X/Y` | `office-draw-critters.js:109-110` |
| `HERE` | `office-draw-cathedral.js:15` |
| `EVENT_CELLS` | `office-look.js:14` |
| `dogWorld = { …DOG_PLACES }` | `island-scene.js:121` |
| bộ nhớ `GEO` khoá theo danh tính `PG` (danh tính không đổi khi `OX/OY` gán lại), `DATA` | `island-life.js:142-149`, `island-lake-life.js:40` |
| các lệnh xoá tại chỗ trên `LAWN_WALK` lúc tải | `office-scene.js:84-109, 195` |
| chỉ số agent giữ: `a.desk`, `a.idleSpot`, `a.path` | `office-agents.js:163, 544-558, 592` |

Mỗi chỗ thành getter trên `Built` hiện hành (hoặc `memo(built.rev.x, fn)`), hoặc được suy lại trong móc
`onBuilt(prev, next)` — anh em của `onLook(prev, next)` đã có (`web/office-look.js:26-55`).

**Các chữ số cứng không phải "chụp":** `colOwners` có đúng 4 ô đếm và ném lỗi khi bàn nằm ngoài 4 khu
(`office-agents.js:112-118`); `drawSeg` coi `zi === 4` là pantry; `zoneAt` trả 4 khi `x ≥ 20`; `PropUse.mark`
so với 16. Tất cả phải đọc từ `Built` trước khi bàn dời được (GĐ2).

**Event là đầu vào của `build`.** Hôm nay `eventNow()` nhớ theo `evK` rồi sửa `BLOCK` và các tập của
`EVENT_LAND` tại chỗ (`web/office.js:405-413`, `web/event-landmark.js:82-116`). Sau một lần `adopt` giữa lúc
event đang bật, tập mới chưa được giữ chỗ và `evK` chặn việc giữ lại. Quy tắc: việc giữ chỗ của event chuyển
vào `build(layout, { events })`; sửa tại chỗ bị xoá; đổi event dẫn tới `build` lại.

**Ba test gác cổng:**

1. **Vi sai** (`tests/adopt-diff.test.mjs`): nạp bộ module một lần, `adopt` một layout đã xáo (dời bàn, 32 bàn,
   dời cửa, một món sát mép khung), ghi op-log; so với một tiến trình mới được tiêm layout đó *trước khi* tải
   module. Khác nhau ở đâu là còn chỗ chụp ở đó. Test này bắt được cả chỗ chụp theo giá trị.
2. **Đầu độc** (`tests/adopt-poison.test.mjs`): dựng hai lần, `adopt` bản thứ hai, làm rỗng rồi đóng băng mọi
   Set/Array/Map của bản thứ nhất; chạy 600 bước mô phỏng và một lượt vẽ. Module nào còn giữ bản cũ sẽ ném lỗi.
3. **Bánh cóc** (`tests/scene-captures.test.mjs`): đếm các binding cấp cao nhất suy từ export của
   `office-scene.js` theo từng file; trần chỉ được hạ.

Thêm **test dời-thử** theo từng loại món: dựng mặc định với mọi món loại đó dời `(+2, +1)`; lệnh vẽ của chúng
phải bằng bản gốc dịch `(+16, +24)` px. Đây là điều kiện để mở khoá loại đó trong editor.

**Hub.** Mọi `IslandScene` dùng chung binding cấp module và một bộ nhớ ảnh khoá theo `k`
(`web/island-scene.js:99, 160-166`). Từ GĐ2, layout tự xây của máy sẽ rò sang mọi đảo trong chế độ hub. Cầu nối:
`withBuilt(built, fn)` (adopt, chạy bước hoặc vẽ của cảnh, trả lại — khoảng 60 phép gán, không cấp phát), khoá
bộ nhớ thêm `built.rev.all`. Trong dự án này mọi đảo ở chế độ hub, kể cả đảo của mình, ghim vào `Built` mặc
định.

### 5.4 Chặng, chi phí, khi nào chạy

| Chặng | Phụ thuộc | Chi phí | 
|---|---|---|
| đất (hình, bờ, cảnh lớn) | `size`, cảnh lớn | 17–19 ms (vừa, đo), ~30 ms (lớn) |
| vỏ (sàn, tường, toà, khu) | sàn, tường | ~2 ms |
| đồ (vật chiếm, chỗ ngồi, chỗ chơi, đèn) | `items` | ~2 ms cho 400 món |
| đi lại (cờ; vùng của chó, gấu, thú; điểm) | ba chặng trên | ~15 ms (loang vùng chó, ổ, chỗ uống) |
| thứ tự vẽ | vỏ, đồ | 1 ms (200 nút) tới 6–10 ms (600 nút) |
| kiểm tra | tất cả | < 1 ms |

Sửa layout là bất biến có chia sẻ cấu trúc, nên dời một cái ghế chỉ chạy lại đồ + đi lại + thứ tự (~20 ms),
không chạy lại đất. Chạy khi: tải trang; server báo `layoutRev` mới; bấm Xong; event bật/tắt; trong editor sau
mỗi lệnh đã chốt. Không bao giờ theo từng khung hình hay từng lần chuột nhúc nhích.

### 5.5 Đi lại

Một lưới thay các tập ghi tay làm nguồn gốc: cờ PERSON/DOG/BEAR/CRITTER/FLOOR/PAVED/WATER, cao độ, bit cạnh;
đổi cao độ giữa hai ô kề chỉ được qua bậc thang. Các tập cũ (`BLOCK`, `EDGE`, `LAWN_WALK`, `WC_WALK`, `PAVED`,
`DOG_ROAM`…) phát ra từ lưới như các góc nhìn.

`bfs` (`web/office-util.js:234-256`) **vẫn gọi `SkyLogic.cheapestPath` nguyên trạng**; chỉ hai closure `canStep`
và `cost` đổi sang tra lưới. Cách phân xử khi hoà nằm trong `cheapestPath`, nên closure giống nhau cho lộ trình
giống nhau. Test: `canStep` cho mọi cặp ô kề và `cost` cho mọi ô, closure cũ so với mới, vét cạn (~8.000 cặp);
rồi 500 lộ trình có hạt giống so nguyên vẹn. Không đổi sang heap: đường dài nhất 0,78 ms (đo), đảo lớn ≈1,3 ms.

"Đi trên lối nhanh hơn" (R§3) hiểu là chi phí lộ trình (lối 1, cỏ 2 như hôm nay), không đổi tốc độ bước.

## 6. Agent

- **Chỗ ngồi theo id.** `a.deskId` là sự thật; `a.desk` (chỉ số) suy lại trong `onBuilt`. Bàn còn thì chủ giữ
  nguyên (R§6).
- **Không có bàn (từ GĐ2, bản tối giản).** Hôm nay `addAgent` trả `null` khi hết bàn, tức session không hiện
  (`office-agents.js:163-164`). Ngay khi người dùng xoá được bàn, agent không bàn phải đứng làm việc tại một ô
  của `built.places.stand`. Bản có nhóm và có dáng riêng tới ở GĐ5.
- **Bàn bị xoá.** `onBuilt` cho agent một bàn trống cùng khu, rồi theo luật thường, rồi đứng.
- **Khu.** Loang trên các ô sàn; ranh giới là dải tường, vách thấp, bồn cây, **và mép sàn**. Một cửa, hoặc một
  khe tối đa 2 cạnh giữa hai đầu tường thẳng hàng, vẫn tính là kín (đúng như văn phòng hôm nay: khe 1 và 2 cạnh,
  không có cửa, `office-scene.js:427-433`). Khe rộng hơn thì hai bên nhập thành một khu. Khu có bàn là khu làm
  việc.
- **Gán project.** `zones[].at` gắn một project vào khu chứa ô đó; khi tường đổi, khu mới thừa hưởng phần gán
  của khu cũ có chung nhiều ô nhất. `freeDeskFor`: bàn trống trong khu gán cho project; nếu không có thì theo
  luật hôm nay (`office-agents.js:131-136`: khu mà project đang chiếm đa số, rồi khu chưa ai ngồi, rồi bất kỳ).
  Biển tên chỉ ở khu làm việc: tên project được gán; khu chưa gán giữ cách hôm nay (tên project đa số, hoặc
  trống).
- **Agent con** đứng cạnh bàn cha như hôm nay; từ GĐ5 ngồi bàn trống gần cha nhất trong cùng khu, không có thì
  đứng cạnh cha.
- **Lúc rảnh.** `spots` sinh bằng cách duyệt món theo thứ tự tài liệu và phát mọi `spots` của định nghĩa; khối
  và cảnh lớn thêm của mình; chỗ của event xếp cuối để các chỗ khác giữ số thứ tự (`office-scene.js:338-339`).
  Sức chứa = số chỗ; tập `taken` đã bảo đảm mỗi chỗ một người. Không có hồ thì không có chỗ tắm, câu: không cần
  trường hợp riêng.
- **Xuất hiện (GĐ5).** `web/arrive-logic.js` cạnh `fate-logic.js`; điểm trong `built.places.arrive`. Bến thuyền
  mây là một ô bờ cố định theo cỡ đảo và là **ô dành riêng** (không đặt đồ lên được). Lựa chọn nằm trong page
  settings: thêm một khoá vào `clean()` (`lib/page-settings.js:22-31`).
- **Khi bấm Xong.** `onBuilt`: gắn lại bàn và chỗ chơi theo id; nhân vật đang ở ô không còn đi được thì chuyển
  tới ô đi được gần nhất (tiền lệ `shoo`, `event-landmark.js:57-80`); đường nào đi qua ô đã đổi thì bỏ
  (`LookChange.crosses`); chỗ chơi biến mất thì người đang dùng rời đi lệch pha (`LookChange.stagger`). Chó,
  gấu, thú nhận vùng mới.
- **Session tới và đi trong lúc đang xây.** Snapshot vẫn về; thay đổi được xếp hàng và áp sau Xong hoặc Huỷ.

> **Đã quyết ở GĐ5** (kế hoạch GĐ5, `docs/history.md#gd5`, Q1–Q7, Q19): sáu kiểu xuất hiện (`walk`, `boat` ở bến; `parachute`, `balloon`, `beam`,
> `bird` ở ô cỏ trống), Settings `random` hoặc một kiểu, tối đa 12 cảnh, `calm` thì không cảnh (Q1, Q3); bến thuyền là ô
> bờ cố định theo cỡ, thay `LANDING`, luật `fit.dock` (Q2); rời đảo bằng cửa gần nhất từ chỗ đang đứng (`BuildExits`),
> không cửa thì bến (Q4); người không bàn đứng theo nhóm 4 / 2 / 1 (`BuildStand.groups`), cầm laptop màu trạng thái
> (Q5); agent con ngồi bàn trống gần cha nhất trong cùng khu, không có thì đứng cạnh cha (Q6); hub không đổi (Q7);
> `start` loang theo bước đi được (Q19).

## 7. Editor

### 7.1 Trạng thái (`web/edit-state.js`, reducer thuần)

```js
{ base, baseRev, draft, built, past: [], future: [],
  sel: Set<id>, tool: 'select' | 'place' | 'floor' | 'path' | 'wall' | 'zone' | 'erase',
  placing: { def, f, c } | null, hover: { tile, edge, item }, drag,
  issues, view: { grid, hideWalls, light: 'auto' | 'day' | 'night' } }
```

Module: `edit-state.js`, `edit-pick.js` (thuần), `edit-overlay.js` (canvas), `edit-ui.js`,
`edit-inventory.js`, `edit-props.js` (React UMD sẵn có, `h()`, `tr()`).

### 7.2 Lệnh và undo

Sửa là hàm thuần trong `layout-ops.js`. **Undo bằng ảnh chụp**: đẩy `{ draft, sel }` trước mỗi lệnh đã chốt,
tối đa 200. Tài liệu nhỏ và các bản chia sẻ cấu trúc, nên một ảnh chụp chỉ tốn vài trăm byte và không có logic
đảo ngược để sai. Một lần kéo (dời món, quét sàn, kéo tường) là một lệnh: bắt đầu khi nhấn chuột, chốt khi nhả.
Thao tác trên nhiều món là một lệnh. Lịch sử chỉ sống trong một lượt xây.

### 7.3 Kiểm tra (`layout-rules.js`, dùng chung với server)

Hai lớp, theo R§4:

- **Từ chối** (lệnh không được nhận, ô đỏ, một dòng lý do): `fit.island` trong đảo; `fit.frame`; `fit.ground`
  đúng loại nền; `fit.overlap` không đè vật đứng, ô chừa chỗ ngồi, lối vào khối, ô dành riêng (bến thuyền), món
  event đang ẩn; `fit.edge` vùng chiếm của vật đứng không cắt qua cạnh có tường hay cửa; `fit.surface` món con
  cần mặt đỡ còn chỗ, một tầng; `fit.mount` đồ treo cần tường đủ cao, đúng mặt; `fit.rule` các luật theo tên
  (thác sát mép đảo, đình và ghế câu chạm nước, bậc thang ở mép sàn, toilet áp vào mép sàn); `floor.margin` sàn
  cách bờ và nước 1 ô, chỉ trên đất trống; `limit.*`; **`reach.cut`** lệnh này cắt đường tới một chỗ ngồi, một
  cửa hay lối vào toilet.
- **Còn dang dở** (được phép trong nháp, nút Xong tắt, liệt kê ở bảng lỗi): toà nền nâng chưa có bậc thang;
  phòng kín tường chưa có cửa; chỗ ngồi/cửa/toilet không tới được sau một lần xoá; một toà lẫn hai cao độ.
- **Nhắc** (không chặn): decor có chỗ chơi mà không ai tới được; đảo chưa có bàn; hạt giống khu không còn nằm
  trong khu có bàn; món event đang ngoài mùa.

"Tới được" được loang **từ các điểm xuất hiện** (bến thuyền, bậc thang, cửa), không phải từ thành phần liên
thông lớn nhất (một toà kín có thể là thành phần lớn nhất). Mỗi lần là tính lại toàn bộ: O(ô + món) cộng một
lần loang, khoảng 1 ms trên 3.150 ô; không có máy kiểm tra gia tăng để phải bảo trì. Khi đang kéo: luật cục bộ
chạy trên bóng, phần loang chỉ chạy khi ô đang trỏ đổi và món đó có chặn đường.

**Layout mặc định phải qua được bộ kiểm tra này** (vì "Về mặc định" rồi "Xong" đi qua server). Vì vậy kho phải
mã hoá đúng hôm nay: các món không chặn khai `block: 'none'`; các ô bị chặn hôm nay mà không có món nào phủ
(`'9,0'`, `'8,13'`, `'19,13'`, `'19,0'`, `'26,13'`, hàng bếp; `office-scene.js:285-292`) nhận một định nghĩa
nội bộ `blocker` (vô hình, không có trong kho), để `BLOCK` bằng nhau do cấu trúc chứ không do may mắn.

### 7.4 Lớp phủ, nhặt chuột, tạm dừng

- **Lớp phủ:** canvas thứ hai trong cùng khung bọc, cùng kích thước và phép biến đổi với canvas cảnh, nên kéo và
  zoom của camera tự áp dụng. Vẽ lưới (một đường nét, nhớ thành ảnh theo `k`), ô xanh/đỏ, bóng (chính hàm vẽ của
  món ở 60% alpha), viền chọn, cạnh sáng cho công cụ tường, dấu lỗi. Vẽ lại khi chuột hoặc lựa chọn đổi, không
  theo khung hình. Ngoài chế độ xây: không tồn tại.
- **Nhặt chuột** (`edit-pick.js`): màn hình → px cảnh như `hit()` hôm nay; đảo `PG`: `u = (sx − OX)/16`,
  `v = (sy − OY + z)/8`, `x = (u+v)/2`, `y = (v−u)/2`; thử `z = 8` trước (nhận nếu ô đó là nền nâng) rồi `z = 0`.
  Cạnh: cạnh gần nhất trong bốn cạnh của ô khi con trỏ cách nó dưới ¼ ô, quy về `n`/`w`. Món: đi ngược thứ tự
  vẽ của khung hình, lấy món đầu tiên có bao lồi (vùng chiếm đùn lên `height`) chứa điểm. Một cặp hàm
  `screenToTile`/`tileToScreen` duy nhất, có test khứ hồi ở mọi `k`, zoom và vị trí camera.
- **Tạm dừng:** `this.building = true` đi vào đúng nhánh `frame()` đã bỏ qua mô phỏng khi tạm dừng
  (`web/office.js:503`), không đụng nút tạm dừng của người dùng; người vẽ ở 35% alpha.
- **Phím:** R lật; Delete/Backspace xoá; Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z; Ctrl/Cmd+D nhân bản; Esc bỏ chọn rồi
  thoát công cụ; Shift+bấm thêm vào lựa chọn; kéo trên nền trống với công cụ Chọn = kéo khung chọn (kéo camera
  chuyển sang giữ Space hoặc nút giữa khi đang xây); mũi tên/WASD di chuyển camera. Công cụ (GĐ3): H Di chuyển,
  F Sàn, L Lối, T Tường (không phải W vì W kéo camera), Z Khu; giữ Alt khi kéo = xoá.
- **Công cụ Di chuyển** (thêm 21/11 theo PO): nút bàn tay trên hàng công cụ; bật thì kéo chuột trái kéo camera, không
  kéo khung chọn. Space/nút giữa vẫn kéo tạm ở mọi công cụ.
- **Đặt tới `max`** (thêm 21/11 theo PO): lệnh đặt hay nhân bản đưa món tới đủ số tối đa thì thoát chế độ đặt, con
  trỏ về công cụ Chọn.
- **Đặt được thì thấy được** (thêm 21/11): món nào luật cho đặt thì phải vẽ được ở mọi mùa; không vẽ được (theo mùa,
  theo chỗ) thì luật hoặc kho đồ từ chối trước. Mọi thẻ kho đồ có hình.
- **Hình nền** (`?wallpaper=1`) không bao giờ vào chế độ xây.

### 7.4b Bảng Xây (thêm 21/11 theo PO)

Mọi điều khiển của chế độ xây nằm trong **một bảng cố định bên phải**, gọn, gập được thành dải hẹp, không còn kho đồ
bên trái, thanh giữa trên và hộp Động vật riêng. Từ trên xuống: đầu bảng ghim (Hoàn tác, Làm lại, Huỷ, Xong); hàng công
cụ và tuỳ chọn của công cụ đang dùng; một dòng trạng thái và bộ đếm; vùng giữa đổi theo công cụ (kho đồ, bảng toà, bảng
khu, thuộc tính món); mục gập Hiển thị, Động vật, Đảo (Về mặc định, Xoá hết tách xa Xong); nút "?" cho phím tắt. Chi tiết:
kế hoạch GĐ3, Task 15b.

### 7.5 Nháp, áp dụng

Nháp tự lưu lên server (trễ 1–2 s) để tải lại trang thì mở tiếp. Xong = `PUT` layout, `adopt`, xoá nháp. Huỷ =
xoá nháp, `adopt(base)`. "Về mặc định" = `draft = LayoutDefault.make()`; "Xoá trắng" = `blank(size)`; đổi cỡ =
`blank(newSize)`: cả ba qua hộp xác nhận, cả ba là một lệnh undo được, và chỉ thành thật khi bấm Xong.

## 8. Lưu và đồng bộ

- **File** trong thư mục cấu hình cạnh `page-settings.json`: `island-layout.json` (`{ rev, savedAt, layout }`),
  `island-layout.prev.json` (bản trước lần Xong cuối), `island-layout.draft.json`,
  `island-layout.pre-migrate-v<N>.json`, `island-layout.bad-<ts>.json` (giữ 3 bản gần nhất). Ghi trọn vào file
  tạm rồi đổi tên, như `lib/page-settings.js:45-50`.
- **`lib/layout-store.js`** (CommonJS) nạp bộ kiểm tra dùng chung bằng `await import()` các module thuần trong
  `web/` (giữ được Node 18). Các module đó không được import `office-scene.js` hay bất cứ thứ gì cần DOM.
- **API**, gác như `/api/settings` (cùng origin + header `X-Terrarium`):
  - `GET /api/layout` → `{ rev, layout | null, draft?, notice? }`
  - `PUT /api/layout { baseRev, layout }` → `200 { rev }` | `409 { rev }` | `422 { issues }`
  - `PUT /api/layout/draft`, `DELETE /api/layout/draft`
- **`layout: null` nghĩa là "mặc định".** Người chưa từng xây sẽ theo mọi cải tiến của mặc định và giữ nguyên
  trải nghiệm event hôm nay (mục 10).
- **Báo thay đổi:** snapshot (`server.js:92`) thêm `layoutRev` (một số, không phải cả tài liệu). Trang thấy số
  khác thì tải về và `adopt`. Hình nền là cùng trang trong WebView trên cùng luồng sự kiện nên tự theo, không
  cần tải lại.
- **Nhiều tab:** nháp mang `{ editor: tabId, at }`; tab thứ hai vào chế độ xây được báo đang có lượt xây và có
  thể giành lấy. Xong là so-và-đặt theo `baseRev`.
- **File hỏng, cũ, mới hơn:** lỗi đọc hoặc sai cấu trúc → chép sang `bad-<ts>`, phục vụ `null` kèm `notice`.
  `v` cũ → nâng cấp, giữ bản gốc ở `pre-migrate`, có `notice` (R§5 nói "về mặc định"; nâng cấp được thì không
  nên vứt công người dùng — đây là đề xuất, chỉ về mặc định khi không nâng cấp được). `v` mới hơn code → sao
  lưu, mặc định, `notice`. `def` lạ được giữ nguyên trong tài liệu và không dựng, để bản sau hiện lại.

## 9. Kiểm chứng

| Lớp | Công cụ | Chứng minh |
|---|---|---|
| dữ liệu | `tests/fixtures/scene-default.json` + `tests/scene-default.test.mjs`, chụp từ code hôm nay **trước** mọi thay đổi | mọi export cũ bằng nhau sâu, kể cả thứ tự Set và Array |
| đi lại | vét cạn `canStep`/`cost` + 500 lộ trình | lộ trình không đổi |
| chụp lúc tải | vi sai, đầu độc, bánh cóc (5.3) | `adopt` lúc chạy ≡ tải nguội |
| chữ số cứng | dời-thử theo loại | loại đó không còn phụ thuộc vị trí cũ |
| lệnh vẽ | `tests/scene-oplog.test.mjs`: chạy `draw` và hai lượt vẽ sẵn trên context ghi lệnh (mầm: `AssetsStage.recordingCtx`), canvas giả, `Math.random` có hạt giống, 6 cảnh × (0 và 16 agent) | chuỗi lệnh không đổi, không cần trình duyệt |
| pixel | `tools/golden.mjs` trên `tools/cdp.mjs`: `--record dir` / `--check dir` / `--ab shell`; đồng hồ đóng băng, thời tiết ép cố định, `t0` cố định; băm `getImageData` của canvas cảnh, ảnh nền và từng hình | bằng nhau từng bit (GĐ0–1) hoặc trong dung sai (GĐ2+) |
| thứ tự vẽ | `tests/build-order.test.mjs` (tính chất) | không vòng, luôn có khe |
| hiệu năng | `tools/perf-frame.mjs`, ba lượt xen kẽ gốc/mới; `tools/fixtures/heavy-layout.js` | cổng bên dưới |
| bộ test hiện có | `node --test tests/*.test.mjs` | không gì khác xê dịch |

Ma trận cảnh: 20/7 12:00, 20/7 21:00, 20/10 12:00, 20/12 12:00, 20/12 21:00, 24/12 21:00; mỗi cảnh không agent
và 16 agent mô phỏng. Ảnh vàng phụ thuộc máy nên không commit: ghi trên commit gốc, kiểm trên commit mới, cùng
Chrome. Công cụ không bao giờ ghi vào `~/.claude-terrarium`: có móc gỡ lỗi `__office.useLayout(doc)`.

**Ngân sách hiệu năng**

| Phần | Layout mặc định | Nặng nhất (đảo lớn, 400 món, 32 bàn) |
|---|---|---|
| khung hình p50 | ≤ 4,1 ms (+10%) | ≤ 9 ms, p95 ≤ 12 ms |
| lệnh canvas | ≤ +1% (GĐ1), sau đó không tăng | ≤ 45.000 |
| dựng `Built` | 38 ms một lần (bằng tải module hôm nay) | ≤ 70 ms |
| vẽ sẵn đảo + đồ | như hôm nay | ≤ 1,6 lần hôm nay; chặn `kMax` |
| tìm đường | 0,8 ms | ≤ 1,5 ms |
| kiểm tra | – | ≤ 2 ms mỗi lệnh |
| lớp phủ editor | 0 ngoài chế độ xây | chỉ vẽ lại khi có thao tác |

Các đòn bẩy, kéo theo thứ tự và chỉ khi đo thấy cần: (1) danh sách tĩnh, trộn thay cho xếp (GĐ1, không rủi ro
pixel); (2) sàn và lối của người dùng vào ảnh nền (GĐ3); (3) dán hình cho món đứng yên, bàn trống dán hình còn
bàn đang dùng vẽ trực tiếp (GĐ2); (4) bỏ qua nút ngoài vùng nhìn (GĐ4). Fixture nặng là một phần điều kiện xong
của mọi giai đoạn từ GĐ2.

## 10. Event và mùa

- Đồ thường vẫn đổi dáng qua Labels/Theme như hôm nay.
- Hôm nay game tự dựng cây thông lớn, kẹo gậy, người tuyết và nhà thờ ở ô cố định (`web/sky-island.js:226-241`,
  `web/event-landmark.js:14`, `web/office.js:411`). R§7 nói game không tự đặt; R§3 nói nhà thờ là asset thường.
  Quyết định:
  - **`layout: null` (chưa từng xây):** hành xử y như hôm nay, kể cả các món event tự xuất hiện.
    `LayoutDefault.make({ events })` phát chúng ra như các món của mặc định.
  - **Layout của người dùng:** game không tự đặt gì. Món event có trong kho khi event diễn ra, kèm thông báo "Có
    đồ mới trong kho". Hết event, món event đã đặt không được dựng (ẩn), vùng chiếm vẫn được giữ chỗ trong
    editor (vẽ nét đứt), người đi qua được. Chuyển đổi này xảy ra ở GĐ2, khi lần đầu người dùng bấm Xong.
  - **Nhà thờ** là món thường trong kho, đặt được quanh năm; event chỉ trang trí thêm qua nhãn. Mặc định ngoài
    mùa không có nhà thờ (giữ đúng hôm nay).
- `build(layout, { events })` nhận tập event đang bật; đổi event thì dựng lại.

## 11. Cảnh lớn, khối, con vật

- **Hồ** (GĐ4b): một con dấu trên nền — mặt nạ nước và hình vẽ vào ảnh nền, nước động ở lượt sinh hoạt; không
  có gì để xếp thứ tự. Hai cỡ, mỗi cỡ một mặt nạ cố định. Mặc định: `lake.l` có mặt nạ đúng bằng hồ hôm nay
  (test so mặt nạ với `lakeOf`). Mọi code hồ hôm nay giả định một hồ (`ISLAND.pond/.pavilion/.ducks/.rest/
  .waterfall` là đơn lẻ, đọc bởi `IslandLife`, đời sống hồ, chỗ uống của chó, điểm rời đảo, băng của thú) →
  chuyển thành danh sách theo từng hồ. Đây là hạng mục đắt nhất của cả dự án; làm 1 hồ + 1 núi dời được trước,
  rồi mới tới giới hạn 3 và 2.
- **Núi** (GĐ4b): vật đứng, vài nút theo dải hàng của mặt nạ, dán một hình, thác của nó vẽ ngay sau. Trước GĐ4b
  núi mặc định vẫn nằm trong ảnh nền và chó giữ vùng cấm hiện có. Sau GĐ4b: `built.draw.occluded[ô]` thay các
  tham số `wallReach`, `backX1`, `tall` của `DogLogic.roamCells`.
- **Thác:** món riêng trên cạnh bờ. Thác của hồ mặc định là một món thác kề hồ.
- **Toilet:** hôm nay dính liền pantry (sàn cùng cao độ văn phòng, chỉ vào được qua pantry, tường sau nối dài:
  `RestroomLogic.step`, `BACK_X1`). GĐ3: dời được nguyên khối với luật `attach-floor` (mặt sảnh phải áp vào một
  cạnh sàn cùng cao độ). Đứng tự do: sau.
- **Góc hút thuốc, chuồng chó, nhà thờ:** khối có `parts`; logic của chúng vốn đã nhận một hình chữ nhật vùng
  (`SmokeLogic.layout(zone)`, `RestroomLogic.layout(zone, wall)`).
- **Con vật:** `critters` là số lượng theo loài trong giới hạn. Chó không cần chuồng (ngủ ngoài trời). Gấu cần
  lều tuyết: lều là một món; chưa đặt lều thì công tắc gấu tắt và ghi lý do.

> **Đã quyết ở GĐ4b** (kế hoạch GĐ4b, `docs/history.md#gd4b`, Q1–Q13, Q18): **núi không thành vật
> đứng** như dòng "Núi" trên viết — nó là **con dấu trong ảnh nền** như hồ, kèm một **bóng** cố định (các ô sau đỉnh mà
> hình núi phủ lên): trên bóng không món, sàn, lối, hoa, tường (`fit.shadow`), người, chó, thú không đi
> (`ISLAND.occluded`), nên không gì nấp sau núi (Q1); bóng cũng không phủ bến (`fit.shadow`, `args.landing`). *(Đợt sửa
> GĐ4b, M2, M3:)* hai ô `walkable` (Q13) người vẫn đi, mặt đất (sàn, lối, hoa) như cũ, nhưng **không món nào** đứng đó.
> `occluded` chỉ thay vùng cấm **của núi** của chó; `wallReach`, `backX1` (tường) giữ nguyên, sang GĐ5 (Q18). Mặc định:
> cả hai ô bóng trên đất (`6,-16`, `7,-13`) là ngoại lệ đi được của con dấu (`walkable`), nên mặc định y hệt (Q13). Hồ,
> núi, thác, đình, ghế câu là **món** (`scenery.lake.l|s`, `scenery.mountain.l|s`, `scenery.falls`, `pavilion`,
> `fishing-chair`), đọc dưới dạng danh sách ở mọi người đọc (`ISLAND.lakes|mountains|falls|pavilions`; các trường đơn lẻ
> cũ là view gộp, Q2). Thác: một ô trên nước của hồ, mặt `+y` là biển (Q4); *(đợt sửa, B-14:)* hồ chỉ giáp biển ở mặt
> `+x` (không thác nào đặt được) thì bóng đỏ, `lake.spill` với `args.east` bảo dời hồ; đình, thác, ghế câu đi theo hồ
> (Q6, Q7); ghế câu mặc định giữ `hide` tới lần sửa đầu (Q8). Trần theo cỡ: hồ `s 2 / m 3 / l 4`, núi `1 / 2 / 2`, thác
> `1 / 2 / 2`, đình và ghế câu bằng trần hồ, mỗi hồ một đình (Q3). Tài liệu `s`/`l` của GĐ4a không nâng cấp: món ở
> nguyên chỗ, nay là món thường; món nằm trên bóng núi mới phải dời (`fit.shadow` nêu tên từng món) (Q12).

> **Đã quyết ở GĐ5** (kế hoạch GĐ5, `docs/history.md#gd5`, Q8–Q11, Q16, Q17): chó có chuồng và không chuồng là **một bầy** trong một `DogLogic.step`
> (Q8); đổi số gấu hay dời lều thì gấu mờ đi và hiện dần, không nhảy (Q9); mỗi hồ một pha cho vịt, cá, bèo (Q10); vùng
> che của tường lấy từ vỏ nhà (`BuildWallShade.of`), thay `wallReach`, `backX1` (Q11); thác lật đổ qua mặt `+x`, ghế
> câu lật quay ra `+y`, hồ chỉ giáp biển ở `+x` là dang dở có cách sửa (Q16); lều tuyết mặc định chỉ hiện mùa đông tới
> lần sửa đầu (`wn: 1`, Q17).

## 12. Những điểm lệch so với yêu cầu, cần PO biết

Mỗi dòng là một quyết định của thiết kế; PO gạt dòng nào thì sửa dòng đó.

1. **Đồ pantry mặc định lệch ô.** Giữ nguyên chỗ cho tới khi người dùng dời lần đầu, lúc đó bám ô và không trả
   lại được trừ khi "Về mặc định".
2. **Người chưa từng xây giữ nguyên event hôm nay;** người đã xây thì game không tự đặt đồ event nữa.
3. **Hoa là lớp phủ quét như sàn,** không tính vào 400. Nấm và đá là món, có tính.
4. **Lối vườn mặc định** xoá được nguyên dải, không sửa hình; lối người dùng kẻ là dải ô.
5. **Khu:** mép sàn và khe tối đa 2 cạnh vẫn tính là kín (để văn phòng hôm nay vẫn có 4 khu). Khu chưa gán
   project giữ cách đặt tên hôm nay.
6. **Sàn lát mặc định là phẳng** (cao độ 0), có công tắc "nền nâng" theo từng toà; chỉ toà nền nâng mới cần bậc
   thang. Văn phòng mặc định là nền nâng.
7. **Toilet phải áp vào một mép sàn** trong bản đầu.
8. **Màu theo món** chỉ có ở những món đã vẽ theo bảng màu (bàn, ghế, sofa, chậu, sàn, tường) trong bản đầu.
9. **Gấu cần lều tuyết** (một món); chó thì không cần chuồng.
10. **Hồ và núi:** 1 + 1 dời được trước, rồi mới 3 + 2. Hồ và núi cỡ nhỏ là hình mới, vẽ ở GĐ4b.
11. **"Giống hệt"** là từng bit tới hết GĐ1; từ GĐ2 là trong dung sai ở 4.5.
12. **Chế độ hub** vẫn vẽ mọi đảo, kể cả đảo của mình, theo mặc định cho tới giai đoạn hub.
13. **File layout bản cũ** được nâng cấp (có sao lưu và thông báo) thay vì về mặc định.
14. **Kéo camera khi đang xây** chuyển sang giữ Space hoặc nút giữa, vì kéo chuột trái trên nền trống là kéo
    khung chọn. Thêm 21/11 (PO không tìm ra cách này): có nút công cụ **Di chuyển** (H) để kéo bằng chuột trái.
15. **"Xoá hết" giữ hồ, núi, thác, đình, ghế câu** cho tới GĐ4b (chúng là địa hình, chưa có công cụ sửa). PO đã hỏi
    và biết (21/11).
    *Đã quyết ở GĐ4b (Q11):* "Xoá trắng" và đổi cỡ đảo nay xoá cả hồ, núi, thác, đình, ghế câu (đảo trần, không chỗ
    tắm, không chỗ câu); "Về mặc định" trả lại đảo hôm nay. Dòng 10 (1 + 1 rồi 3 + 2): xong ở GĐ4b, trần theo cỡ ở
    Q3.
16. **Toà người dùng lát mặc định phẳng;** tường, cửa, đồ treo đứng đúng cao độ toà của chúng (lỗi lơ lửng 8 px của
    Task 7 đã sửa ở Task 14b).

> **Đã quyết ở GĐ5** (kế hoạch GĐ5, `docs/history.md#gd5`, Q12–Q15, Q18): dòng 12 giữ nguyên (hub vẽ như cũ, Q7); khôi phục bản trước là một lệnh
> undo được, chỉ thật khi Xong (Q12); bàn phím: mũi tên dời bóng hay lựa chọn một ô, Enter đặt, WASD luôn kéo camera
> (Q13); chạm: đích ≥ 36 px theo `(any-pointer: coarse)`, iPad không phóng cả trang (Q14); lật gương cho món không vẽ
> chữ (Q15); nợ cấp phát mỗi khung trả hết mà không đổi một lệnh vẽ (Q18).

## 13. Rủi ro lớn nhất

1. **Chỗ chụp lúc tải còn sót** sau cửa ngõ binding sống. Giảm: test vi sai, đầu độc, bánh cóc; `onBuilt` là
   điểm đối chiếu duy nhất.
2. **Thứ tự vẽ mới** đổi cách nhân vật chen giữa các món. Giảm: giữ thứ tự cũ suốt GĐ1; test tính chất; ưu tiên
   theo `z` cũ khi không ràng buộc.
3. **Hồ đơn lẻ thành nhiều hồ, núi thành vật đứng** (GĐ4b): chạm ~8 file đã gần 700 dòng. Giảm: tách 4a/4b,
   1 + 1 trước.
4. **Các file sát trần 700 dòng** (`office-agents.js` 692, `office-draw.js` 679, `dog-logic.js` 699,
   `office-draw-people.js` 683, `island-life.js` 691): mỗi thay đổi phải tách file trước.
5. **60 khung hình ở 400 món** chỉ đạt được nhờ dán hình và vẽ sàn vào ảnh nền; biên mỏng trên hình nền (5,1 ms
   hôm nay). Giảm: fixture nặng là cổng của mọi giai đoạn từ GĐ2.
