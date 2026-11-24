# Xây Đảo GĐ4b: cảnh lớn (hồ, núi, thác, đình, ghế câu) — kế hoạch triển khai

> **Cho agent thực hiện:** BẮT BUỘC dùng superpowers:subagent-driven-development (khuyến nghị) hoặc
> superpowers:executing-plans để làm theo từng task. Các bước dùng checkbox (`- [ ]`).

**Mục tiêu:** hồ, núi, thác thành **món đặt được**, mỗi thứ hai cỡ (`lake.l`/`lake.s`, `mountain.l`/`mountain.s`; thác một
cỡ), đè lên nhau hay lên đồ khác thì báo đỏ. Hồ có tuỳ chọn vịt, cá, bèo, sen. Đình và ghế câu là món riêng, đặt trên hoặc
sát hồ. Không có hồ thì không ai tắm, không ai câu. Trần theo cỡ đảo (cỡ vừa: 3 hồ, 2 núi, 2 thác). "Xoá trắng" và đổi cỡ
xoá cả hồ, núi; bỏ `SHIFT`. Cửa sổ trên cạnh `w` được trang trí Giáng sinh như cửa sổ cạnh `n`. Mặc định cỡ vừa giữ **từng
bit** (golden + op-log + `scene-default.json`).

**Kiến trúc:** **4b-A** (một hồ + một núi dời được, đúng lời khuyên spec 12.10/13.3): (1) mọi người đọc trường đơn lẻ của hồ
và núi đọc **danh sách** (`ISLAND.lakes|mountains|falls|pavilions`, không đếm được), các trường cũ còn lại là **view gộp** y
hệt hôm nay khi có một hồ; (2) **con dấu** thuần (`SceneryStamp`): hình của `lake.l`/`mountain.l` tách một lần từ
`landOf('m')`, đặt ở đâu cũng ra cùng dữ liệu dịch nguyên khối; đời sống hồ (đá bước, sen, bèo, làn vịt) tính lại theo hạt
giống `s` nên dời hồ không đổi dáng; (3) `BuildLand` dựng hồ, núi, thác, đình, ghế câu **từ món** thay vì từ đất; đất `s`/`l`
thành lục giác trần; luật mới ở `layout-rules-scenery.js`; (4) editor: chọn, dời, xoá hồ/núi, món đi theo hồ, bóng xanh/đỏ
thật (G9 cho cả lệnh dời). **4b-B**: thác, đình, ghế câu, tuỳ chọn hồ; `lake.s`, `mountain.s`; mở trần 3 + 2 theo cỡ; fixture
`terrain(size)`. **4b-C**: cửa sổ cạnh `w`; nợ nhỏ (bàn giao GĐ4a); đo, golden, tài liệu.

**Núi vẫn là con dấu trong ảnh nền** (Q1), không thành vật đứng theo dải nút như spec 11 viết: nó luôn vẽ dưới mọi sprite, và
"bóng" phía sau đỉnh (ô mà hình núi phủ lên trên màn hình) là ô cấm đặt, cấm lát, cấm đi — đúng như cỡ vừa hôm nay ở mũi
trên. Hồ vẫn là con dấu trong ảnh nền như spec 11. Cảnh vẫn chỉ đổi qua `adopt(built)`.

**Công nghệ:** ES module thuần, Canvas 2D, React UMD sẵn có (`h()`, `tr()`), `node --test`, `tools/golden.mjs`,
`tools/perf-frame.mjs`, Pointer Events.

**Spec:** `docs/specs/2026-11-20-island-builder-design.md` mục 1, 2 (`o` của hồ), 3.1 (`ground: 'water' | 'shore'`, `rules`),
3.3 (hạt giống `s`), 4.4, 4.6, 5.3 (dời-thử, vi sai, đầu độc), 5.4, 7.3, 7.4, 7.5, 9, **11**, **12.10**, **12.15**, **13.3**;
`…-requirements.md` R§2 (cảnh lớn), R§4 (giới hạn), R§5; lộ trình `…-roadmap.md` mục GĐ4b; kế hoạch GĐ4a "Đẩy sang giai đoạn
sau"; sổ GĐ4a `.superpowers/sdd/2026-11-23-island-builder-gd4a-plan/` (`progress.md`, `final-review.md`, `us-audit.md`
US-L1…US-L7, G5–G11, `task-12-report.md`, `task-11-report.md`, `task-fixwave-report.md`).

## Trạng thái (24/11)

Task 1–11 xong trên nhánh `claude/island-builder-gd4b` (từ `claude/island-builder-gd4a` @ `43e22df`); còn review toàn
nhánh và vòng sửa của nó. Mỗi quyết định Q dưới đây ghi kèm chỗ đã đổi khi làm (*(Task N:)*). Cổng đo cuối GĐ4b (Task 11)
đạt hết: bảng ở `tools/README.md` ("The perf gate at the end of phase 4b"); mặc định cỡ vừa y hệt (golden 12/12 từng bit,
op-log, `scene-default.json`).

## Quyết định (đề xuất) — PO xem và gạt

Spec, yêu cầu và sổ để ngỏ các điểm dưới đây. Mỗi dòng là một đề xuất kèm lý do; PO gạt dòng nào thì sửa task ghi bên cạnh.

| # | Quyết định (đề xuất) | Lý do | Task |
|---|---|---|---|
| Q1 | **Núi là con dấu trong ảnh nền** (như hồ), không phải vật đứng theo dải nút (spec 11). Mỗi định nghĩa núi mang một **bóng** cố định: các ô phía sau đỉnh mà hình núi phủ lên trên màn hình (cùng công thức `stoneH` mà `build-places.js` dùng cho chó hôm nay, trừ ô của mặt nạ). Trên bóng: không món, sàn, lối, hoa, tường; người, chó, thú không đi. `ISLAND.occluded` thay tập `behind` của chó. Ở chỗ mặc định, bóng ngoài mặt nạ chỉ có 2 ô trên đất (`6,-16`, `7,-13`). | Hiệu năng trước: 0 lệnh vẽ mỗi khung, không sprite núi theo `k` (≈ 1,8 MP mỗi núi ở `k` 4), không thêm chi phí M5. "Đặt được thì thấy được": không gì có thể nấp sau núi. Mặc định y hệt không cần đổi thứ tự vẽ. Spec 13.3 gọi đây là bước rủi ro nhất. Giá: một dải đất sau một ngọn núi đặt giữa đảo không dùng được (tới ~8 hàng chéo sau đỉnh chính). | 2, 3 |
| Q2 | `ISLAND` giữ **đúng các trường đếm được** của hôm nay, làm view gộp: `pond { cells ∪, spots ++ }`, `waterfall = falls[0] ?? null`, `pavilion = pavilions[0] ?? null`, `lotus ++`, `duckweed ++`, `ducks.lanes ++`, `mountain = { cells ∪, peaks ++, gap = mountains[0].gap ?? null, pool { cells ∪, rim ++ } }`, `rest`. Danh sách theo từng món (`lakes`, `mountains`, `falls`, `pavilions`, `occluded`) là thuộc tính **không đếm được** (như `legacy.items`; `SceneWire` đã chở). Mọi người đọc chuyển sang danh sách; view gộp chỉ còn cho `legacy`. | `tests/fixtures/scene-default.json` (lớp dữ liệu, `Object.keys`) không đổi, không phải ghi lại. Với một hồ, view gộp bằng hệt hôm nay. | 1 |
| Q3 | Trần theo cỡ (bảng dưới): hồ `s 2 / m 3 / l 4`, núi `1 / 2 / 2`, thác `1 / 2 / 2`; đình và ghế câu mỗi cỡ bằng trần hồ của cỡ đó; **mỗi hồ tối đa một đình**. | PO: "giới hạn theo món, theo cỡ". Cỡ vừa đúng R§4 (3/2/2). `s`, `l` theo hệ số của Task 12 (tổng 200/400/480 → ×0,5 và ×1,2), làm tròn gần nhất, ít nhất 1. Cổng hiệu năng `terrain('l')` (Task 8) chứng minh 4 hồ. | 8 |
| Q4 | **Thác**: một ô, đặt **trên một ô nước của hồ có mặt `+y` là biển** (mép đảo, như thác hôm nay); một hướng, không lật ở GĐ4b. Một hồ có ô nước sát biển mà không có thác ở đó: `lake.spill` (**dang dở**, nút Xong tắt; hồ chỉ chạm biển ở mặt `+x` thì phải dời hồ). Thác "trên cạnh bờ" của spec 11 hiểu là ô môi của hồ có cạnh `+y` là bờ. Thác không còn sát biển (vì hồ của nó bị dời): `falls.shore` (dang dở; bóng đặt đỏ; không vẽ). *(Task 6:)* trong chế độ
xây thác đó vẫn vẽ mờ ở ô của nó (đặt được thì thấy được), dòng trạng thái bảo bấm vào nó để chọn. | R§2 "thác chỉ đặt sát mép đảo"; hình thác hôm nay chỉ đổ qua mặt `+y` (`drawMainFall`, `lakeField`); mặt `+x` là hình mới. Dang dở thay vì từ chối để đặt hồ trước, thác sau được. | 3, 5 |
| Q5 | **Hồ**: mọi ô mặt nạ trên đất, không trên núi/bóng/món/sàn/lối/hoa, không trên ô hạ cánh (`LANDING`); ô nước kề biển chỉ được ở chỗ có thác (Q4). Sàn vẫn cách nước 1 ô (`floor.margin`), kiểm cả ở bóng của hồ khi đang kéo. Lối vườn (`trail`) được chạm nước (lối mặc định tới chỗ tắm). | Giữ đúng `fit.island`/`fit.overlap`/`floor.margin` của spec 7.3; mặc định qua luật. | 3 |
| Q6 | **Món đi theo hồ**: đình (trên nước của hồ), thác (trên ô nước của hồ) và ghế câu quay ra **chỉ** hồ đó được dời và xoá **cùng** hồ, một lệnh undo. Nhân bản hồ chỉ chép hồ. Từng món đi theo vẫn tự dời/xoá được trong luật. | Spec không nói. Giống món trên mặt bàn đi theo bàn (`on`). Không để đình nổi giữa cỏ hay ghế câu quay ra đất. | 4, 6 |
| Q7 | **Đình**: 1 × 1 trên nước, cả 3 × 3 quanh trụ là nước của **cùng một** hồ, một hàng đá bước thẳng tới bờ tây hoặc bắc không qua chỗ tắm (đúng `pavilionOf` hôm nay), không thì đỏ (`pavilion.stones`); hồ đã có đình thì đỏ (`pavilion.one`). Đá bước, sen, bèo, làn vịt của mỗi hồ tính lại từ hồ, đình, thác, ghế câu của nó, **theo hạt giống `s`** (bất biến khi dời). Hồ không đình: không có vòng sen quanh trụ, vẫn có khóm sen ven bờ. | Spec không nói. Mặc định: cùng đầu vào → cùng kết quả (test bằng hệt). Spec 3.3: dáng không đổi khi dời. | 2, 6 |
| Q8 | **Ghế câu**: quay mặt ra nước ở ô `+x` (như hôm nay), không lật; hình mới **bỏ cần câu** (người câu tự cầm cần: hết lỗi "hai cần" của B9). Ghế của mặc định giữ `hide: true` (mặc định y hệt); trong chế độ xây nó hiện nét đứt như món sự kiện ẩn và chọn được; **lần sửa đầu** (dời, đổi màu) bỏ `hide`, ghế hiện ra. Tài liệu đã lưu không nâng cấp (không ai thấy đổi). Ghế mới luôn hiện. *(Task 10:)* thẻ kho đếm ghế đang vẽ và nêu
riêng ghế ẩn ("0/3 +1 ẩn", chú thích nói nó nét đứt, hiện khi dời hay đổi màu, vẫn tính vào trần); lệnh sửa không đổi gì
trả về đúng tài liệu (giữ `hide`). | Hình người câu chỉ quay `+x` (`office-draw-people.js`, 688 dòng: không đụng). PO: mọi món đặt được thì thấy được, nhưng mặc định phải y hệt. | 6 |
| Q9 | **`lake.s`**: mặt nạ ≈ 8 × 7 (~40 ô, siêu ellip cùng `p` 2,4), hai chỗ tắm ở mũi bắc. **`mountain.s`**: một đỉnh (`h` 64, `R` 3,6), mặt nạ ≈ 7 × 7 gồm bóng sau đỉnh tới mép mặt nạ, **không** thác riêng, không vũng. Vẽ bằng chính các hàm vẽ thủ tục hôm nay (`drawWater`, `drawMountain`), không tranh tay. | Spec 12.10: "hình mới, vẽ ở GĐ4b", không nói cỡ. Khoảng 0,3 diện tích bản lớn; trên `s` vẫn còn chỗ cho văn phòng. | 7 |
| Q10 | **Tuỳ chọn hồ** `o: { ducks, fish, weed, lotus }`, thiếu = bật (mặc định không ghi `o`). Bốn công tắc trong bảng thuộc tính khi chọn một hồ, mỗi lần bấm một lệnh. Sen nằm trong ảnh nền (đổi `o.lotus` vẽ lại ảnh nền một lần); vịt, cá, bèo bỏ qua ở lượt sinh hoạt. *(Task 10:)* khoá
ảnh nền là `rev.art` (`landKey(…, art)`: `o` của hồ chỉ còn `lotus`), nên vịt, cá, bèo đổi 0 lần vẽ ảnh nền; `rev.land`
giữ nguyên. | R§2; spec 2 đã có trường `o`. | 6 |
| Q11 | **"Xoá trắng" và đổi cỡ xoá sạch**: không hồ, núi, thác, đình, ghế câu (US-L6). "Về mặc định" (mọi cỡ) trả đảo hôm nay. Chữ hộp xác nhận đổi ở 7 bảng. | US-L6; spec 12.15 chỉ giữ chúng "cho tới GĐ4b". | 3, 4 |
| Q12 | Tài liệu `s`/`l` đã lưu ở GĐ4a (cảnh lớn tại chỗ `SHIFT`): **không nâng cấp** — món ở nguyên toạ độ, nay là món thường. Ô núi ở đó thành mặt nạ + bóng thay cho "mọi ô sau dãy tới bờ" của `sizedLand`; ảnh `s`/`l` có thể khác vài điểm ảnh ở chân núi (không phải mặc định: xem bằng mắt, ghi nền mới). `LayoutShrink` giữ vị trí Task 12 thành hằng số đóng băng (không đọc `SHIFT` nữa). *(Task 3, sau review:)* hồ `lake.l` của tài liệu `s`/`l` GĐ4a nằm đúng `AT` mà chưa có `s` được `LayoutShrink.seed` ghi `s: [28, 17]` (theo chỗ, một lần, không đổi phiên bản), nên sen, bèo, làn vịt y hệt GĐ4a. Món nằm trên bóng núi mới (trên `s`: `10..12,-10`) **phải dời**: `check()` từ chối `fit.shadow` của núi, `args.with` nêu tên từng món (bảng trạng thái chọn chúng, lớp phủ đánh dấu); tài liệu trước Task 12 thì `LayoutShrink.fix` bỏ luôn món nằm trên bóng như món ngoài đất. *(Task 4, sau review:)* hạt giống `s` chỉ cho đời
sống hồ; khung của các hash vẽ (đá viền, lá sen, đá bước) lệch thêm `a` mà `LayoutShrink.seed` ghi cùng `s` (`a = AT −
[28, 17]`), nên hồ GĐ4a giữ đúng điểm ảnh của GĐ4a; dời hồ thì `s`, `a` đi theo, hình không đổi. | Không vứt công người dùng, không cần bước nâng cấp. Ràng buộc từng bit chỉ cho mặc định cỡ vừa. | 3 |
| Q13 | Bóng núi bỏ khỏi bãi cỏ của **người**. *(Sửa ở Task 3.)* Cả hai ô bóng trên đất của mặc định đều thuộc bãi cỏ hôm nay: `6,-16` người đi (`LAWN_WALK`, `PERSON`), `7,-13` có trong `LAWN_WALK_ALL` (bãi chó cắt từ đó) rồi bị vòng gấu (`BuildGrid.keep`) lấy khỏi bãi người. Con dấu `mountain.l` ghi **cả hai** là ngoại lệ đi được (`walkable` `[[11, 0], [12, 3]]`, có chú thích); chỉ `6,-16` thì `scene-default.json` lệch (`LAWN_WALK_ALL` mất `7,-13`). **Không** ghi lại fixture. | Mặc định từng bit (PO). Một ô sau sườn trái của đỉnh chính, lệch hình không đáng kể. | 3 |
| Q14 | Tab kho mới **"Hồ & núi"** (`build.group.scenery`): `lake.l`, `lake.s`, `mountain.l`, `mountain.s`, thác, đình, ghế câu, mỗi thẻ có dòng chú thích (`build.place.*`). *(Task 8, 10:)* bộ đếm Hồ/Núi/Thác chỉ hiện ở tab này (tab khác: Tất
cả, Bàn, Cây, Đèn); thứ tự thẻ đúng như trên (`SCENERY_ORDER`). Tên `mountain.s` ("Small peak", es "Montañita") chờ PO. | Bảng Xây một bảng bên phải (PO); nhóm theo việc người dùng làm. | 4, 7 |
| Q15 | G11: nút Xây dựng giữ chỗ dưới phải; thêm **gợi ý một lần** ("Tự xây đảo của bạn") cạnh nút cho tới lần đầu vào chế độ xây (`localStorage`, bọc `try/catch`; hình nền không bao giờ hiện). *(Task 11:)* gợi ý
không chặn chuột hay chạm nào (`pointer-events: none`): đảo dưới nó bấm được như thường; chỉ nút × của nó nhận bấm (nút
thật, bàn phím tới được) và tắt gợi ý vĩnh viễn như khi vào chế độ xây; nút Xây dựng lấy gợi ý làm mô tả
(`aria-describedby`). | Ít thay đổi giao diện nhất; R§5 nói thanh trên, nhưng 15b đã dời nút (PO đã thấy). | 10 |
| Q16 | G6: đảo **thôi nhấp nhô** trong chế độ xây (`wrapTop` 0). Ngoài chế độ xây như cũ. | Ô dưới con trỏ đứng yên không đổi giữa bóng và lúc bấm. | 10 |
| Q17 | Bàn giao GĐ4a dời sang GĐ5: G5 (khôi phục bản trước Xong: cần route mới + giao diện), G7 (lều tuyết mặc định ngoài mùa: sửa nào cũng đổi điểm ảnh của mặc định → PO quyết), G10 (đặt bằng bàn phím), US-20 (lật đồ nội thất), Task 9 M2 (iOS `gesturestart`), Task 9 M3 (`pointer: coarse` vs `any-pointer`: PO). | Không thuộc địa hình; giữ GĐ4b trong rủi ro đã nêu. | — |
| Q18 | `occluded` chỉ thay vùng cấm **của núi**; `wallReach`, `backX1` của chó (tường) giữ nguyên. | Spec 11 muốn thay cả ba; phần tường không thuộc địa hình, đổi nó đổi đường chó trong mặc định. | 3 |

**Bảng giới hạn theo cỡ (đề xuất, Q3)** — thêm vào `Catalog.SIZE_LIMITS`; các nhóm khác như GĐ4a Task 12:

| nhóm | `s` | `m` | `l` |
|---|---|---|---|
| `lake` (hai cỡ chung) | 2 | 3 | 4 |
| `mountain` (hai cỡ chung) | 1 | 2 | 2 |
| `falls` | 1 | 2 | 2 |
| `pavilion` (`max`/`maxBy`) | 2 | 3 | 4 |
| `fishing-chair` (`max`/`maxBy`) | 2 | 3 | 4 |

Cảnh lớn tính vào `total` như mọi món (mặc định hôm nay đã có 5 món cảnh).

## Ràng buộc chung

- Mọi ràng buộc của lộ trình, GĐ3 và GĐ4a: module `web/` ≤ 700 dòng, dòng ≤ 120 ký tự, `npx --yes prettier@3.3.3 --write`
  trên file `web/` đã sửa (và `--check` trước mỗi commit, final review GĐ4a M6), module mới vào đồ thị import của
  `web/main.js` và/hoặc `web/assets-main.js`, chữ qua `tr()` đủ 7 bảng (vi en ja ko zh es th), module thuần (`layout-*`,
  `build-*`, `catalog-*`, `island-land*`, `island-lake.js`, `scenery-stamp.js`) không import `office-scene.js`/React/DOM và
  chạy trên Node 18, không push, không đụng cổng 4317, `~/.claude-terrarium`, `~/.claude/sessions`; dừng tiến trình theo PID;
  công cụ dùng `__office.useLayout(doc)`.
- **Hub là MỘT server; GĐ4b không đổi hub** (không `server.js` hub, không `lib/public-view.js`, không giao thức thế giới).
  Chế độ hub vẫn ghim đảo mặc định (spec 12.12); mọi đường đọc mới phải chạy được với `Built` mặc định qua `withBuilt`.
- **Hiệu năng là ưu tiên số một (PO).** Mỗi khung hình (đời sống hồ của nhiều hồ, thác, đình, lớp phủ, bóng đặt): không cấp
  phát theo hồ/món/ô (không mảng, đối tượng, closure, chuỗi mới; dùng lại bộ đệm), không Map/Set mới, không nối chuỗi làm khoá,
  không `getImageData`/`shadowBlur`/filter/gradient/canvas mới. Con dấu tính **một lần mỗi định nghĩa** (nhớ trong module);
  đời sống hồ tính **một lần mỗi `Built`** và dùng lại khi `landKey` không đổi (`prev`). Logic: O(ô + món) mỗi lệnh. Bóng đặt
  của hồ/núi là ảnh vẽ sẵn theo `(def, look, k)`, không vẽ lại nước mỗi lần chuột nhúc nhích.
- **Cỡ vừa không đổi một bit.** Mặc định (`layout: null` và `make()`), mọi cảnh của ma trận: op-log `scene-oplog`, golden
  12/12 so `<base-gd4a>` **không** `--tolerance`, `tests/fixtures/scene-default.json` (lớp dữ liệu), `adopt-diff` — bằng nhau
  từng bit. Không ghi lại fixture nào của mặc định ở GĐ4b; muốn đổi phải hỏi PO.
- **Chỗ có hành vi chỉ chạy khi được đặt (PO).** Tắm chỉ có ở chỗ tắm của hồ đã đặt; câu chỉ có ở ghế câu (ghế cần nước);
  sân trượt băng, băng của thú Giáng sinh, kiểu rời đảo "xuống hồ" chỉ khi có hồ. Đảo không hồ: không lỗi, không chỗ ma.
- **Đặt tới `max` thì về công cụ Chọn (PO)**, cả cho cảnh lớn, theo `maxOf(def, size)` và `limitsOf(size)`.
- **Mọi món đặt được thì thấy được (PO).** Quét `tests/placed-drawn.test.mjs` thêm mọi định nghĩa cảnh trên ba cỡ; bóng núi
  cấm đặt nên không gì nấp sau núi; mọi thẻ kho có hình.
- **Bảng Xây là một bảng bên phải (PO); chạm dùng được.** Tab "Hồ & núi", công tắc của hồ đều trong bảng; đặt/dời cảnh lớn
  bằng một ngón như mọi món (không cử chỉ mới).
- **Nâng cấp tài liệu không bao giờ bỏ nội dung âm thầm** và đảo luôn tải được (bài học Task 12): mọi đổi về tài liệu cũ có
  test trên `tests/fixtures/town-l-task4.json`, `old-l-default-w7.json`, `old-l-default-w6s4.json` và một tài liệu `s`/`l`
  của GĐ4a (`blank` cũ, `town('l')` cũ) — `LayoutSchema.clean` ok, `take().why === null`, dựng không ném.
- **Sau mỗi task:** `node --test tests/*.test.mjs` PASS (test thời gian chập chờn: chạy lại riêng file đó); không làm yếu
  khẳng định nào của test cũ (sửa dòng import thì được; các test cố ý đổi được nêu trong task: "Xoá trắng giữ cảnh" của
  GĐ3/GĐ4a, `scenery.anchor`/`scenery.missing`, `SHIFT`, `blank('m')` cũ — mỗi cái thay bằng test của hành vi mới).
- File sát trần: `dog-logic.js` 699, `island-life.js` 697, `office-draw-people.js` 688, `office.js` 679, `layout-rules.js`
  662, `island-land.js` 600, `shell-paint.js` 585, `island-art.js` 582 → code mới vào file mới; tại chỗ chỉ sửa dòng đọc.
  `island-life.js`: **tách trước** phần thác/hồ (`geometry` của nước, `drawMainFall`, `drawMist`, `drawRainbow`,
  `drawWater`) sang `web/island-life-water.js` (dời nguyên văn, op-log y hệt) rồi mới đổi sang danh sách. `dog-logic.js`,
  `office-draw-people.js` không đụng.
- **Tên thật sau GĐ4a** (dùng đúng các tên này): `Built = { rev: { all, land, shell, items, nav }, frame, island, holiday,
  shell, buildings, zones, zoneAt, entries, landing, desks, grid, items: [{ it, def, light }], byId, seats, spots,
  places: { stand }, critters, props, draw, issues, hidden, legacy, size, limits }`; `LayoutBuild.build(layout, { events,
  own, prev })`, `landKey`, `BASES`; `BuildLand.make(layout, placed, issues, own, base)`, `BuildLand.{ LAND, DEN, LANDING,
  anchors }`; `IslandLand.{ SHAPES, SHIFT, landOf, freeze, buildIsland, trailsOf }`; `IslandLandSize.sizedLand`;
  `lakeOf` (`web/island-lake.js`: `pavilionOf`, `lotusOf`, `duckweedOf`, `duckLanes`, `restOf`); `mountainOf`;
  `LayoutDefault.{ make, blank, eventItems, HIDDEN, FREE_SPOTS }` (`KEPT`); `LayoutShrink.{ fix, OLD }`; `LayoutLand.{ off,
  clean }`; `LayoutRules.{ check, fits, fitsShell, counts, RULES }`; `LayoutRulesShell` (`makeCtx` `bad` 0–4, `pairOk`);
  `LayoutReach.{ of, ok, seeds, cached, ghost }`; `LayoutOps.{ addItem, moveItems, removeItems, duplicate, setItem, reset,
  resize }`; `Catalog.{ LIMITS, SIZE_LIMITS, limitsOf, maxOf, footprint, problems, placeable }`; `BuildPlaces.make` (tập
  `behind`, `stoneH`); `BuildSpots.spots` (bản `built` của `scenery.lake.l`); `BuildGrid` (`WATER`, `PERSON`);
  `ItemPaint.register` (`item-paint-scene.js`: `scenery.lake.l|mountain.l|falls`); `EditState.reduce`, `EditPanel`
  (`data-panel` `head | tools | status | main | view | animals | island`), `EditInventory.{ groups, grid, panel }` (`GROUPS`,
  `BUILD`, `NOTE`), `EditProps.{ model, panel }`, `EditPick`, `EditOverlay`, `EditThumb.{ of, sprite, batch }`; `DrawSprite`
  (`draw-sprite.js`, `STATS`, `KEEP`); `DrawCull.{ boxes, view, off }`; `office-instances.js` `WINDOWS` (chỉ cạnh `n`);
  `office-draw-festive.js` `windowPen`, `WIN_AT`, `dressWalls`; `decor-wall.js` `F.window`, `windowLeft`.

## Tên mới chốt ở GĐ4b (mọi task dùng đúng các hình dạng này)

```js
// web/scenery-stamp.js — thuần (mới, Task 2)
SceneryStamp.of(defId) → Stamp       // một lần mỗi định nghĩa, đóng băng; lake.l, mountain.l tách từ IslandLand.landOf('m')
                                     // (toạ độ tương đối với ô neo = góc hộp của ô), lake.s, mountain.s từ dữ liệu (Task 7)
// Stamp hồ:  { kind: 'lake', w, h, cells: [[dx, dy]], baths: [[dx, dy]] }
// Stamp núi: { kind: 'mountain', w, h, cells: [[dx, dy]], peaks: [{ dx, dy, h, R, main }], gap: { dx, dy, z, w } | null,
//              pool: [[dx, dy]], shadow: [[dx, dy]], walkable: [[dx, dy]] }    // shadow: ô hình núi phủ, ngoài mặt nạ (Q1)
SceneryStamp.lakeAt(p, { pavilion, falls, chair, seed }) → Lake    // p = { it, def } của món hồ; pavilion/falls/chair: món
                                                                    // đi theo đã tìm (null nếu không)
SceneryStamp.mountainAt(p) → Mountain
// Lake     = { id, d, x, y, cells: Set<'x,y'>, baths: [{ x, y }], o: { ducks, fish, weed, lotus },
//              pavilion: { id, x, y, pillar: { x, y }, path: [{ x, y }] } | null, lotus, duckweed, lanes }
// Mountain = { id, d, x, y, cells: Set, peaks, gap | null, pool: { cells: Set, rim: [{ x, y }] }, shadow: Set }
// web/island-lake.js — thuần
IslandLake.stonesOf(cells, pillar, baths) → [{ x, y }] | null      // lineTo của pavilionOf, tách nguyên văn
IslandLake.lifeOf({ cells, baths, pillar, falls, fish, seed }) → { lotus, duckweed, lanes }
                                     // tính trong khung của hạt giống seed rồi dịch (spec 3.3); pillar/falls/fish null được
// Built.island (ISLAND): thêm thuộc tính KHÔNG đếm được (Q2)
ISLAND.lakes: Lake[]; ISLAND.mountains: Mountain[]; ISLAND.falls: [{ id, x, y }]; ISLAND.pavilions: Lake['pavilion'][]
ISLAND.occluded: Set<'x,y'>          // hợp các bóng núi (người, chó, thú không đi; không gì đặt)
// các trường đếm được = view gộp (Q2), bằng hệt hôm nay khi có một hồ, một núi, một thác, một đình
// web/build-land.js
BuildLand.make(layout, placed, issues, own, base) // dựng cảnh lớn từ món (SceneryStamp); base = đất trần + cảnh đã dựng
BuildLand.LAND_DEFS: Set<defId>      // món góp vào đất: scenery.*, pavilion, fishing-chair (landKey, ảnh nền)
// (BuildLand.anchors bỏ; vị trí Task 12 của s/l đóng băng trong layout-shrink.js: LayoutShrink.AT)
// web/island-land.js
IslandLand.landOf('s' | 'l')         // lục giác trần: cells, list, depth, bounds, shape, spots [], decor [], lamps [],
                                     // paths trailsOf([]); không hồ, không núi (bỏ SHIFT, bỏ phần cảnh của sizedLand)
// web/layout-build.js
landKey(size, items)                 // + mọi món của BuildLand.LAND_DEFS: d, x, y, f, s, o
// web/layout-rules-scenery.js — thuần (mới, Task 3)
LayoutRulesScenery.check(built, ctx, it, def, out)   // một món cảnh/đình/ghế câu/thác; check() và fits() cùng gọi
LayoutRulesScenery.RULES = { 'scenery.clear': 'reject', 'fit.shadow': 'reject', 'lake.spill': 'pending',
                             'falls.shore': 'pending', 'pavilion.stones': 'reject', 'pavilion.one': 'reject',
                             'chair.water': 'pending' }
// web/layout-ops.js
LayoutOps.riders(doc, id) → [id]     // Q6: đình, thác trên nước của hồ id; ghế câu quay ra chỉ hồ đó
// moveItems/removeItems mang theo riders; duplicate không
// web/catalog-scenery.js
SCENERY_DEFS: scenery.lake.l, scenery.lake.s, scenery.mountain.l, scenery.mountain.s, scenery.falls — movable: true,
              max/maxBy theo Q3; pavilion, fishing-chair dời sang group 'scenery' (movable: true, maxBy)
// web/edit-inventory.js
GROUPS += 'scenery' (sau 'outdoor'); NOTE += lake, falls, pavilion, fishing-chair
// web/edit-props.js
EditProps.model(state).lake → { o: { ducks, fish, weed, lotus } } | undefined   // khi chọn một hồ
// web/office-instances.js
WINDOWS[i] = { id, x, y, side: 'n' | 'w', lift, lowered }  // cửa sổ cả hai cạnh (Task 9)
// web/office-draw-festive.js
windowPen(X, Y, side) → [x, y]       // side 'w': khung kính dốc ngược (gương của 'n')
```

## Bàn giao từ GĐ4a (và trước) cho GĐ4b — phân loại

| # | Việc | Nguồn | Xử lý |
|---|---|---|---|
| D0 | Ghi `<base-gd4a>` golden (12 cảnh mặc định) và nền `s`/`l` (`blank('s')`, `blank('l')`, `town('l')`, `--eval`) ở `43e22df`; đo nền hiệu năng (mặc định 3 cảnh, `heavy()`, `town()`, `town('s')`, `town('l')` zoom nhà và zoom 1). Ghi đường dẫn vào dòng này (nền `town-l` của Task 11 M4 được kiểm lại một lần ở đây). **Xong (Task 1):** ở `43e22df`, trong scratchpad của phiên: `golden-base-gd4b` (mặc định, `<base-gd4a>` của các task sau), `golden-base-gd4b-blank-s`, `-blank-l`, `-town-l`; nền hiệu năng `gd4b/base-rounds.log` (3 vòng) | final review Task 11 M4 | trước Task 1 |
| D1 | US-L1…US-L7: cảnh lớn đặt được, tuỳ chọn hồ, đình và ghế câu, không hồ không tắm/câu, trần 3/2/2, Xoá trắng xoá cảnh và bỏ `SHIFT`, cửa sổ cạnh `w` | `us-audit.md` | 1–9 |
| D2 | M2: hình cửa sổ vẽ lại ~1,2 lần mỗi khung trên `l` khi thời gian chạy (`ImageBitmap` mới mỗi đổi trạng thái) | final review | **GĐ4b**, Task 9 (đụng cửa sổ) |
| D3 | M5: chi phí vẽ lại hình đã dán khi zoom dừng trên `l` (chưa đo) | final review | **GĐ4b**, Task 11 (đo; > 100 ms thì rải qua nhiều khung) |
| D4 | G9: dời một món **đã có** cắt đường chỉ bị từ chối lúc bấm | sổ fix wave | **GĐ4b**, Task 4 (hồ/núi là món dời lớn nhất) |
| D5 | G5: undo sau Xong ("khôi phục bản trước") | US audit | GĐ5 (Q17) |
| D6 | G6: đảo nhấp nhô trong chế độ xây | US audit | **GĐ4b**, Task 10 (Q16) |
| D7 | G7: lều tuyết mặc định thấy trong chế độ xây, không thấy trên đảo sống ngoài mùa đông | US audit | GĐ5 (Q17: đổi điểm ảnh mặc định → PO) |
| D8 | G11: khó tìm nút Xây dựng | US audit | **GĐ4b**, Task 10 (Q15) |
| D9 | Task 2 m2: dựng `s`/`l` không `own` khi có sự kiện thêm nhà thờ/cây ở toạ độ `m` (không ai gặp) | sổ GĐ4a | **GĐ4b**, Task 10 |
| D10 | Task 5 M3: khẳng định "món cao nhất" của `placed-drawn.test.mjs:64` tự đúng | final review | **GĐ4b**, Task 11 (quét thêm cảnh lớn) |
| D11 | Task 7 M1: test 0 cấp phát không chạy mọi nhánh cắt nút | final review | **GĐ4b**, Task 11 |
| D12 | Task 7 M2: không có test "hình của mọi hàm vẽ nằm trong hộp cắt" — cần trước khi thêm hàm vẽ mới (đình dời được) | final review | **GĐ4b**, Task 11 |
| D13 | Task 9 M4: thẻ Gờ kính mờ | final review | **GĐ4b**, Task 10 |
| D14 | Task 9 M6: hợp đồng dùng lại của `setCam` chưa ghi | final review | **GĐ4b**, Task 10 (một dòng chú thích) |
| D15 | `event.fixed` chết trong luật và lệnh (định nghĩa sự kiện duy nhất đã `movable`) | GĐ3 final review M4, kế hoạch GĐ4a | **GĐ4b**, Task 10 |
| D16 | Cửa sổ trên cạnh `w` không có trang trí lễ (sương giá, ngôi sao) | GĐ3 T7 M7 | **GĐ4b**, Task 9 (= US-L7) |
| D17 | B9: ghế câu của mặc định ẩn, hình vẽ thêm một cần câu | GĐ2 Task 6 | **GĐ4b**, Task 6 (Q8) |
| D18 | M3: `landOf('l')` lạnh và dựng `l` có `prev` sát ngưỡng khi máy tải nặng | final review | **GĐ4b**: Task 3 ghim lại (đất `l` trần rẻ hơn; giữ cổng tỉ lệ `l/m`) |
| D19 | M6: prettier chưa kiểm | final review | **GĐ4b**: "Ràng buộc chung", mỗi task |
| D20 | G10 bàn phím; US-20 lật đồ nội thất; Task 9 M2 iOS, M3 `any-pointer` | US audit, final review | GĐ5 (Q17) |
| D21 | Danh sách issue không có trần khi tài liệu khổng lồ | final review | Hub |

Các dòng thuộc GĐ5, Hub: ở mục "Đẩy sang giai đoạn sau".

---

## Nửa 4b-A — một hồ, một núi dời được (dữ liệu thuần trước, editor sau)

### Task 1: Hồ, núi, thác, đình thành danh sách ở mọi người đọc (một hồ: y hệt)

**Files:** Create `web/island-life-water.js` (tách nguyên văn khỏi `island-life.js` 697 dòng trước mọi sửa: `geometry` phần nước,
`drawWater`, `drawMainFall`, `drawMist`, `drawRainbow`; commit riêng, op-log y hệt), `tests/scenery-lists.test.mjs`; Modify
`web/island-land.js` và `web/island-land-size.js` (gắn `lakes`, `mountains`, `falls`, `pavilions`, `occluded` không đếm được
vào đất của mỗi cỡ: một phần tử mỗi thứ, dựng từ trường hôm nay; `freeze` đi cả thuộc tính không đếm được),
`web/build-land.js` (`ISLAND` mang các danh sách qua bản sao), `web/island-life.js`, `web/island-life-water.js`,
`web/island-lake-life.js`, `web/island-art-lake.js` (`lakeField` lặp `falls`; `drawLakeDecor`, `drawPavilion` lặp),
`web/island-art-mountain.js` (`drawMountain`/`drawPool` nhận một `Mountain`; `gap` null được), `web/island-art.js`
(`pavilionLantern` theo danh sách), `web/sky-island.js` (`shoreFace`/tuyết mép theo tập ô thác), `web/build-places.js`,
`web/build-grid.js`, `web/build-spots.js` (chỗ tắm theo từng hồ, khoá theo id món hồ), `web/season-island.js`,
`web/snow-logic.js`, `web/island-art-snow.js`, `web/island-art-season.js`, `web/sky-logic.js`, `web/office-draw-static.js`
(nút đình theo danh sách), `web/office-draw-xmas.js` (đèn mái đình mỗi đình), `web/office-draw-walk.js`, `web/item-paint-scene.js`
(vẫn đọc view gộp ở bước này), `web/event-critters.js`, `web/event-idle.js`, `web/fate-logic.js` (danh sách rỗng được),
`tests/scene-captures.test.mjs` (bánh cóc: không người đọc mới nào của `ISLAND.pavilion|waterfall` ngoài `legacy`)

**Interfaces:** như "Tên mới chốt" (Q2). Ở task này danh sách vẫn dựng **từ đất** (`landOf`), chưa từ món. Mỗi hàm vẽ/sinh
hoạt lặp danh sách bằng chỉ số (không `forEach`/closure mới mỗi khung); dữ liệu suy ra theo danh sách nhớ theo đảo
(`WeakMap` hôm nay của `island-lake-life.js`, `island-life.js`), không theo khung hình. Danh sách rỗng: không vẽ, không chỗ,
không ném.

- [ ] **Bước 1:** test hỏng trước (`scenery-lists.test.mjs`): đất `m` có `lakes.length === 1`, `mountains.length === 1`,
  `falls.length === 1`, `pavilions.length === 1`, view gộp `deepEqual` các trường hôm nay; `Object.keys(ISLAND)` không đổi;
  `snapshotScene()` bằng `scene-default.json` (không ghi lại); một đảo `l` tự dựng trong test với **hai** hồ (hồ `m` dời bằng
  `IslandLandSize.lakeMoved` tới hai chỗ trên đất `l`) và **không** núi: ảnh nền (canvas giả), 600 khung đời sống, `BuildPlaces`,
  `BuildSpots`, `EventCritters.places`, `EventIdle.layout`, `FatePlaces` không ném, chỗ tắm = 4, đá bước, sen, vịt của cả hai hồ
  có lệnh vẽ; một đảo không hồ, không núi: không ném, 0 chỗ tắm, không sân trượt băng, rời đảo không chọn "xuống hồ";
  600 khung đời sống hai hồ: 0 mảng/đối tượng mới (bẫy cấp phát như GĐ4a).
- [ ] **Bước 2:** mặc định: op-log 6 cảnh × 0/16 agent y hệt, `adopt-diff`, `adopt-poison` qua; golden 12/12 từng bit so
  `<base-gd4a>`. Commit `refactor: the island's lake, mountain, falls and pavilion as lists, today's fields kept as their view`.

### Task 2: Con dấu cảnh lớn — `SceneryStamp`, đời sống hồ theo hạt giống, bóng núi

**Files:** Create `web/scenery-stamp.js`, `tests/scenery-stamp.test.mjs`; Modify `web/island-lake.js` (`stonesOf` tách
từ `pavilionOf`; `lifeOf` gói `lotusOf`/`duckweedOf`/`duckLanes` với `calm` theo thác và hàng câu theo ghế như hôm nay;
`pavilionOf` gọi `stonesOf`), `web/build-places.js` (công thức `stoneH` dời sang con dấu: một nguồn)

**Interfaces:** như "Tên mới chốt".
- `SceneryStamp.of('scenery.lake.l')`: ô hồ của `landOf('m')` trừ ô neo `(28, 17)`; `baths` = chỗ tắm; mặt nạ của định nghĩa
  bằng hệt (test có sẵn `catalog-placements`).
- `SceneryStamp.of('scenery.mountain.l')`: ô núi + vũng trừ ô neo `(-5, -16)`, đỉnh, khe, vũng, viền vũng; `shadow` = mọi ô
  của tập `behind` hôm nay (`build-places.js`, `r = max(2, ceil(stoneH / 8))` hàng chéo, ±1 ngang) trừ ô mặt nạ, tương đối.
- `lakeAt(p, …)`: ô = con dấu + `(x, y)`; đình: `pillar` = ô của món đình, `path = stonesOf(...)`; `lotus/duckweed/lanes =
  lifeOf({ …, seed: it.s ?? [x, y] })` — tính với hồ đặt tại hạt giống rồi dịch `(x − sx, y − sy)` (hash theo ô của hạt giống:
  dời hồ không đổi dáng, spec 3.3). `o` từ `it.o` (thiếu = bật).
- `mountainAt(p)`: dịch con dấu; `shadow` dịch; `gap`/`pool` null khi con dấu không có.
- Nhớ: con dấu một lần mỗi định nghĩa (đóng băng); `lakeAt` nhớ theo khoá `(d, x, y, s, đình, thác, ghế, o)` trong một `Map` giới
  hạn 16 khoá (bỏ cũ nhất).

- [ ] **Bước 1:** test hỏng trước: tại ô neo mặc định với đình, thác, ghế mặc định, `lakeAt` `deepEqual` hồ của `landOf('m')`
  (`pond.cells`, `spots`, `pavilion`, `lotus`, `duckweed`, `ducks.lanes`), `mountainAt` `deepEqual` núi của `landOf('m')`;
  `shadow ∪ mask` của núi mặc định ⊇ tập `behind` của `build-places.js` hôm nay trên ô đất (vét cạn), ở mặc định bóng trên đất
  ngoài mặt nạ đúng `{6,-16; 7,-13}`; dời hồ `(+3, −2)` với `s` giữ: mọi toạ độ (ô, đá bước, sen, bèo, điểm làn vịt) bằng bản cũ
  dịch `(+3, −2)`; hồ không đình: `lifeOf` không ném, không lá sen trong vòng 2 ô… (luật hôm nay không áp), làn vịt nằm trên
  nước; `stonesOf` trả `null` khi đường bị chỗ tắm chắn; con dấu và kết quả đóng băng (ghi vào → ném); `lakeAt` lạnh ≤ 3 ms
  (trung vị 9), trúng nhớ ≤ 0,05 ms; con dấu lạnh ≤ 2 ms mỗi định nghĩa.
- [ ] **Bước 2:** `island-land.test.mjs`, `island-land-sizes.test.mjs` không đổi; op-log mặc định y hệt. Commit
  `feat: the lake and the mountain as stamps: the same data wherever they stand, the lake's life by its shape tile`.

### Task 3: Dựng cảnh lớn từ món; đất trần cho `s`/`l`; luật của cảnh lớn; `blank` trần

**Files:** Create `web/layout-rules-scenery.js`, `tests/scenery-build.test.mjs`, `tests/scenery-rules.test.mjs`; Modify
`web/build-land.js` (dựng `lakes/mountains/falls/pavilions/occluded` từ món qua `SceneryStamp`, view gộp; `LAND_DEFS`; bỏ
`anchors`, `scenery.anchor`, `scenery.missing`), `web/island-land.js` và `web/island-land-size.js` (`landOf('s'|'l')` trần;
bỏ `SHIFT`; `sizedLand` chỉ còn hình lục giác), `web/layout-build.js` (`landKey` theo `LAND_DEFS` gồm `s` và `o`; `BASES`
giữ đất đã dựng cảnh), `web/build-grid.js` (nước = ô của hồ; `occluded` không `PERSON`, trừ `walkable` của con dấu — Q13),
`web/build-places.js` (`behind` ← `ISLAND.occluded`; `WATER` = nước hồ ∪ vũng), `web/layout-rules.js` (chỉ dòng gọi:
`LayoutRulesScenery.check` trong `check()` và `fits()`, gộp `RULES`; bỏ nhánh `def.layer === 'scenery'` bỏ qua),
`web/layout-rules-shell.js` (`bad` 2 = núi ∪ bóng, 3 = ô cảnh lớn theo món), `web/layout-land.js` (`off(doc)` theo món cảnh
của tài liệu, `off(size)` = đất trần), `web/layout-shrink.js` (`AT`: vị trí Task 12 của năm món cảnh trên `s`/`l`, đóng
băng bằng số; `floorOk` đọc con dấu tại `AT`), `web/layout-default.js` (`blank(size)` trần: bỏ `KEPT`), `web/layout-ops.js`
(`reset 'blank'`, `resize` theo `blank` mới; chú thích), `web/layout-migrate.js` (chỉ chú thích: không bước mới),
`web/i18n/*.js` (`rules.scenery.clear`, `rules.fit.shadow`, `rules.lake.spill`, `rules.falls.shore`, `rules.pavilion.stones`,
`rules.pavilion.one`, `rules.chair.water`; chữ `build.clear.confirm`, `build.size.warn` theo Q11),
`tests/island-land-sizes.test.mjs`, `tests/layout-sizes.test.mjs`, `tests/layout-shrink.test.mjs`, `tests/layout-land.test.mjs`
(thay khẳng định "giữ cảnh"/`SHIFT` bằng khẳng định mới, nêu trong commit)

**Interfaces (luật, Q4, Q5, Q7, Q8; `LayoutRulesScenery`):**
- `scenery.clear` (từ chối): ô mặt nạ của hồ/núi/thác/đình không trên ô không phải đất, ô của món khác (cả cảnh lớn khác: hai
  hồ đè nhau đỏ — US-L1), sàn, ô lối (`tiles`), hoa, cạnh có tường trong hộp, `LANDING` của cỡ; lối vườn `trail` được chạm nước
  nhưng không nằm trên mặt nạ núi. Hồ đặt cạnh sàn: chạy `floor.margin` của sàn đó (bóng đặt đỏ ngay, không đợi bấm).
- `fit.shadow` (từ chối): ô bóng của một núi không chứa món, sàn, lối, hoa, tường; một núi đặt xuống không được để bóng của nó
  phủ những thứ đó. Bóng ngoài đất được (bầu trời).
- `lake.spill` (dang dở): hồ có ô nước mà mặt `+y` hay `+x` là biển, và không thác nào đứng trên một ô như thế của hồ đó.
- `falls.shore` (dang dở; `fits()` trả nó nên bóng đỏ): thác không trên ô nước của một hồ, hay mặt `+y` của ô đó không phải biển.
  Thác dang dở không vẽ (`ISLAND.falls` chỉ có thác đúng chỗ).
- `pavilion.stones` (từ chối): 3 × 3 quanh trụ không phải nước của một hồ, hoặc `stonesOf` → `null`; `pavilion.one` (từ chối):
  hồ đã có đình khác. `chair.water` (dang dở; bóng đỏ): ô `+x` của ghế không phải nước hồ.
- Mặc định qua mọi luật (0 `reject`/`pending`). Ở GĐ4b `fit.frame` áp cả cho cảnh lớn (`height` của núi 102/64).
- Món đi theo chưa có ở task này (Task 4); trần `lake/mountain/falls` vẫn 1 mỗi định nghĩa (`max: 1`) cho tới Task 8.

- [ ] **Bước 1:** test hỏng trước (`scenery-build.test.mjs`): `build(make())` — `snapshotScene()` bằng `scene-default.json`
  (mọi trường đếm được của `ISLAND`, không ghi lại), danh sách không đếm được `deepEqual` danh sách của Task 1 (dựng từ đất),
  mặc định op-log y hệt; `build(make())`
  không còn issue `scenery.*`; `blank(size)` của ba cỡ: 0 món, `LayoutSchema.clean` ok, 0 `reject`/`pending`, `lakes`,
  `mountains` rỗng, 0 chỗ tắm/câu, `build` với `events: ['christmas']` và `own` true/false không ném, 600 bước mô phỏng 16
  agent không ném; `landOf('s'|'l')` không `pond`/`mountain` có ô; tài liệu GĐ4a (`blank('l')` và `town('l')` cũ, `town-l-task4`,
  hai `old-l-default-*`): `clean` ok, `take().why === null`, dựng không issue dựng, hồ/núi ở đúng toạ độ cũ, ô hồ bằng ô hồ của
  GĐ4a (ô núi ⊆ ô núi cũ, phần thiếu ⊆ bóng); `landOf('l')` lạnh ≤ 25 ms hoặc tỉ lệ `l/m` ≤ 1 (cổng của Task 12 fix m3).
  `scenery-rules.test.mjs`: hồ thứ hai đè hồ thứ nhất → `scenery.clear`; hồ trên sàn → từ chối; hồ cách sàn 0 ô → `floor.margin`
  trong `fits()`; hồ trên `LANDING` → từ chối; núi `(x, y)` mà bóng phủ một cây → `fit.shadow`; cây vào bóng → `fit.shadow`;
  hồ chạm biển không thác → `lake.spill` dang dở, thêm thác đúng chỗ → hết; thác giữa cỏ → `falls.shore`; đình sát bờ →
  `pavilion.stones`; đình thứ hai cùng hồ → `pavilion.one`; ghế quay ra cỏ → `chair.water`; server (`lib/layout-check`) trả
  cùng mã.
- [ ] **Bước 2:** đo: `build(make())` có `prev` ≤ 20 ms; dựng lại khi chỉ dời một hồ (không `prev` của đất) ≤ 40 ms trên `l`;
  `check` mặc định ≤ 2 ms; op-log mặc định y hệt; ảnh `blank('s'|'l')` (giờ trần) và `town('l')` cũ xem bằng mắt, ghi nền mới.
  Commit `feat: the lake, the mountain, the falls and the pavilion built from their items; bare small and large lands; the
  scenery's rules`.
- Ghi chú: bóng núi trên bãi người của mặc định (`6,-16`, `7,-13`): làm theo Q13 (ngoại lệ `walkable` của con dấu, cả hai ô),
  không ghi lại.

### Task 4: Editor — dời, xoá, đặt một hồ và một núi; món đi theo; bóng đặt thật cho lệnh dời (G9)

**Files:** Create `web/scenery-ghost.js` (ảnh vẽ sẵn của con dấu cho bóng đặt và thẻ kho: một "đảo nhỏ" của con dấu, nhớ theo
`(def, look, k)`), `tests/scenery-edit.test.mjs`; Modify `web/catalog-scenery.js` (`movable: true` cho `lake.l`,
`mountain.l`), `web/item-paint-scene.js` (hàm vẽ của hồ/núi vẽ con dấu của **định nghĩa**, không đọc `ISLAND` của cảnh),
`web/layout-ops.js` (`riders`; `moveItems`/`removeItems` mang theo; lần dời đầu ghi `s` như mọi món), `web/edit-pick.js`
(cảnh lớn chọn được theo mặt nạ như đồ thấp; thứ tự ưu tiên: thác, đình, ghế, rồi hồ/núi), `web/edit-overlay.js` (bóng của
cảnh lớn = `SceneryGhost`; nét đứt của ô bóng núi khi đang đặt/dời núi), `web/edit-inventory.js` (tab `scenery`, `NOTE`),
`web/layout-reach.js` (`ghost(built, it, def, id?)`: món đang dời được bỏ khỏi chỗ cũ trước khi loang — G9),
`web/layout-rules.js` (dòng gọi `ghost` cho cả `cand.id`), `web/edit-thumb.js` (thẻ cảnh lớn qua `SceneryGhost`),
`web/i18n/*.js` (`build.group.scenery`, `build.place.lake`, `build.place.mountain`), `tests/move-kinds.mjs` (`lake`,
`mountain` vào `MOVABLE`), `tests/move-test.test.mjs`, `tests/ghost-reach.test.mjs`, `tests/edit-inventory.test.mjs`,
`tests/edit-pick.test.mjs`

**Interfaces:**
- `riders(doc, id)`: với một hồ: đình có trụ trên nước của nó, thác trên ô nước của nó, ghế câu có ô `+x` là nước của nó **và**
  không chạm hồ nào khác. Không phải hồ → `[]`. `moveItems(doc, ids, dx, dy)` gộp `riders` của mọi hồ trong `ids` (không
  trùng); `removeItems` cũng vậy. `duplicate` không gộp (Q6).
- Dời-thử (spec 5.3) cho `lake` và `mountain`: đặt hồ/núi **giữa đảo `l`** (không phải ở mũi, vì `(+2, +1)` ra khỏi đất), dời
  `(+2, +1)`: lệnh vẽ của nước, đá bước, sen, núi, vũng trong ảnh nền bằng bản gốc dịch `(+16, +24)` px.
- Bóng đặt: `SceneryGhost.sprite(def, look, k)` vẽ một lần (cùng hàm vẽ của ảnh nền trên đất giả = mặt nạ + một vòng cỏ), dán
  ở 60% alpha; 0 lần vẽ nước khi chuột nhúc nhích.
- G9: `fits()` cho một lệnh dời (`cand.id`) cũng loang như món mới (một lần mỗi khi ô dưới con trỏ đổi), món đó (và món đi theo)
  bỏ khỏi chỗ cũ: bóng đỏ khi chỗ mới cắt đường tới bàn, cửa, toilet.
- Hồ/núi mặc định là món như mọi món: chọn, dời, xoá, undo; "Về mặc định" trả lại.

- [ ] **Bước 1:** test hỏng trước (`scenery-edit.test.mjs`, office giả như GĐ4a): chọn hồ mặc định bằng một nhấp trên nước →
  `sel` = hồ; nhấp trên đình → đình; dời hồ mặc định vào giữa đảo bằng kéo (chuột) và bằng một ngón (chạm) → một lệnh, đình,
  thác và ghế câu đi theo (thác thành `falls.shore` dang dở, nút Xong tắt, dòng trạng thái nói lý do); undo trả đúng tài liệu; xoá
  hồ → đình, thác, ghế đi cùng, 0 chỗ tắm, 0 chỗ câu, một mục `past`; dời núi mặc định vào giữa `l` → bóng của nó cấm đặt cây
  (đỏ, lý do `fit.shadow`), người không đi vào bóng (`grid`); đặt `lake.l` vào `blank('m')` từ tab "Hồ & núi" → tới `max` (1 ở task
  này) thì về Chọn; dời một cái bàn tới chỗ chắn cửa duy nhất của một phòng → bóng **đỏ** trước khi nhả (G9), 0 lệnh khi nhả;
  dời-thử `lake`, `mountain` qua; 120 lần chuột nhúc nhích khi kéo hồ → 0 lần vẽ nước, 0 lần dựng, loang ≤ 120 lần và chỉ khi
  ô đổi; thẻ kho của bốn món cảnh có ≥ 200 điểm ảnh khác nền.
- [ ] **Bước 2:** thử tay (cổng riêng, `HOME` tạm, trình duyệt tự động; chuột 1440 × 900 và chạm 1180 × 820): mặc định → dời
  hồ và núi sang chỗ khác (xoá thác trước), Xong, tải lại, mở hình nền → đúng chỗ mới; Về mặc định, Xong → tài liệu đã lưu bằng `LayoutDefault.make({ events:
  [] })` trừ `nextId` *(sửa sau review Task 4: tài liệu của chính người dùng không tự nhận món sự kiện, `own`, nên không thể
  bằng golden mặc định từng bit; xem G7 ở GĐ5)*. Ảnh chụp bảng. Commit `feat: move, place and remove the lake and the mountain; what stands on a lake goes
  with it; a move's ghost floods too`.

**Điều kiện xong 4b-A ("1 + 1 dời được", spec 12.10):** dời hồ và núi mặc định sang chỗ khác rồi Xong (lộ trình; thác dời
được từ Task 5, trước đó xoá thác hoặc dùng đảo lớn); "Về mặc định" rồi Xong lưu đúng `make({ events: [] })` trừ `nextId`;
mặc định (`layout: null`) op-log, golden, `scene-default.json` y hệt; tài liệu GĐ4a tải được; `blank` trần qua luật ở ba cỡ.

---

## Nửa 4b-B — thác, đình, ghế câu, tuỳ chọn, cỡ nhỏ, trần 3 + 2

### Task 5: Thác là món riêng sát mép đảo

**Files:** Create `tests/falls-item.test.mjs`; Modify `web/catalog-scenery.js` (`scenery.falls` `movable: true`, `ground:
'water'`, `rules: []` — luật ở `layout-rules-scenery.js`), `web/item-paint-scene.js` (hàm vẽ thác vẽ tại ô của món, không
`at().falls`), `web/island-life-water.js` (thác chính, sương, cầu vồng mỗi thác trong `ISLAND.falls`, hình học nhớ theo đảo),
`web/island-art-lake.js` (`lakeField`: mỗi thác một lạch ra mép), `web/sky-island.js` (mặt bờ dưới lạch mỗi thác),
`web/edit-inventory.js` (`NOTE['scenery.falls']`), `web/i18n/*.js` (`build.place.falls`: "Đặt trên mép hồ, sát mép đảo"),
`tests/move-kinds.mjs` (`falls`)

**Interfaces:** Q4. Thác đặt bằng một nhấp lên một ô nước hồ sát biển (bóng xanh), nơi khác đỏ với lý do. Dời-thử: thác của
một hồ đặt sát mép tây nam của `l`, dời dọc mép `(+1, +1)`... (ô vẫn sát biển) → lệnh vẽ dịch đúng.

- [ ] **Bước 1:** test hỏng trước: mặc định không đổi (op-log); hồ `lake.l` sát mép tây nam của `l` + hai thác ở hai ô sát biển
  của nó → hai lạch trong ảnh nền, hai cột nước, 600 khung 0 cấp phát; thác sau khi hồ bị dời vào trong → không vẽ, `falls.shore`
  dang dở; mùa đông: cột băng mỗi thác; `lake.spill` hết khi có một thác ở ô sát biển; xoá thác → `lake.spill` trở lại.
- [ ] **Bước 2:** commit `feat: the falls as a piece of its own, on a lake's lip at the island's edge`.

### Task 6: Đình và ghế câu là món riêng; tuỳ chọn hồ; không hồ thì không tắm, không câu

**Files:** Create `tests/lake-pieces.test.mjs`; Modify `web/catalog-outdoor.js` (`pavilion`, `fishing-chair` → group
`scenery`, `movable: true`, `max`/`maxBy` theo Q3), `web/build-furniture.js` (ghế câu không cần câu, Q8), `web/layout-default.js`
(`HIDDEN` giữ, chú thích B9 cập nhật), `web/layout-ops.js` (lần sửa đầu của món `hide` bỏ `hide`; `setItem` nhận `o` cho hồ),
`web/edit-overlay.js` (món `hide` vẽ nét đứt trong chế độ xây, như món sự kiện ẩn), `web/edit-pick.js` (chọn được món `hide`
trong chế độ xây), `web/edit-props.js` (bốn công tắc hồ, `model().lake`), `web/edit-state.js` (hành động `prop` với `o`),
`web/island-lake-life.js` (bỏ vịt/cá/bèo của hồ tắt), `web/island-art-lake.js` (bỏ sen của hồ tắt), `web/build-spots.js` (chỗ
câu chỉ từ ghế có nước, Q8), `web/layout-schema.js` (chú thích `hide`, `o`), `web/i18n/*.js` (`build.place.pavilion`,
`build.place.fishing`, `build.lake.ducks|fish|weed|lotus`), `tests/move-kinds.mjs` (`pavilion`, `fishing-chair`),
`tests/catalog-coverage.test.mjs`

**Interfaces:** Q6, Q7, Q8, Q10. `EditProps.model` khi chọn một hồ thêm `lake: { o }`; công tắc gửi `{ type: 'prop', id,
patch: { o: { ...o, ducks: false } } }` → `setItem` (một lệnh). `landKey` có `o` (sen trong ảnh nền); vịt/cá/bèo đọc `o` của
`Lake` ở lượt sinh hoạt (danh sách dựng sẵn mỗi `Built`, không lọc mỗi khung).

- [ ] **Bước 1:** test hỏng trước: mặc định y hệt (ghế vẫn ẩn, op-log, `scene-default.json`); trong chế độ xây, ghế mặc định
  chọn được (nét đứt), dời một ô → tài liệu không còn `hide`, ghế có lệnh vẽ, **không** lệnh vẽ cần câu của ghế; người câu vẫn vẽ
  cần của mình; đặt đình thứ hai vào cùng hồ → `pavilion.one`; đình dời sang hồ khác → đá bước, sen, làn vịt của **cả hai** hồ
  tính lại, ảnh nền vẽ lại một lần; tắt `ducks` → 0 lệnh vẽ vịt của hồ đó, hồ kia còn; tắt `lotus` → ảnh nền vẽ lại, 0 lá sen;
  xoá mọi hồ → 0 chỗ `bath`, 0 chỗ `fish` (ghế đi theo), không agent nào giữ chỗ tắm/câu sau `adopt` (`office-rebuilt` thả họ),
  không sân trượt băng mùa đông, 600 bước mô phỏng 16 agent không ném; đặt ghế cạnh hồ, quay ra hồ → một chỗ `fish` mới, quay ra
  cỏ → đỏ; dời-thử `pavilion`, `fishing-chair` qua.
- [ ] **Bước 2:** thử tay: tắt/bật bốn công tắc, nhìn hồ; đặt đình, ghế; ảnh chụp. Commit `feat: the pavilion and the fishing
  chair as pieces of their own; a lake's ducks, fish, duckweed and lotus switches; no lake, no bathing or fishing`.

### Task 7: `lake.s` và `mountain.s`

**Files:** Modify `web/catalog-scenery.js` (`scenery.lake.s`, `scenery.mountain.s` theo Q9: `size`, `mask`, `spots` tắm,
`height` 64, `limit` chung nhóm), `web/scenery-stamp.js` (con dấu từ dữ liệu của định nghĩa: `lake.s` bằng `lakeOf` thu nhỏ
— siêu ellip `ru/rv` nhân 0,55 trên một mảnh đất giả rồi đóng băng; `mountain.s` một đỉnh, `shadow` theo `stoneH`),
`web/item-paint-scene.js` (đăng ký hai hàm vẽ), `web/assets-cat-island.js` (hai mục `island.lake-small`, `island.mountain-small`
trỏ `def` hai chiều), `web/catalog-names.js`, `web/i18n/*.js` (`catalog.scenery.lake.s`, `catalog.scenery.mountain.s`,
`assets.item.island.lake-small`, `assets.item.island.mountain-small`), `tests/move-kinds.mjs`, `tests/catalog-coverage.test.mjs`,
`tests/scenery-stamp.test.mjs`

**Interfaces:** Q9. `lake.s` qua cùng luật (`lake.spill` khi chạm biển). `mountain.s`: `gap: null`, `pool: []` — `drawMountain`,
`drawPool`, thác núi ở `island-life-water.js` bỏ qua đúng (Task 1 đã cho `null`).

- [ ] **Bước 1:** test hỏng trước: con dấu hai món mới đóng băng, mặt nạ bằng `def.mask` (vét cạn), chỗ tắm trên nước; `lake.s`
  có ≥ 1 làn vịt, ≥ 3 lá sen; dời-thử hai món; `placed-drawn` ba cỡ có lệnh vẽ trong khung (mùa hè và đông); trang /assets có hai
  mục, `Catalog.problems()` rỗng; thẻ kho có hình; trên `blank('s')` đặt `lake.s` + `mountain.s` + văn phòng 4 bàn → 0 `reject`.
- [ ] **Bước 2:** xem bằng mắt (ngày, đêm, tuyết) cạnh bản lớn; ảnh chụp. Commit `feat: a small lake and a small mountain`.

### Task 8: Trần 3 hồ, 2 núi, 2 thác theo cỡ; fixture `terrain(size)`; đo nhiều hồ

**Files:** Create `tools/fixtures/terrain-layout.js` (`terrain(size)`), `tools/fixtures/terrain-l-eval.js`,
`tools/fixtures/terrain-l-fit-eval.js`, `tools/fixtures/terrain-s-eval.js`, `tests/terrain-layout.test.mjs`; Modify
`web/catalog.js` (`SIZE_LIMITS` theo bảng Q3), `web/catalog-scenery.js`, `web/catalog-outdoor.js` (`max`/`maxBy`),
`tests/limits-size.test.mjs`, `tests/heavy-calls.mjs`, `tests/bfs-time.test.mjs`

**Interfaces:** `terrain(size)` từ `blank(size)`: cảnh lớn **tới trần** của cỡ (`l`: 4 hồ — 2 `lake.l`, 2 `lake.s` —, 2 núi,
2 thác, 4 đình, 4 ghế câu; `s`: 2 hồ, 1 núi, 1 thác, 2 đình, 2 ghế), rồi toà A và D của `town(size)` (dời nếu đất cần, ghi toạ độ
trong header), bàn tới trần của cỡ hay "nhiều nhất vừa" (Q4 GĐ4a: chỗ trống là giới hạn thật), 48 agent (`l`) / 32 (`s`).
`town(size)` **không đổi một byte**. Trần riêng của mỗi định nghĩa cảnh (`lake.l`, `lake.s`, `mountain.l`, `mountain.s`,
`falls`, `pavilion`, `fishing-chair`) = trần nhóm của cỡ (`max` = cỡ vừa, `maxBy { s, l }`), nên `Catalog.problems()` (luật
"`max === LIMITS[limit]` thì phải có `maxBy`") phủ chúng.

- [ ] **Bước 1:** test hỏng trước: `limitsOf` ba cỡ có `lake/mountain/falls` đúng bảng; trên `blank('m')` hồ thứ 4 → `limit.lake`
  (luật, lệnh, thẻ kho xám, bộ đếm `3/3` đỏ), đặt hồ thứ 3 → về Chọn; `s` hồ thứ 3, `l` hồ thứ 5 tương tự; server từ chối hồ thứ 4
  trên `m`; `terrain(size)` `clean` ok, < 40 KB, 0 `reject`/`pending`, mọi chỗ ngồi tới được, đếm cảnh lớn đúng trần; dựng
  `terrain('l')` lạnh ≤ 110 ms, có `prev` ≤ 20 ms; `check` ≤ 2 ms; `bfs` dài nhất ≤ 1,5 ms; 600 khung đời sống của 4 hồ 0 cấp
  phát; `lakeAt` của 4 hồ ≤ 12 ms lạnh, 0 lần tính lại khi chỉ dời một cái bàn (`prev`).
- [ ] **Bước 2:** đo nền node (`heavy-calls.mjs` thêm `terrain('s')`, `terrain('l')`). Commit `feat: up to three lakes, two
  mountains and two falls on the medium island, by size on the others; a terrain fixture at the caps`.

**Điều kiện xong 4b-B:** đảo lớn có 4 hồ, 2 núi, 2 thác, đình, ghế câu, mọi tuỳ chọn; không hồ thì không tắm, không câu; mặc
định y hệt.

---

## Nửa 4b-C — cửa sổ cạnh `w`, nợ nhỏ, đo

### Task 9: Cửa sổ trên cạnh `w` được trang trí Giáng sinh; hình cửa sổ không vẽ lại mỗi khung (M2)

**Files:** Create `tests/window-west.test.mjs`; Modify `web/office-instances.js` (`WINDOWS` có cả cạnh `w`, trường `side`;
thứ tự: các cửa sổ `n` theo thứ tự hôm nay trước, rồi `w`, để mặc định giữ chỉ số), `web/office-draw-festive.js` (`windowPen(X,
Y, side)`, `WIN_AT` theo `side`; `frost`/`star` vẽ gương cho `w`: cột `c` ↦ dốc `−(c >> 1)`), `web/draw-sprite.js` (M2: danh
sách trạng thái của cửa sổ đã sơn đi đường phát lại, hoặc một ảnh mỗi `(chủ, trạng thái)` — chọn cách đo rẻ hơn, ghi lý do)

**Interfaces:** mặc định không có cửa sổ cạnh `w` → `WINDOWS`, `WIN_AT` của mặc định y hệt (op-log mùa Giáng sinh 24/12 21:00
y hệt). Cửa sổ `w` bị hạ tường (cutaway) thì không trang trí, như `n`.

- [ ] **Bước 1:** test hỏng trước: tài liệu có `wall.window` trên một cạnh `w` (và `wall.window-wide`), 24/12 21:00: có lệnh vẽ
  sương và ngôi sao trong khung kính của nó (hộp lệnh nằm trong hộp kính, vét cạn theo điểm ảnh của `windowLeft`); 20/7: không;
  op-log mặc định y hệt; `draw-sprite.test.mjs` (f): thời gian chạy, 0 agent, 120 khung trên `town('l')` → ≤ 12 lần vẽ lại (hôm nay
  144) và 0 `ImageBitmap` mới mỗi khung ở trạng thái đã gặp.
- [ ] **Bước 2:** golden mùa Giáng sinh của mặc định từng bit. Commit `feat: Christmas frost and stars on windows of the left-hand
  walls too; window views are not re-imaged every frame on the large island`.

### Task 10: Nợ nhỏ — đảo đứng yên khi xây, gợi ý nút Xây dựng, sự kiện trên `s`/`l`, `event.fixed`, thẻ Gờ kính

**Files:** Modify `web/office-draw.js` (G6: `top = 0` khi `this.building`), `web/edit-ui.js` (G11: gợi ý một lần, Q15),
`web/layout-build.js` (D9: `eventItems` chỉ thêm cho cỡ `m`), `web/layout-rules.js`, `web/layout-ops.js`,
`web/layout-op-base.js`, `web/edit-inventory.js` (D15: bỏ `event.fixed` và nhánh chết; định nghĩa sự kiện không `movable` thì
`Catalog.problems()` báo, để luật không cần), `web/edit-thumb.js` (D13: Gờ kính đậm hơn trên nền tối), `web/office-touch.js`
hoặc `web/office.js` (D14: một dòng chú thích hợp đồng `setCam`), `web/i18n/*.js` (`build.hint`; bỏ `rules.event.fixed`,
`ops.event.fixed`), `tests/office-build.test.mjs`, `tests/edit-ui.test.mjs`, `tests/layout-sizes.test.mjs`,
`tests/layout-rules.test.mjs`, `tests/edit-inventory.test.mjs`

- [ ] **Bước 1:** test hỏng trước: chế độ xây, 120 khung thời gian chạy → `wrapTop` 0 mọi khung, ra khỏi chế độ xây → nhấp nhô lại;
  lần đầu tải (bộ nhớ trống) → gợi ý có, `?wallpaper=1` → không, vào chế độ xây một lần → không còn (kể cả khi `localStorage` ném);
  `build(blank('l'), { events: ['christmas'], own: false })` → không nhà thờ/cây ở toạ độ `m`; `RULES` không còn `event.fixed`,
  `Catalog.problems()` báo một định nghĩa giả `event` không `movable`; thẻ Gờ kính ≥ 400 điểm ảnh khác nền; mọi test GĐ4a khác
  không đổi.
- [ ] **Bước 2:** commit `fix: the island holds still while building; a one-time hint by the Build button; events stay off small
  and large non-own builds; event.fixed retired`.

### Task 11: Đo, golden, i18n, tài liệu

**Files:** Modify `tests/placed-drawn.test.mjs` (D10: bỏ khẳng định tự đúng, thay bằng: món cao nhất ở ô hợp lệ cao nhất có
lệnh vẽ trong khung; quét thêm mọi định nghĩa cảnh), `tests/draw-cull.test.mjs` (D11: chạy `cullView` khác `null` qua mọi
nhánh vẽ trong bẫy cấp phát; D12: mọi định nghĩa đặt được, hộp lệnh của hàm vẽ ⊂ hộp cắt của nút, cả đình đã dời),
`tools/README.md`, `CHANGELOG.md`, `README.md` (đoạn "Xây dựng": cảnh lớn), `docs/specs/2026-11-20-island-builder-design.md`
(chỉ thêm dòng "đã quyết ở GĐ4b" cho 11 và 12.15 trỏ về Q1–Q11 — không viết lại spec), `web/i18n/*.js`

- [x] **Bước 1 — cổng hiệu năng** (ba lượt xen kẽ `43e22df` / đầu GĐ4b, cách đo của GĐ4a Task 11, Chrome có GPU):
  - Mặc định 3 cảnh (20/12 12:00, 20/12 21:00, 20/7 12:00, 16 agent): p50 ≤ +10%, lệnh canvas **không tăng**.
  - `heavy()`, `town()`, `town('s')`, `town('l')` (zoom nhà và zoom 1): như GĐ4a, không tệ hơn quá 10%.
  - `terrain('l')` (48 agent) ở zoom nhà **và** zoom 1, `terrain('s')`: p50 ≤ 9 ms, p95 ≤ 12 ms, ≤ 45.000 lệnh trang.
  - Node: `landOf('s'|'l')` lạnh ≤ 10/25 ms (hoặc tỉ lệ `l/m` ≤ 1); `build(terrain('l'))` ≤ 110 ms lạnh, ≤ 20 ms có `prev`;
    lệnh dời một hồ trên `terrain('l')` (dựng + `check` + vẽ lại ảnh nền) ≤ 150 ms; `check` ≤ 2 ms; `bfs` ≤ 1,5 ms; ảnh nền
    `terrain('l')` ≤ 1,6 lần ảnh nền `m`; mỗi canvas ≤ 16,45 MP.
  - Chế độ xây: kéo hồ 120 lần chuột nhúc nhích 0 lần dựng, 0 lần vẽ nước; lớp phủ 0 lệnh ngoài chế độ xây.
  - **M5 (D3):** một lần zoom bằng bánh xe rồi dừng trên `town('l')` và `terrain('l')`: thời gian khung dừng (vẽ lại ảnh nền +
    hình đã dán). > 100 ms → rải việc vẽ lại hình qua các khung (giữ ảnh `k` cũ tới khi từng món vẽ xong), commit riêng, đo lại.
- [x] **Bước 2 — hình ảnh:** `node tools/golden.mjs --check <base-gd4a>` 12/12 **bằng từng bit** (không `--tolerance`, không
  `--ruled`); ghi ảnh vàng của `blank('s')`, `blank('l')` (trần), `town('l')`, `terrain('s')`, `terrain('l')` (6 cảnh, `--eval`)
  làm nền cho GĐ5, xem bằng mắt (hồ giữa đảo đọc được ở mọi phía, không gì đứng trong bóng núi, thác chỉ ở mép), ghi đường dẫn vào
  README.
- [ ] **Bước 3:** i18n: mọi khoá dưới đây đủ 7 bảng; tab "Hồ & núi" và công tắc hồ không tràn ở es, ja. `node --test
  tests/*.test.mjs` hai lần; `npx --yes prettier@3.3.3 --check` trên mọi file `web/` đã đổi của nhánh; CHANGELOG, README. Review
  toàn nhánh (superpowers:requesting-code-review) + kiểm US-L1…US-L7 trên trình duyệt (chuột và chạm, `s/m/l`), một vòng sửa.
  Commit `docs: phase 4b's perf gate and golden results, the scenery in the changelog and the readme`.
  *(Đã làm:)* đo hết, đạt hết (bảng ở `tools/README.md`): ảnh nền bốn hồ còn khoảng 1,3 lần `m` sau khi `paintWater` đọc
  điểm ảnh tại chỗ (cùng điểm ảnh từng bit); M5 dưới 100 ms (xấu nhất 93 ms: `town('l')` từ zoom trên cùng về), nên không rải
  việc vẽ lại hình. D11 tìm ra ba closure tạo context mỗi khung (đã sửa). Bước 3: i18n, hai lượt test, prettier,
  CHANGELOG, README xong; còn review toàn nhánh (người điều phối chạy).

**Khoá i18n mới:** `build.group.scenery`, `build.place.lake|mountain|falls|pavilion|fishing`, `build.lake.ducks|fish|weed|lotus`,
`build.hint`, `catalog.scenery.lake.s`, `catalog.scenery.mountain.s`, `assets.item.island.lake-small|mountain-small`,
`rules.scenery.clear`, `rules.fit.shadow`, `rules.lake.spill`, `rules.falls.shore`, `rules.pavilion.stones`,
`rules.pavilion.one`, `rules.chair.water`; đổi chữ (không đổi khoá) `build.clear.confirm`, `build.size.warn`; bỏ
`rules.event.fixed`, `ops.event.fixed`.

---

## Review Focus

1. **Cỡ vừa xê dịch** (một điểm ảnh của mặc định, một lệnh của op-log, một khoá của `ISLAND`, đời sống hồ mặc định tính lại
   khác, bóng núi đổi đường người). Ghim: `scenery-lists`, `scenery-stamp` (`deepEqual` với `landOf('m')`), `scenery-build`
   (`ISLAND` so fixture D0), `scene-default.json`, `scene-oplog`, golden từng bit (Task 1, 3, 9, 11).
2. **Người đọc còn sót trường đơn lẻ** (hồ thứ hai không có vịt, thác thứ hai không lạch, đình thứ hai không đèn, chó uống
   nước giữa cỏ). Ghim: đảo hai hồ của `scenery-lists`, bánh cóc `scene-captures`, `terrain('l')` (Task 1, 8).
3. **Cảnh lớn đặt được mà không thấy hay sai chỗ** (vật nấp sau núi, thác giữa cỏ, đình nổi trên cỏ, lạch ra biển không thác).
   Ghim: `fit.shadow`, `falls.shore`, `lake.spill`, `pavilion.stones`, `placed-drawn` cảnh lớn, ảnh vàng xem bằng mắt (Task 3, 5,
   6, 11).
4. **Tài liệu cũ hỏng hay mất nội dung** (`s`/`l` GĐ4a, `LayoutShrink` mất neo, `LayoutLand.off` theo cỡ). Ghim: fixture tài liệu
   cũ trong `scenery-build`, `layout-shrink.test.mjs` với `AT` đóng băng (Task 3).
5. **Món đi theo sai** (ghế của hồ khác bị kéo theo, undo nửa chừng, xoá hồ để lại đình). Ghim: `scenery-edit`, `lake-pieces`
   (Task 4, 6).
6. **Chỗ hành vi ma** (tắm không hồ, câu không ghế, sân băng không hồ, agent giữ chỗ tắm đã mất). Ghim: `lake-pieces`, `blank`
   có sự kiện (Task 3, 6).
7. **Hiệu năng trôi** (vẽ nước khi kéo, tính đời sống hồ mỗi lần dựng, cấp phát trong đời sống nhiều hồ, ảnh cửa sổ mỗi khung).
   Ghim: bẫy cấp phát (Task 1, 4, 8, 9), nhớ `lakeAt`, cổng `perf-frame` với `terrain-*-eval.js` (Task 11).

## Điều kiện xong GĐ4b (lộ trình) và cổng đo

- Dời hồ và núi mặc định sang chỗ khác rồi Xong; tải lại và hình nền thấy đúng (Task 4).
- Hồ, núi hai cỡ, thác, đình, ghế câu đặt được; đè thì đỏ kèm lý do; tuỳ chọn vịt/cá/bèo/sen; không hồ thì không tắm, không câu
  (Task 3–7).
- Trần theo cỡ (`m` 3 hồ, 2 núi, 2 thác), đặt tới trần về Chọn; đảo lớn ở trần trong ngân sách (Task 8, 11).
- "Xoá trắng" và đổi cỡ xoá cả cảnh lớn; `SHIFT` không còn (Task 3).
- Cửa sổ cạnh `w` có trang trí Giáng sinh (Task 9).
- Mặc định: op-log, golden 12/12 từng bit so `<base-gd4a>`, `scene-default.json` y hệt (Task 1, 3, 11).
- Cổng đo (Task 11): mặc định p50 ≤ +10%, lệnh không tăng; `terrain('l')` zoom nhà và zoom 1, `terrain('s')`: p50 ≤ 9 ms, p95 ≤
  12 ms, ≤ 45.000 lệnh trang; dựng `terrain('l')` ≤ 110 ms lạnh, ≤ 20 ms có `prev`; dời một hồ ≤ 150 ms; `check` ≤ 2 ms; `bfs` ≤
  1,5 ms; ảnh nền ≤ 1,6 lần; kéo cảnh lớn 0 lần dựng, 0 lần vẽ nước; M5 đo và ghi.

## Đẩy sang giai đoạn sau

- **GĐ5:** G5 khôi phục bản trước lần Xong (route đọc `island-layout.prev.json` + nút trong mục Đảo); G7 lều tuyết của mặc định
  (PO quyết vì đổi điểm ảnh); G10 bàn phím đặt/dời; US-20 lật bàn ghế, sofa, pantry (lật gương); thác lật sang mặt `+x`, ghế câu
  lật; `occluded` cho tường (`wallReach`, `backX1`, spec 11, Q18); bến thuyền thay `LANDING` theo cỡ; "cửa gần nhất"; `start`
  loang 3 vòng bỏ qua tường/cao độ (GĐ3 T3); `standGoal` closure mỗi khung; hai bầy chó, gấu nhảy khi dựng lại; iOS
  `gesturestart` (GĐ4a Task 9 M2); `pointer: coarse` vs `any-pointer` (PO, Task 9 M3).
- **Hub:** đảo người khác có nhiều hồ/núi trong toàn cảnh (khung khác nhau, `lodK`); trần danh sách issue của tài liệu khổng lồ
  (final review GĐ4a); bộ nhớ một ô của Task 8 GĐ2.
- **Sau:** hồ/núi xoay, hồ hình tự do (vẽ địa hình bị R§2/R§9 loại), núi có hang/đường đi, nhiều tầng, tường cong, điện thoại.
