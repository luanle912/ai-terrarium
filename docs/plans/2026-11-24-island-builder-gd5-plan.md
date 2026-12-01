# Xây Đảo GĐ5: agent trong đảo mới (xuất hiện, bến thuyền, cửa gần nhất, đứng theo nhóm, con vật) — kế hoạch triển khai

> **Cho agent thực hiện:** BẮT BUỘC dùng superpowers:subagent-driven-development (khuyến nghị) hoặc
> superpowers:executing-plans để làm theo từng task. Các bước dùng checkbox (`- [ ]`).

**Mục tiêu:** agent sống hợp lý trên **mọi** đảo người dùng xây: sáu kiểu xuất hiện chọn trong Settings (có "ngẫu nhiên"),
một **bến thuyền** cố định theo cỡ đảo thay `LANDING`, rời đảo bằng **cửa gần nhất**, hết bàn thì **đứng làm việc theo nhóm 2–4**
cầm laptop mang màu trạng thái, agent con ngồi bàn trống gần cha, mọi chỗ chơi đi theo món; chó một bầy, gấu không nhảy, vịt
cá mỗi hồ một nhịp. Kèm các món bàn giao cho GĐ5: khôi phục bản trước lần Xong (G5), lều tuyết mặc định (G7), đặt bằng bàn phím
(G10), lật gương đồ nội thất (US-20), chạm trên iPad, nợ cấp phát mỗi khung. Mặc định cỡ vừa giữ **từng bit**. GĐ5 là giai
đoạn cuối của đợt này; Hub + MCP (GĐ6) **không** thuộc kế hoạch này.

**Kiến trúc:** **5-A agent:** (1) bến (`BuildLand.LANDING` thành ô bến bên bờ, ô dành riêng, `built.places.arrive`); (2) logic
thuần `ArriveLogic` song song `FateLogic` (chọn kiểu theo cài đặt và thời tiết, chọn chỗ) và khoá `arrive` trong page settings;
(3) cảnh xuất hiện vẽ như cảnh rời đảo nhưng **0 cấp phát mỗi khung**; (4) bảng "cửa gần nhất" `BuildExits` tính một lần mỗi
`Built` (một lượt loang nhiều nguồn); (5) `BuildStand.groups` chia chỗ đứng thành nhóm, `standGoal` không cấp phát; (6) agent con
có bàn riêng, `FREE_SPOTS` thành chỗ của món. **5-B con vật và tường:** một bầy chó (tách `dog-logic.js` trước), gấu không dựng
lại, pha riêng mỗi hồ; vùng che của tường suy từ vỏ nhà (Q18 GĐ4b). **5-C editor:** khôi phục bản trước (một route đọc), bàn
phím, chạm, lật gương, lều tuyết. **5-D:** nợ cấp phát mỗi khung, cổng đo, golden, tài liệu. Cảnh vẫn chỉ đổi qua
`adopt(built)`; chế độ hub (`IslandScene`) giữ hành vi agent hôm nay (Q7).

**Công nghệ:** ES module thuần, Canvas 2D, React UMD sẵn có (`h()`, `tr()`), `node --test`, `tools/golden.mjs`,
`tools/perf-frame.mjs`, Pointer Events; server Node 18 (`server.js`, `lib/`).

**Spec:** `docs/specs/2026-11-20-island-builder-design.md` mục **6** (agent: đứng làm việc, agent con, lúc rảnh, xuất hiện GĐ5,
khi bấm Xong), 5.1 (`build-spots.js`: điểm xuất hiện và rời đảo), 5.2 (`places.arrive`), 7.2 (undo), 7.3 (`fit.overlap` ô dành
riêng: bến thuyền), 7.4 (phím; đặt tới `max`; đặt được thì thấy được), 7.4b, 8 (`island-layout.prev.json`), 9, 11 (con vật;
ghi chú GĐ4b Q18), 12.9, 12.12; `…-requirements.md` R§3 ("agent đi cửa gần nhất"), R§4 (lật gương), **R§6** (đứng làm việc
theo nhóm, agent con, xuất hiện 5–6 kiểu có "ngẫu nhiên"); lộ trình `…-roadmap.md` mục GĐ5; kế hoạch GĐ4b "Đẩy sang giai đoạn
sau" và Q17, Q18; các sổ `.superpowers/sdd/2026-11-24-island-builder-gd4b-plan/` (`final-review.md`, `us-audit.md`,
`progress.md`, `task-11-report.md`, `fix-wave-report.md`), `.superpowers/sdd/2026-11-23-island-builder-gd4a-plan/`
(`final-review.md`, `us-audit.md` G5, G7, G10, US-20, US-L8…US-L12), GĐ3 `final-review.md` (T3 `start`, T10 M4), GĐ2
`task-17-report.md` (hai bầy chó, gấu nhảy).

## Trạng thái (24/11)

Chưa bắt đầu. Nhánh `claude/island-builder-gd5` cắt từ đầu nhánh GĐ4b (`claude/island-builder-gd4b`, sau vòng sửa cuối:
`2b9f6e2`). Nền ảnh vàng đã ghi sẵn trong scratchpad của phiên
(`/private/tmp/claude-501/-Users-kham-Documents-ai-terrarium--claude-worktrees-alo-em-eb25aa/a7f991db-0c41-4b6d-9843-7a618529317b/scratchpad/`):
`golden-base-gd4b` (cỡ vừa, gọi là `<base-m>`), `golden-gd4b-final-bare-s`, `-bare-l`, `-town-l`, `-terrain-s`, `-terrain-l`
(gọi chung `<base-sl>`). Mất thì ghi lại trên đầu nhánh GĐ4b theo `tools/README.md` ("pictures GĐ5 starts from").

## Quyết định (đề xuất) — PO xem và gạt

Spec, yêu cầu và sổ để ngỏ các điểm dưới đây. Mỗi dòng là một đề xuất kèm lý do; PO gạt dòng nào thì sửa task ghi bên cạnh.

| # | Quyết định (đề xuất) | Lý do | Task |
|---|---|---|---|
| Q1 | **Sáu kiểu xuất hiện:** `walk` (bậc thang mây hiện ra dưới mép bến, người leo lên rồi đi bộ vào cửa), `boat` (thuyền mây cập bến, người bước lên), `parachute`, `balloon`, `beam` (tia dịch chuyển), `bird` (chim lớn thả). `walk`, `boat` ở **bến**; bốn kiểu kia ở một ô cỏ trống của `FATE_PLACES.lawn` (cùng bãi cỏ của cảnh rời đảo). Settings: `random` (mặc định) hoặc một kiểu cố định. `random` theo trọng số và điều kiện của `FateLogic.conditions`: `walk` 3; `boat` 2 (bão 0); `parachute` 1,5 (mưa, gió, đêm 0); `balloon` 1,5 (mưa, gió, đêm 0); `beam` 1,5 (đêm 3); `bird` 1,5 (mưa, đêm 0); không lặp kiểu của người tới trước nếu còn kiểu khác. Kiểu cố định luôn được dùng; giảm chuyển động (`calm`) thì không cảnh nào: người hiện ngay ở bến. Thời lượng: walk 2,4 s, boat 4 s, parachute 3,6 s, balloon 4,4 s, beam 2 s, bird 3,4 s. | R§6: 1–2 kiểu nghiêm túc (đi bộ lên bậc thang vào cửa; thuyền mây đậu mép đảo), còn lại sáng tạo, có "ngẫu nhiên". Cùng tinh thần `FateLogic` (thời tiết, không lặp). | 2, 3 |
| Q2 | **Bến thuyền** = một ô bờ cố định theo cỡ, mặt `−x` là biển: `s [3, 7]`, `m [−4, 7]`, `l [−7, 7]` (ô bờ đi được gần `LANDING` cũ nhất, dò ở lúc viết kế hoạch). Nó **thay giá trị** của `BuildLand.LANDING` (giữ tên: mọi người đọc `built.landing` — loang `reach`, `fit.shadow` `args.landing`, `doorOf` khi không cửa, `entryFor` khi bàn không cửa — tự theo). Ô dành riêng: luật mới **`fit.dock`** (từ chối) cho mọi món, sàn, ô lối, tường trên ô bến; hoa, lối vườn `trail` được. **Không vẽ cầu tàu cố định:** bến chỉ hiện khi có cảnh `walk`/`boat` đang chạy (vẽ trong lượt sprite), trong chế độ xây là một ô nét đứt có nhãn "Bến". Tài liệu đã lưu có món trên ô bến: tải được, `fit.dock` nêu tên món (`args.with`), bảng trạng thái chọn nó (như `fit.shadow` Q12 GĐ4b). | Spec 6, 7.3: bến là ô bờ cố định, ô dành riêng. Không cầu tàu tĩnh thì ảnh nền mặc định không đổi một bit (PO). Phương án khác cho PO: cầu tàu gỗ cố định (đẹp hơn, đổi điểm ảnh 12 cảnh, ghi lại `<base-m>`). | 1 |
| Q3 | Người của **snapshot đầu** (ngồi sẵn) không có cảnh: có bàn thì ngồi như hôm nay; không bàn thì đứng ngay ở chỗ của nhóm mình. Quá 12 cảnh xuất hiện cùng lúc: người mới hiện ngay ở chỗ của kiểu đó, không cảnh. Chỗ của kiểu không có (không bãi cỏ, bến bị chắn, không tới được bàn/chỗ đứng): lùi về `walk`; bến cũng không tới được: hiện ở cửa như hôm nay (`entryFor`). | Golden 16 agent của mặc định không đổi; trần cảnh như cảnh rời đảo (12). Không có đảo nào làm người mắc kẹt. | 3 |
| Q4 | **Rời đảo bằng cửa gần nhất:** `BuildExits` loang một lần mỗi `Built` từ ô trong và ô ngoài của mọi cửa (trừ cửa giữa hai phòng một toà) trên lưới đi (`grid.canStep`), mỗi ô nhớ cửa gần nhất **theo số bước** (hoà: cửa đứng trước trong `shell.doors`). Người rời đảo đi tới cửa gần nhất **từ chỗ đang đứng**: trong toà thì đích là ô trong của cửa, ngoài toà là ô ngoài, điểm cuối luôn `door.pt`; rồi rơi xuống **từ chính cửa đó** (không còn từ `DOOR` của văn phòng). Không cửa nào tới được: đi ra bến và rơi xuống từ mép bến. Các kiểu rời đảo khác (`FateLogic`) không đổi; `way` của chúng tính tới cửa mới này. | R§3 "agent đi cửa gần nhất"; US-L8. Hôm nay rời bằng cửa đã vào (`entryFor`), rơi từ cửa EXIT dù đi cửa khác. | 4 |
| Q5 | **Đứng làm việc theo nhóm:** `BuildStand.groups` chia `places.stand` (giữ nguyên thứ tự) thành nhóm: khối 2 × 2 ô đứng trống → nhóm 4; không có thì cặp ô kề (ngang trước, dọc sau) → nhóm 2; còn lại → nhóm 1. Người đứng nhận chỗ theo thứ tự: (a) agent con của người đứng: nhóm của cha; (b) nhóm có người cùng project còn chỗ; (c) nhóm đang có 1–3 người; (d) nhóm trống đầu tiên. Điểm đứng lệch 0,2 ô về giữa nhóm; người ở nửa sau nhóm quay mặt ra trước (`dirFront` true), nửa trước quay vào. Dáng: hai tay cầm laptop mở, màn hình mang màu trạng thái (`ST[status][1]`), nhấp nháy khi `error`, như màn hình bàn. Đảo `s`/`l` trần có người đứng ở golden 16 agent: ảnh **đổi** (chỉ người đứng) → xem bằng mắt, ghi `golden-gd5-bare-s|l`. | R§6 "đứng làm việc thành nhóm, như đang đứng nói chuyện"; lộ trình "nhóm 2–4 có dáng cầm laptop và màu trạng thái". Mặc định cỡ vừa có 16 bàn cho 16 người: không ai đứng, không đổi. | 5 |
| Q6 | **Agent con** (live và mô phỏng) ngồi **bàn trống gần bàn cha nhất trong cùng khu** (Manhattan giữa ô ghế, hoà: thứ tự `DESKS`), có `deskId` riêng, giữ qua `layoutAdopted` như người thường; không có bàn như thế thì đứng cạnh cha như hôm nay (chỗ cạnh bàn cha, hay nhóm của cha khi cha đứng). Rời thì trả bàn. | Spec 6: "từ GĐ5 ngồi bàn trống gần cha nhất trong cùng khu, không có thì đứng cạnh cha". | 6 |
| Q7 | **Chế độ hub không đổi:** `IslandScene` đặt `this.hubIsland = true`; với cờ đó `arriveStyle()` trả `'door'` (hiện ở cửa như hôm nay), `exitFor` trả `entryFor`, agent con không lấy bàn, người đứng không xếp nhóm. Không đụng `hub/`, `lib/public-view.js`, `web/world-*.js`, giao thức. | PO: hub là một server, giao diện hub không đổi ở GĐ5. | 3, 4, 5, 6 |
| Q8 | **Chó một bầy:** chó có chuồng và không chuồng bước trong **một** `DogLogic.step`: mỗi con tự xét `w.houses[d.id]` (có: vào chuồng ban đêm và khi mưa; không: về ổ `den`), chơi, chào, ngồi cạnh ghế băng (`rest`) chung. Bỏ `dogWorldOut`, `dogPackIn/Out`, `dogMixed`. Tách `dog-logic.js` (699 dòng) trước: phần dựng chỗ (`hidden`, `roamCells`, `path`, `drinkSpots`, `denCells`, `besideCell`) dời nguyên văn sang `web/dog-places.js`. | Bàn giao GĐ2 Task 17 ("hai bầy không chơi với nhau"), GĐ3. Mặc định (cả ba có chuồng) gọi y hệt: op-log không đổi. | 7 |
| Q9 | **Gấu không nhảy:** đổi số gấu giữ đối tượng gấu đang có (mẹ ở yên; con thêm vào cạnh mẹ hiện dần, bớt thì mờ dần 1,2 s); lều dời hay xoá: gấu mờ đi tại chỗ và hiện dần ở cửa lều mới (như chó, `CritterSync.FADE`). `syncCritters`/`seePlaces` một lối vào: `seePlaces` không gọi lại `syncCritters`; cả hai qua `critterScene()`. | Bàn giao GĐ2 Task 17 ("bear count/igloo move recreates bears from seed (jump)", đệ quy rối). | 7 |
| Q10 | **Pha riêng mỗi hồ (M8):** hash của vịt, cá, bèo thêm muối theo chỉ số hồ trong `ISLAND.lakes`: hồ 0 giữ đúng hash hôm nay (`71…74`), hồ `k > 0` dùng `71 + 97k` … Ảnh `terrain-s|l` **đổi** (chỉ vịt, cá, bèo của hồ thứ hai trở đi): xem bằng mắt, ghi `golden-gd5-terrain-s|l`. | Final review GĐ4b M8; mặc định một hồ: y hệt. | 7 |
| Q11 | **Vùng che của tường từ vỏ nhà (Q18 GĐ4b):** `BuildWallShade.of(shell, blocks, reach)` = mọi ô trong `reach` hàng sau một dải tường cao cạnh `n` hoặc `w` (và tường sau của khối toilet), trong cột màn hình của dải ±1 — đúng công thức `hidden()` hôm nay áp cho **từng dải**; nó thay `wallReach`/`backX1` của `DogLogic.roamCells`. Cổng: `DOG_ROAM` của mặc định bằng `scene-default.json` từng phần tử. Đảo `town('l')` (toà ở chỗ khác) đổi bãi chó → ảnh đổi (chỉ chó): xem bằng mắt, ghi nền mới. | Spec 11; hôm nay chỉ tường của văn phòng mặc định (hộp `W × H`) che chó, toà người dùng xây thì chó đứng sau tường và lộ ra. | 8 |
| Q12 | **Khôi phục bản trước (G5):** một route **đọc** `GET /api/layout/prev` → `{ layout, savedAt } \| null` (đọc `island-layout.prev.json`, qua `LayoutMigrate.up` + `LayoutSchema.clean`; hỏng → `null`). Nút "Khôi phục bản trước" trong mục Đảo (cạnh "Về mặc định", hỏi trước), là **một lệnh undo được** đưa bản trước vào nháp; chỉ thành thật khi bấm Xong (Xong giữ bản hiện tại làm `prev` mới). `layout: null` của bản trước = mặc định. Không có bản trước: nút tắt, chú thích "Chưa có bản trước". | US audit GĐ4a G5; spec 7.5 (mọi việc lớn qua hộp xác nhận, là một lệnh, chỉ thật khi Xong). Không route ghi mới. | 9 |
| Q13 | **Bàn phím (G10):** khi đang đặt hay có món đang chọn, **mũi tên** dời bóng (hay lựa chọn) một ô theo trục lưới: ↑ `(0, −1)`, → `(+1, 0)`, ↓ `(0, +1)`, ← `(−1, 0)` (đúng hướng chéo trên màn hình); **Enter** đặt (hay chốt lệnh dời: một lệnh); **Esc** bỏ. Không đặt, không chọn: mũi tên kéo camera như hôm nay; **WASD luôn kéo camera**. Camera tự theo ô con trỏ khi nó ra khỏi khung. Đặt tới `max` bằng Enter cũng về Chọn. Hộp "?" liệt kê. | US audit GĐ4a G10. Dùng lại hành động `move`/`down`/`up` của `EditState`: không logic đặt thứ hai. | 10 |
| Q14 | **Chạm:** cỡ đích ≥ 36 px theo `(any-pointer: coarse)` (máy tính có màn chạm cũng to nút); nút "Chọn nhiều" và cử chỉ vẫn theo `(pointer: coarse)` như Q10 GĐ4a. iPad Safari: `gesturestart`/`gesturechange` trên khung đảo `preventDefault` (không phóng cả trang). Nhãn công cụ quá hẹp (vi "Di chuyển" ở 1180 px): ẩn chữ, giữ biểu tượng, `title` và `aria-label`. | GĐ4a Task 9 M2, M3 (PO); Task 11 GĐ4b. | 11 |
| Q15 | **Lật gương (US-20):** `flip: 'mirror'` cho bàn, giá sách, thảm, đèn bàn, món pantry, ghế băng, ghế câu — món nào hàm vẽ **không** có chữ hay số (`fillText`, chữ số vẽ tay); cây, bụi, đá, nấm, đèn vườn (R§4), khối, cảnh lớn, đồ treo (`kit`) giữ nguyên. Vẽ = cùng hàm vẽ trong `ctx.scale(−1, 1)` quanh cột màn hình của ô neo (đổi `x ↔ y` quanh ô neo đúng là gương màn hình); vùng chiếm, chỗ ngồi, chỗ chơi, đèn thiết bị đổi trục như `kit`. Người ngồi/đứng ở chỗ của món lật được vẽ gương. Bóng sáng trái/phải đổi theo gương: chấp nhận. Lần lật đầu bỏ `nudge` (bám ô) như lần dời đầu. | R§4 "lật 2 hướng bằng lật gương"; GĐ4a US-20. Không hình mới, ảnh đã dán dùng lại (drawImage gương). | 12 |
| Q16 | **Thác lật (mặt `+x`) và ghế câu lật:** thác `f: 1` đổ qua mặt `+x` của ô môi hồ (gương màn hình của thác hôm nay); `lake.spill` hồ chỉ giáp biển ở `+x` thành **dang dở** có cách sửa: "đặt thác, bấm R để đổ sang phải" (thay chữ "dời hồ" của vòng sửa GĐ4b). Ghế câu `f: 1` quay ra ô `+y`. | Bàn giao GĐ4b ("thác lật sang mặt +x, ghế câu lật"); fix-wave GĐ4b B-14. | 12 |
| Q17 | **Lều tuyết của mặc định (G7), phương án B (giữ từng bit):** `make()` ghi lên lều tuyết cờ `wn: 1` ("chỉ mùa đông", như `hide` của ghế câu Q8 GĐ4b): ngoài mùa đông lều không vẽ (y hệt hôm nay), trong chế độ xây vẽ nét đứt kèm chú thích; lần sửa đầu (dời, đổi màu) bỏ cờ, lều đứng quanh năm. Xong mà chưa sửa: đảo sống vẫn như trong chế độ xây. Phương án A cho PO: lều mặc định vẽ quanh năm ở cả `layout: null` → đổi 6 cảnh tháng 7 và 10, ghi lại `<base-m>`. | US audit GĐ4a G7; Q17 GĐ4b: PO quyết vì A đổi điểm ảnh. | 13 |
| Q18 | **Nợ cấp phát mỗi khung**, sửa mà **không đổi một lệnh vẽ**: `walkBegin` (mảng danh sách mỗi khung), `decor-kit` `kit()` (closure và mảng `P`/`box` mỗi lần gọi trên đường vẽ vector của `s`/`m`), `goalFor`/`updateAgent` (`taken` Set, mảng chỗ đứng cạnh bàn, `filter` mỗi người mỗi khung), `stepDogs` (`filter`/`map` dựng `w.agents` mỗi khung), `standGoal` (closure `held`, GĐ3 T10 M4). Thứ tự gọi `Math.random` giữ nguyên (mô phỏng có hạt giống y hệt). | PO: hiệu năng trước, không cấp phát mỗi khung; Task 11 GĐ4b ("decor-kit… không nên ở lâu"). | 5, 14 |
| Q19 | `start` (ô bắt đầu đi của người đứng trên ô không đứng được) loang **theo bước đi được** (không qua tường, không đổi cao độ trừ bậc thang) thay cho 3 vòng Manhattan; ngoài lưới: ô bến thay cho hộp văn phòng. | GĐ3 final review T3 ("GĐ5 arrivals rework"). | 3 |
| Q20 | Giữ như GĐ4b, chờ PO: độ mờ bóng cảnh lớn 60%; tên `mountain.s` ("Small peak", es "Montañita"); mây trong ô cửa sổ tràn khỏi khung kính (sửa thì đổi điểm ảnh mặc định). | Final review GĐ4b (later, PO). | — |

**Kiểu xuất hiện và chỗ (Q1):**

| kiểu | chỗ | thời lượng | trọng số `random` |
|---|---|---|---|
| `walk` | bến | 2,4 s | 3 |
| `boat` | bến | 4 s | 2 (bão 0) |
| `parachute` | bãi cỏ | 3,6 s | 1,5 (mưa, gió, đêm 0) |
| `balloon` | bãi cỏ | 4,4 s | 1,5 (mưa, gió, đêm 0) |
| `beam` | bãi cỏ | 2 s | 1,5 (đêm 3) |
| `bird` | bãi cỏ | 3,4 s | 1,5 (mưa, đêm 0) |

## Ràng buộc chung

- Mọi ràng buộc của lộ trình và GĐ2–GĐ4b: module `web/` ≤ 700 dòng, dòng ≤ 120 ký tự, `npx --yes prettier@3.3.3 --write` trên
  file `web/` đã sửa và `--check` trước mỗi commit; module mới vào đồ thị import của `web/main.js` và/hoặc `web/assets-main.js`;
  chữ qua `tr()` đủ **7 bảng** (vi en ja ko zh es th, `tests/i18n.test.mjs`); module thuần (`layout-*`, `build-*`, `catalog-*`,
  `arrive-logic.js`, `fate-logic.js`, `dog-places.js`) không import `office-scene.js`/React/DOM, chạy được trên Node 18; không
  push; không đụng cổng 4317, `~/.claude-terrarium`, `~/.claude/sessions`; server thử chạy cổng riêng với `HOME` tạm, dừng theo
  PID; công cụ dùng `__office.useLayout(doc)`.
- **Hiệu năng là ưu tiên số một (PO): logic, vòng lặp, vẽ.** Mỗi khung (bước agent, chó, gấu, cảnh xuất hiện, dáng đứng, lớp
  phủ): không cấp phát theo người/món/ô (không mảng, đối tượng, closure, chuỗi mới; không template string `rgba(${…})`; dùng lại
  bộ đệm, bảng màu dựng sẵn), không Map/Set mới, không `getImageData`/`shadowBlur`/filter/gradient/canvas mới. Thứ suy từ layout
  (bến, bảng cửa gần nhất, nhóm đứng, vùng che tường) tính **một lần mỗi `Built`**. **Mỗi thứ chuyển động mới có cổng đo riêng**:
  bẫy cấp phát node (`tests/draw-cull.mjs` `allocFrames`/`drawAlloc`, 600 khung) và dòng trong cổng `perf-frame` của Task 15.
- **Mỗi món có trần riêng; trần theo cỡ đảo (s/m/l)** (`Catalog.maxOf(def, size)`, `limitsOf(size)`) — GĐ5 không thêm món;
  món đổi `flip` giữ trần cũ.
- **Chỗ có hành vi chỉ chạy khi được đặt (PO):** chỗ chơi của máy game, sofa (Task 6) chỉ có khi món đứng đó; không bàn thì đứng,
  không hồ thì không tắm/câu/xuống hồ; bến là chỗ cố định của đảo (không phải món) nhưng chỉ hiện khi có cảnh.
- **Đặt tới `max` thì về công cụ Chọn (PO)**, cả khi đặt bằng Enter (Task 10).
- **Mọi món đặt được thì thấy được; mọi thẻ kho có hình (PO).** Món lật gương vẽ được ở mọi mùa (`tests/placed-drawn.test.mjs`
  quét thêm `f: 1`); lều mặc định ngoài mùa đông: nét đứt trong chế độ xây (Q17).
- **Bảng Xây là một bảng gọn bên phải, có công cụ Di chuyển (H) (PO)**; nút mới (Khôi phục bản trước) ở mục Đảo; phím mới trong
  hộp "?".
- **Chạm trên máy tính bảng (PO):** mọi nút mới ≥ 36 px khi chạm; không cử chỉ mới bắt buộc chuột.
- **Cỡ vừa không đổi một bit.** Mặc định (`layout: null` và `make()`), mọi cảnh của ma trận: op-log `scene-oplog`, golden 12/12
  so `<base-m>` **không** `--tolerance`, `tests/fixtures/scene-default.json` (lớp dữ liệu), `adopt-diff` — bằng nhau từng bit.
  Chỉ Q17-A (nếu PO chọn) mới ghi lại `<base-m>`, cố ý, một commit nêu lý do. Nền `s`/`l` chỉ đổi ở chỗ Q5, Q10, Q11 nêu, xem
  bằng mắt, ghi nền mới tên `golden-gd5-*`.
- **Hub là MỘT server; giao diện hub không đổi ở GĐ5** (Q7): không đổi `hub/`, `lib/public-view.js`, `web/world-*.js`, giao thức
  thế giới; `server.js` chỉ thêm route `GET /api/layout/prev` của server local.
- **Nâng cấp tài liệu không bao giờ bỏ nội dung âm thầm:** món cũ trên ô bến được nêu tên (Q2); `wn`, `f` mới đều là trường tuỳ
  chọn, `LayoutSchema.clean` kiểm (chỉ `igloo` nhận `wn`; `f` chỉ khi `flip !== 'none'`); không bước nâng cấp mới.
- **Sau mỗi task:** `node --test tests/*.test.mjs` PASS (test thời gian và bẫy cấp phát chập chờn khi máy tải: chạy lại riêng file
  đó); không làm yếu khẳng định nào của test cũ — các test cố ý đổi được nêu trong task, mỗi cái thay bằng test của hành vi mới.
- File sát trần: `dog-logic.js` 699, `office-draw-people.js` 688, `office.js` 679, `layout-rules.js` 667, `shell-paint.js` 608
  → code mới vào file mới; tại chỗ chỉ sửa dòng gọi. `dog-logic.js` **tách trước** (Task 7 bước 1). `office-draw-people.js`
  thêm tối đa 3 dòng (Task 5).
- Commit kết thúc bằng `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Không email, tên công ty hay tên miền công ty
  trong code, tài liệu, commit.

## Tên thật sau GĐ4b (dùng đúng các tên này)

`ClaudeOffice` (mixin, `web/office.js`): `addAgent({ seated, parent, live, deptKey })`, `leave(a, why)`, `pickFate(a)`,
`fateCtx()`, `startFate(a)`, `fateItems(G, items)`, `startFall(a, t)`, `drawFallers(ctx, t, stageH)` (`office-draw-fall.js`,
`place()` từ `DOOR`), `goalFor(a)` (`office-goals.js`), `updateAgent(a, dt)`, `simTick()`, `spawnSub(a)`, `stepDogs(dt)`,
`entryFor(a)`, `freeDeskFor(dk)`, `freeDesk()`, `deskIx(a)`, `deskOf(a)`, `colOwners()`, `zoneProject(z)` (`office-zones.js`,
`view()` theo `memoScene`), `standGoal(a, near)`, `layoutAdopted()`, `SceneKeys` (`office-rebuilt.js`), `syncCritters()`,
`syncDogs`, `syncHomes`, `syncGround`, `dogsStep(w, dt)`, `stepFades`, `CritterSync.{ of, FADE, TODAY }`
(`office-critters-sync.js`), `seePlaces`, `stepBears` (`office-draw-bears.js`); `IslandScene` + `SCENE_METHODS`
(`web/island-scene.js`). Thuần: `FateLogic.{ FATES, KINDS, weights, pick, goal, conditions }`; `BuildLand.{ LAND, DEN, LANDING,
LAND_DEFS }`; `BuildStand.make(grid, { seats, spots, door, stairs, off })`; `BuildEntries.{ make, foot }`; `BuildGrid.nav` →
`grid.{ canStep(a, b, to), cost(b), start(x, y), idx, flags }` (`PERSON`, `FLOOR`); `BuildPlaces.make` → `FATE_PLACES.{ lawn,
lake }`, `DOG_PLACES`, `BEARS`; `BuildSpots.spots` (`FREE_OWNER`), `LayoutDefault.{ make, blank, FREE_SPOTS, HIDDEN }`;
`DogLogic.{ BREEDS, step, create, roamCells, … }`; `PolarBears.{ layout, create, step }`; `Built = { rev, frame, island, shell
{ doors: [{ inner, outer, pt, bld }], bld, level }, landing, entries, deskIndex, desks, grid, items, byId, seats, spots,
places: { stand }, critters, props, draw, issues, hidden, legacy, size, limits }`; `LayoutOps.{ addItem, moveItems, flipItems,
removeItems, duplicate, setItem, setCritters, reset, resize, riders }`; `LayoutRules.{ check, fits, RULES }`,
`LayoutRulesScenery`; `LayoutReach.{ seeds, … }`; `Catalog.{ footprint(def, flip), maxOf, limitsOf, problems }`;
`ItemPaint.register`; `DrawSprite`; `decor-kit.js` `kit(ctx, ox, oy)`; `office-draw-walk.js` `walkBegin`/`walkMake`/`walkActor`;
`island-lake-life.js` `setup`/`layLake` (muối hash 71–74); `EditState.{ init, reduce }` (hành động `move`, `down`, `up`, `flip`,
`reset`, `confirmYes`, `esc`), `EditPanel` (`island(host, s, busy)`), `office-build-input.js` `buildKey(e, down)`
(`TOOL_KEYS`, `PAN_PX`), `lib/page-settings.js` `clean`, `web/settings-sync.js`, `web/office-render-settings.js`,
`lib/layout-store.js` (`PREV = 'island-layout.prev.json'`), `web/layout-sync.js` (`pull`, `send`).

## Tên mới chốt ở GĐ5 (mọi task dùng đúng các hình dạng này)

```js
// web/build-land.js — LANDING giữ tên, giá trị là bến (Q2)
BuildLand.LANDING = { s: [3, 7], m: [-4, 7], l: [-7, 7] }   // ô bến; biển ở mặt -x
BuildLand.DOCK_SEA = [-1, 0]                                 // hướng ra biển từ bến (ô thuyền/bậc mây = bến + DOCK_SEA)
// web/layout-build.js
built.places.arrive = { dock: [x, y], lawn: [[x, y]] }       // đóng băng; lawn = FATE_PLACES.lawn
built.exits: Int16Array(grid.w * grid.h)                     // chỉ số trong shell.doors của cửa gần nhất theo bước, -1 không
// web/build-exits.js — thuần (mới, Task 4)
BuildExits.make(shell, grid) → Int16Array
// web/arrive-logic.js — thuần (mới, Task 2)
ArriveLogic.KINDS = ['walk', 'boat', 'parachute', 'balloon', 'beam', 'bird']; ArriveLogic.CHOICES = ['random', ...KINDS]
ArriveLogic.STYLES[kind] = { at: 'dock' | 'lawn', dur, w: c => number }
ArriveLogic.pick(choice, c, rand, last) → kind               // c = FateLogic.conditions(…); calm → 'walk'
ArriveLogic.place(kind, arrive, rand, ok) → { kind, tile: [x, y], pt: [x, y] } | null   // ok(tile): tới được; lùi về walk
// lib/page-settings.js — khoá mới
pageSettings.arrive?: 'random' | 'walk' | 'boat' | 'parachute' | 'balloon' | 'beam' | 'bird'   // vắng = random
// web/office-arrive.js (mixin, mới, Task 3)
arriveStyle() → choice | 'door'                              // 'door' khi this.hubIsland (Q7)
arriveStart(a)                                               // a.arrive = { kind, tile, pt, t0, e } | null; e: entry dựng một lần
// web/office-draw-arrive.js (mixin, mới, Task 3)
arriveItems(G, items)                                        // cạnh fateItems; ≤ 12 cảnh; 0 cấp phát mỗi khung
// web/office-zones.js
exitFor(a) → { tile, pt, door }                              // door: chỉ số trong shell.doors, -1 = bến (Q4)
// web/build-stand.js
BuildStand.groups(stand) → [{ at: Int16Array(4), mid: [x, y] }]  // at: chỉ số trong stand, -1 trống; built.places.groups
// web/office-rebuilt.js
standGoal(a, near) — không cấp phát khi chỗ không đổi; this.standHeld: Int32Array (id người giữ mỗi chỗ đứng)
// web/office-draw-stand.js (mixin, mới, Task 5)
drawStander(G, a, sx, sy)                                    // dáng cầm laptop; màn hình ST[a.status][1]
// web/dog-places.js — thuần (mới, Task 7): hidden, roamCells, path, drinkSpots, denCells, besideCell (dời nguyên văn)
// web/build-wall-shade.js — thuần (mới, Task 8)
BuildWallShade.of(shell, blocks, reach) → Set<'x,y'>         // thay wallReach/backX1 của DogLogic.roamCells
// lib/layout-store.js, server.js
store.prev() → { layout: object | null, savedAt } | null; GET /api/layout/prev (cùng cổng gác GET /api/layout)
// web/layout-ops.js
LayoutOps.restore(doc, prev) → doc                           // prev = { layout, savedAt }; layout null: make({ events: [] })
// web/edit-state.js
State.prev: { layout, savedAt } | null | undefined           // undefined: chưa tải
actions: prevLoaded { prev } · reset { how: 'prev' } → confirm 'prev' → confirmYes: LayoutOps.restore (một lệnh)
// web/edit-keys.js — thuần (mới, Task 10)
EditKeys.step(key) → [dx, dy] | null; EditKeys.actions(state, key, cursor) → { actions: Action[], cursor }
// web/catalog-item.js: flip 'mirror' (Q15); web/item-paint.js
ItemPaint.mirror(ctx, inst, paint)                           // save/translate/scale(-1,1)/translate/paint/restore
// web/layout-schema.js: igloo { wn: 1 } (Q17); falls, fishing-chair nhận f (Q16)
```

## Bàn giao cho GĐ5 — phân loại

| # | Việc | Nguồn | Xử lý |
|---|---|---|---|
| D0 | Ghi nền hiệu năng ở đầu GĐ4b (mặc định 3 cảnh, `heavy()`, `town('l')`, `terrain('l')`); commit `tools/fixtures/bare-s-eval.js`, `bare-l-eval.js` (hôm nay chỉ nằm trong scratchpad) | tools/README | Task 1 |
| D1 | US-L10, US-L11: kiểu xuất hiện, bến thuyền thay `LANDING`, đi bộ lên bậc thang vào cửa; "chỗ vắng tác động khi tới" (GĐ3: tới khi bến, bãi cỏ hay cửa không có) | US GĐ4a, lộ trình, GĐ3 | 1–3 (Q3) |
| D2 | US-L8: cửa gần nhất | R§3 | 4 |
| D3 | US-L9: đứng làm việc theo nhóm; GĐ3 T10 M4 `standGoal` closure mỗi khung | R§6, GĐ3 | 5 |
| D4 | Agent con ngồi bàn gần cha; `FREE_SPOTS` (chỗ chơi gắn vị trí cứng) | spec 6, GĐ0/GĐ1 | 6 |
| D5 | US-L12: hai bầy chó, gấu nhảy khi dựng lại, đệ quy `syncCritters`/`seePlaces`, chó với `rest = null` | GĐ2 T17, GĐ3 | 7 |
| D6 | M8 vịt cá cùng nhịp mọi hồ | final review GĐ4b | 7 |
| D7 | Q18 GĐ4b: `wallReach`, `backX1` của chó từ vỏ nhà | spec 11 | 8 |
| D8 | G5 khôi phục bản trước | US GĐ4a | 9 |
| D9 | G10 bàn phím | US GĐ4a | 10 |
| D10 | GĐ4a Task 9 M2 iOS `gesturestart`, M3 `any-pointer`; vi "Di chuyển" bị cắt khi chạm ở 1180 px | final review GĐ4a, Task 11 GĐ4b | 11 |
| D11 | US audit GĐ4b g1 (một tên mỗi món: "ghế câu", "đình" ở 7 bảng), g2 (`scenery.clear` khi chỉ vì ra ngoài đảo), g3 (xoá hồ nói món đi cùng) | us-audit GĐ4b | 11 |
| D12 | Task 5 GĐ4b M2: dải thác trên thẻ kho dài theo môi thật | final review GĐ4b | 11 |
| D13 | US-20 lật gương; thác lật `+x`, ghế câu lật | US GĐ4a, GĐ4b | 12 |
| D14 | G7 lều tuyết mặc định | US GĐ4a | 13 |
| D15 | `walkBegin` 1 mảng/khung; `decor-kit` mảng mỗi khung; ảnh cửa sổ khoá `EPOCH` lúc chạng vạng (thêm phép đo chạng vạng) | Task 11 GĐ4b | 14 |
| D16 | GĐ3 T3 `start` 3 vòng bỏ qua tường | GĐ3 final review | 3 (Q19) |
| D17 | M5 xấu nhất 93 ms; ánh nhà thờ 30/32 px `PAD` | Task 11 GĐ4b (theo dõi) | 15 (đo lại; > 100 ms thì rải qua khung; ánh vượt `PAD − 2` thì nới hộp) |
| D18 | `placed-drawn` `ok.inside` theo vị trí; test gợi ý chỉ props | review Task 11 GĐ4b | 15 |
| D19 | Dòng `pairOk` trong danh sách test nhạy tải của `common.md` | final review GĐ4b M9 | người điều phối, trước Task 1 |
| D20 | Độ mờ bóng cảnh lớn; tên `mountain.s`; mây tràn khung kính | final review GĐ4b | Q20 (PO) |
| D21 | Trần danh sách issue của tài liệu khổng lồ; bộ nhớ một ô của GĐ2 Task 8; đảo người khác trong toàn cảnh | GĐ4a/GĐ2 | GĐ6 Hub (không thuộc kế hoạch này) |

---

## Nửa 5-A — agent: xuất hiện, bến, rời đảo, đứng, agent con

### Task 1: Bến thuyền thay `LANDING`; `places.arrive`; luật `fit.dock`; nền đo

**Files:** Create `tests/dock.test.mjs`, `tools/fixtures/bare-s-eval.js`, `tools/fixtures/bare-l-eval.js`,
`web/layout-rules-dock.js` (thuần: `LayoutRulesDock.check(built, it, def, out)`; `fit.dock` cho món, sàn, ô lối, tường trên ô
bến; `check()` nêu `args.with`); Modify `web/build-land.js` (`LANDING` theo Q2, `DOCK_SEA`, chú thích), `web/layout-build.js`
(`places.arrive`), `web/layout-rules.js` (chỉ dòng gọi và `RULES`), `web/layout-rules-shell.js` (sàn, lối, tường trên bến),
`web/edit-overlay.js` (ô bến nét đứt + nhãn trong chế độ xây), `web/edit-text.js` (`rules.fit.dock`), `web/i18n/*.js`
(`rules.fit.dock`, `build.dock`), `tests/island-land-sizes.test.mjs` (giá trị `LANDING` mới), `tools/README.md` (D0)

**Interfaces:**
- Produces: `BuildLand.LANDING`, `BuildLand.DOCK_SEA`, `built.places.arrive = { dock, lawn }` (đóng băng), `fit.dock` (từ chối).
- Consumes: `built.landing` (đã có; nay = bến), `FATE_PLACES.lawn`.

- [ ] **Bước 1:** test hỏng trước (`dock.test.mjs`): với ba cỡ, `built.landing` deepEqual `LANDING[size]`; ô bến là ô đất đi được
  (`PERSON`), ô `bến + DOCK_SEA` không phải đất; `make()`, `blank(s|m|l)`, `town(s|m|l)`, `terrain(s|l)` qua mọi luật (0
  `reject`/`pending`); `fits()` của một cái cây, một bụi, một ô sàn, một ô lối, một tường trên bến → `fit.dock`; hoa và `trail` thì
  được; tài liệu cũ có món trên ô bến (dựng tay từ `blank('m')` + cây ở `[-4, 7]`, và `tests/fixtures/town-l-task4.json`) →
  `LayoutSchema.clean` ok, dựng không ném, `check()` có `fit.dock` với `args.with` chứa id món; `LayoutReach` loang từ bến: mọi
  ghế của `make()`, `town()` vẫn tới được; `places.arrive.lawn === FATE_PLACES.lawn` (cùng phần tử); `snapshotScene()` bằng
  `scene-default.json` (không ghi lại).
- [ ] **Bước 2:** đo nền D0 (ba lượt `perf-frame` xen kẽ như GĐ4b Task 11) trên đầu GĐ4b, ghi `tools/README.md`; op-log mặc định y
  hệt; golden `<base-m>` 12/12 từng bit; `<base-sl>` 12/12 (bến không vẽ khi không có cảnh). Commit `feat: the boat dock takes
  the landing's place on every size, a cell kept clear; the arrivals' places`.

### Task 2: `ArriveLogic` thuần và khoá `arrive` trong Settings

**Files:** Create `web/arrive-logic.js`, `tests/arrive-logic.test.mjs`; Modify `lib/page-settings.js` (`ARRIVALS`, `clean`
giữ `arrive` khi hợp lệ, `set` giữ khoá cũ khi tab cũ không gửi, như `event`/`season`), `web/settings-sync.js` (gửi/nhận
`arrive`), `web/office-render-settings.js` (một `select`: Ngẫu nhiên + sáu kiểu), `web/office.js` (chỉ `state.arriveChoice`
mặc định `'random'`, nhận từ `adoptSettings`), `web/i18n/*.js` (`settings.arrive`, `settings.arrive.random|walk|boat|parachute|
balloon|beam|bird`), `tests/page-settings.test.mjs`, `tests/settings-sync.test.mjs`

**Interfaces:**
- Produces: `ArriveLogic.{ KINDS, CHOICES, STYLES, weights(c, last), pick(choice, c, rand, last), place(kind, arrive, rand,
  ok) }` (Q1, bảng kiểu); `lib/page-settings.js` export `ARRIVALS` (= `ArriveLogic.CHOICES`, test khớp như `SEASONS`).
- Consumes: `FateLogic.conditions` (cùng `c`).

- [ ] **Bước 1:** test hỏng trước (`arrive-logic.test.mjs`): `weights` đúng bảng Q1 dưới trời quang ban ngày, mưa, bão, gió, đêm;
  `pick('random', c, rand, 'boat')` không trả `boat` khi còn kiểu khác; `pick('balloon', bão)` → `balloon` (cố định luôn dùng);
  `pick(bất kỳ, calm)` → `walk`; 10.000 lần `pick('random')` với `rand` có hạt giống: tỉ lệ mỗi kiểu trong ±2% trọng số;
  `place('walk', { dock: [-4, 7], lawn }, …)` → `tile` bến, `pt` giữa ô; `place('parachute', …, ok)` chỉ trả ô của `lawn` mà
  `ok` nhận; `lawn` rỗng hay mọi ô bị `ok` loại → kết quả của `walk`; bến bị loại nữa → `null`. `page-settings.test.mjs`:
  `clean({ weather, arrive: 'bird' })` giữ, `'xyz'` bỏ, tab cũ không gửi `arrive` giữ cái đã lưu; `ARRIVALS` deepEqual
  `ArriveLogic.CHOICES`. `settings-sync.test.mjs`: hai trang, trang B đổi `arrive` → trang A nhận (cái mới nhất thắng).
- [ ] **Bước 2:** Settings hiện ô chọn ở 7 ngôn ngữ, không tràn ở es, ja (ảnh chụp 1440 × 900). Commit `feat: six ways of
  arriving, chosen in the settings or at random by the weather`.

### Task 3: Cảnh xuất hiện; `start` theo bước đi; hub giữ cửa

**Files:** Create `web/office-arrive.js`, `web/office-draw-arrive.js` (sáu cảnh, bảng màu dựng sẵn mỗi `alpha` theo bậc 1/16),
`tests/arrive.test.mjs`; Modify `web/office-agents.js` (`addAgent`: không ngồi sẵn → `arriveStart(a)` thay `a.from = entryFor`;
`updateAgent` bỏ qua người đang trong cảnh), `web/office-draw.js` (một dòng gọi `arriveItems` cạnh `fateItems`),
`web/build-grid.js` (`start`: loang theo `way`, Q19), `web/island-scene.js` (`this.hubIsland = true`; `SCENE_METHODS` thêm
`arriveStyle`, `arriveStart`, `arriveItems`), `web/main.js` và `web/assets-main.js` (import), `tests/island-scene-methods.test.mjs`

**Interfaces:**
- Consumes: `ArriveLogic.pick/place`, `built.places.arrive`, `this.fateCtx()`, `bfs`, `goalFor`.
- Produces: `a.arrive = { kind, tile, pt, t0, e } | null`; trong cảnh: `a.status === 'entering'`, không vẽ người bằng
  `drawPerson`, không đi; hết `dur`: `a.arrive = null`, `[a.x, a.y] = pt`, đi tới đích bằng `goalFor` như thường. `e` là entry
  của danh sách vẽ dựng **một lần** lúc bắt đầu (hàm vẽ gắn sẵn), dùng lại mỗi khung. `arriveItems` bỏ entry hết hạn bằng vòng
  lặp chỉ số, không `filter`.

- [ ] **Bước 1:** test hỏng trước (`arrive.test.mjs`, office giả như các test GĐ4b): snapshot đầu 16 người trên mặc định → 0 cảnh, ai
  cũng ngồi (golden 16 agent không đổi); một session mới với `arrive` = mỗi kiểu trên `make()`, `blank('s')` (không toà),
  `town('l')` → cảnh đúng kiểu, đúng chỗ (`walk`/`boat` ở bến, còn lại ở một ô `lawn`), hết cảnh người ở `pt` và tới được bàn
  (hay chỗ đứng); `calm` → không cảnh, người hiện ở bến; 13 session cùng lúc → 12 cảnh, người thứ 13 không cảnh; đảo mà bến bị
  vây (tường quanh bến trong tài liệu thử) → lùi về cửa (`entryFor`); `IslandScene` (hub) → `arriveStyle() === 'door'`, người
  hiện ở cửa như hôm nay; `start` tại ô sát tường mà ô đứng được gần nhất (Manhattan) ở **bên kia** tường → trả ô cùng bên; 500 lộ
  trình có hạt giống của mặc định không đổi (test sẵn có); **bẫy cấp phát** 600 khung, 12 cảnh đang chạy (hai của mỗi kiểu) → 0
  chỗ cấp phát trong `office-draw-arrive.js`/`office-arrive.js`; op-log một khung giữa mỗi cảnh ≤ 160 lệnh canvas.
- [ ] **Bước 2:** thử tay (cổng riêng, `HOME` tạm, mô phỏng, `?debug`): mỗi kiểu ngày/đêm/tuyết, mặc định và `blank('l')`; ảnh chụp
  từng cảnh. Op-log mặc định y hệt; golden `<base-m>` 12/12. Commit `feat: people arrive by the sky stairs, a cloud boat, a
  parachute, a balloon, a beam or a big bird; the hub keeps its door`.

### Task 4: Rời đảo bằng cửa gần nhất; rơi từ chính cửa đó

**Files:** Create `web/build-exits.js`, `tests/exits.test.mjs`; Modify `web/layout-build.js` (`built.exits`), `web/office-zones.js`
(`exitFor`), `web/office-agents.js` (`pickFate`: `way` tới `exitFor(a).tile`; `a.exitAt = exitFor(a)` lúc `leave`),
`web/office-goals.js` (nhánh `leaving` không cảnh: đích `a.exitAt`), `web/office-draw-fall.js` (`startFall` nhận điểm cửa của
người: cột rơi và `OUT_AT` tính lúc bắt đầu rơi theo điểm đó; `place()` theo `DOOR` bỏ), `web/island-scene.js` (`exitFor`
trong `SCENE_METHODS`), `tests/fate-logic.test.mjs` (nếu có khẳng định "rời bằng cửa đã vào": thay bằng cửa gần nhất)

**Interfaces:**
- Produces: `BuildExits.make(shell, grid)` (Q4: một lượt loang nhiều nguồn, `Int32Array` hàng đợi dùng một lần mỗi build);
  `exitFor(a) → { tile, pt, door }` (không cấp phát: đối tượng mỗi cửa dựng một lần mỗi cảnh trong `view()`); `this.hubIsland`
  → `entryFor(a)`.

- [ ] **Bước 1:** test hỏng trước (`exits.test.mjs`): `town('m')` (bốn toà) — người ngồi ở toà A, rời → đích là cửa của A gần ghế
  nhất (so với vét cạn `bfs` tới từng cửa); người đứng trên cỏ giữa toà B và C → cửa gần nhất theo bước, đích ô **ngoài** của nó;
  hai cửa cách đều → cửa đứng trước trong `shell.doors`; đảo không cửa (`blank('s')`) → `door === -1`, đích là bến; mặc định: ai
  ngồi văn phòng rời bằng cửa EXIT như hôm nay; người rơi bắt đầu ở cột màn hình của cửa đã đi (hai cửa khác nhau → hai cột);
  `BuildExits.make` trên `terrain('l')` ≤ 2 ms; `exitFor` 10.000 lần 0 cấp phát; `IslandScene` → `entryFor`.
- [ ] **Bước 2:** op-log mặc định y hệt; golden `<base-m>` 12/12. Commit `feat: people leave by the door nearest to them and drop
  from that door; with no door, from the dock`.

### Task 5: Đứng làm việc theo nhóm, cầm laptop

**Files:** Create `web/office-draw-stand.js`, `tests/stand-groups.test.mjs`; Modify `web/build-stand.js` (`groups`),
`web/layout-build.js` (`places.groups`), `web/office-rebuilt.js` (`standGoal` theo Q5, bảng `standHeld`; `layoutAdopted` dựng
lại bảng một lần), `web/office-agents.js` (`leave` trả chỗ đứng), `web/office-draw-people.js` (≤ 3 dòng: người đứng làm việc,
không đi, không cảnh → `this.drawStander(G, a, sx, sy)` rồi `return`), `web/island-scene.js` (`drawStander`, `hubIsland` →
đứng không nhóm như hôm nay), `web/main.js`, `web/assets-main.js`, `web/assets-cat-people.js` (mục /assets "đứng làm việc" cho
mỗi trạng thái), `web/i18n/*.js` (`assets.item.people.stander`)

**Interfaces:**
- Produces: `BuildStand.groups(stand)` (Q5; thuần, một lần mỗi build); `places.groups`; `standGoal` trả `a.standGoal` đã có
  khi `this.standHeld[i] === a.id` (đường nhanh, 0 cấp phát); đổi chỗ chỉ khi người tới, rời, hay `layoutAdopted`.
  `drawStander`: vẽ bằng `fillRect` với màu dựng sẵn (`shade` tính một lần mỗi người khi đổi áo, nhớ trên `a`), màn hình
  `ST[a.status][1]`.

- [ ] **Bước 1:** test hỏng trước (`stand-groups.test.mjs`): `groups` của một khối sàn 4 × 4 → bốn nhóm 4; của một hàng 1 × 5 →
  hai nhóm 2 và một nhóm 1; mọi ô trong đúng một nhóm, thứ tự giữ; `blank('m')` không bàn, 10 người → nhóm 4, 4, 2 (theo luật b–d,
  hai project) và người cùng project chung nhóm khi còn chỗ; agent con của người đứng ở nhóm của cha; một người rời → chỗ trống được
  người đứng tiếp theo lấy, không ai khác đổi chỗ; `layoutAdopted` với một bàn mới → người đứng đầu tiên ngồi, nhóm còn lại giữ chỗ;
  `dirFront` đúng nửa nhóm; dáng: op-log của `drawStander` có `fillRect` màu `ST.error[1]` khi lỗi, không có `drawPerson` thân ngồi;
  **bẫy cấp phát** 600 khung, 32 người đứng → 0 chỗ cấp phát trong `standGoal`, `goalFor` (nhánh đứng), `drawStander`; mặc định
  (16 bàn, 16 người) → op-log y hệt.
- [ ] **Bước 2:** golden: `<base-m>` 12/12 từng bit; `golden-gd4b-final-bare-s|l` khác **chỉ** ở người đứng (xem bằng mắt cảnh 16
  agent) → ghi `golden-gd5-bare-s|l`; các nền `s`/`l` khác 12/12. Thử tay: đảo không bàn, ngày và đêm; ảnh chụp. Commit `feat:
  people with no desk stand and work in groups of two to four, laptops lit by their status`.

### Task 6: Agent con ngồi bàn gần cha; chỗ chơi của máy game và sofa đi theo món

**Files:** Create `tests/subagent-desk.test.mjs`; Modify `web/office-agents.js` (`addAgent` với `parent`: `nearDeskFor(parent)`),
`web/office-zones.js` (`nearDeskFor(p)`: bàn trống cùng khu, Manhattan nhỏ nhất từ ghế bàn cha, -1 không có), `web/office-goals.js`
(con có bàn → nhánh bàn như người thường; không bàn → chỗ cạnh cha như hôm nay), `web/office-rebuilt.js` (`layoutAdopted`: con giữ
bàn theo `deskId` của mình, mất bàn thì `nearDeskFor` lại), `web/catalog-pantry.js` (`pantry.arcade`, `pantry.sofa` mang các chỗ
của `FREE_SPOTS` tương đối với ô neo, cờ `late: true`), `web/build-spots.js` (chỗ `late` phát sau mọi món, cùng thứ tự nhóm
`arcade` rồi `lounge`; bỏ `FREE_OWNER`), `web/layout-default.js` (bỏ `FREE_SPOTS`), `tests/catalog-coverage.test.mjs`
(`FREE_SPOTS` thành chỗ của định nghĩa), `web/island-scene.js` (`hubIsland` → con không lấy bàn)

**Interfaces:**
- Produces: `nearDeskFor(parent) → index | -1`; định nghĩa `spots[].late` (chỉ `build-spots` đọc).
- Consumes: `freeDeskFor`, `deskIx`, `view().deskZone`.

- [ ] **Bước 1:** test hỏng trước: cha ở bàn 3 (khu 0), bàn 4 và bàn 9 trống cùng khu → con ngồi bàn gần hơn theo Manhattan; khu
  của cha hết bàn → con đứng cạnh cha (khoá `sub…` như hôm nay) dù khu khác còn bàn; cha đứng → con vào nhóm của cha; con rời →
  bàn trống lại; `layoutAdopted` xoá bàn của con → con lấy bàn gần cha khác hay đứng cạnh; `IdleSpots` của `make()` **bằng**
  `scene-default.json` (thứ tự, toạ độ, `act`, `prop`); dời máy game `(+2, +1)` → hai chỗ `arcade` dời `(+2, +1)`; xoá sofa → không
  còn chỗ `lounge`; chỗ `late` rơi vào ô không đứng được sau khi dời thì bị bỏ (không chỗ ma); `IslandScene`: con đứng cạnh cha như
  hôm nay.
- [ ] **Bước 2:** op-log mặc định y hệt; golden `<base-m>` 12/12. Commit `feat: a sub-agent sits at the free desk nearest its
  parent in the same zone; the game corner's and the lounge's spots go with their pieces`.

**Điều kiện xong 5-A:** đảo không bàn, không hồ, không toà nào đều có người xuất hiện, làm việc (đứng theo nhóm) và rời đảo hợp lý;
mặc định y hệt; hub không đổi.

---

## Nửa 5-B — con vật và tường

### Task 7: Chó một bầy; gấu không nhảy; pha riêng mỗi hồ

**Files:** Create `web/dog-places.js` (dời nguyên văn từ `dog-logic.js`, commit riêng trước), `tests/critters-one-pack.test.mjs`;
Modify `web/dog-logic.js` (`step`: chuồng theo từng con, Q8; export `DogLogic` giữ mọi tên cũ bằng tái xuất), `web/office-critters-
sync.js` (bỏ hai bầy; gấu theo Q9; `critterScene()`), `web/office-draw-bears.js` (`seePlaces` không gọi `syncCritters`),
`web/polar-bears.js` (`fade` như chó), `web/island-lake-life.js` (muối hash theo chỉ số hồ, Q10), `tests/load-dog-logic.mjs` (nạp
thêm `dog-places.js` nếu cần), `tests/critters-layout.test.mjs` (khẳng định "hai bầy" → một bầy)

**Interfaces:**
- Consumes: `w.houses[d.id]` (có thể thưa), `w.den`, `w.rest`.
- Produces: `DogLogic.step(dogs, w, dt)` một lần mỗi khung cho cả bầy; `this.bears` giữ danh tính qua đổi số lượng; `b.fade`,
  `b.fadeTo` như chó.

- [ ] **Bước 1:** commit tách `dog-places.js` (dời nguyên văn; `tests/dog-logic.test.mjs` và op-log y hệt; `dog-logic.js` còn
  ≤ 580 dòng). Commit `refactor: the dogs' places in a module of their own`.
- [ ] **Bước 2:** test hỏng trước (`critters-one-pack.test.mjs`): xoá chuồng 0 của mặc định → corgi và husky chơi với nhau (một
  `partner` khác chuồng trong 2.000 bước có hạt giống), đêm: husky, dalmatian vào chuồng, corgi về ổ; người ngồi ghế băng có chó nằm
  cạnh dù chó đó không chuồng; mặc định (cả ba có chuồng) → `DogLogic.step` được gọi đúng một lần mỗi khung với cùng đối số, op-log y
  hệt; gấu 2 → 1: đối tượng mẹ giữ nguyên (`===`), con mờ dần rồi mất; 1 → 2: mẹ giữ, con hiện cạnh mẹ; dời lều: gấu không đổi toạ
  độ trong khung kế (mờ dần tại chỗ), sau 1,2 s hiện ở cửa lều mới; `syncCritters` gọi một lần mỗi cảnh, không đệ quy (đếm lời gọi);
  `terrain('l')` bốn hồ: con vịt đầu của mỗi hồ có `s0/lane.len` khác nhau, hồ 0 bằng hôm nay (so số); **bẫy cấp phát** 600 khung
  `dogsStep` với bầy lẫn → 0.
- [ ] **Bước 3:** golden `<base-m>` 12/12 từng bit; `golden-gd4b-final-terrain-s|l` khác **chỉ** ở vịt, cá, bèo các hồ sau hồ đầu
  (xem bằng mắt) → ghi `golden-gd5-terrain-s|l`. Commit `feat: one pack of dogs, kennel or not; the bears fade instead of jumping;
  each lake's ducks and fish keep their own time`.

### Task 8: Vùng che của tường suy từ vỏ nhà (Q11)

**Files:** Create `web/build-wall-shade.js`, `tests/wall-shade.test.mjs`; Modify `web/build-places.js` (truyền vùng che vào
`roamCells`), `web/dog-places.js` (`roamCells` nhận `shade: Set` thay `wallReach`, `backX1`; `hidden` chỉ còn phần `tall`),
`web/layout-build.js` (`backX1` chỉ còn cho `legacy.BACK_X1`)

**Interfaces:** `BuildWallShade.of(shell, blocks, reach)` (thuần, một lần mỗi build): mỗi dải tường `wall` cạnh `n` từ `x0..x1`
tại hàng `y` cho các ô `(x, y')` với `y − reach ≤ y' < y` và `x − y'` trong `[x0 − y − 1, x1 − y + 1]`; cạnh `w` đối xứng; tường
sau khối toilet là một dải `n`. `reach = WALL_REACH`.

- [ ] **Bước 1:** test hỏng trước: mặc định → `DOG_ROAM`, `DOG_PLACES`, `DOG_ROAM_WINTER` deepEqual `scene-default.json` (thứ tự
  Set giữ); toà người dùng xây giữa đảo (`town('m')` toà B) → không ô roam nào trong `reach` hàng sau tường `n` của nó; vách thấp
  (`low`) và bồn cây không che; `of()` trên `terrain('l')` ≤ 1 ms.
- [ ] **Bước 2:** op-log mặc định y hệt; golden `<base-m>` 12/12; `golden-gd4b-final-town-l` (và nền `s`/`l` khác): khác chỉ ở chó
  (xem bằng mắt) → ghi `golden-gd5-town-l`. Commit `feat: every tall wall keeps the dogs out of the strip behind it, not only the
  default office's`.

---

## Nửa 5-C — editor: khôi phục, bàn phím, chạm, lật, lều tuyết

### Task 9: Khôi phục bản trước lần Xong (G5)

**Files:** Create `tests/layout-prev.test.mjs`; Modify `lib/layout-store.js` (`store.prev()`), `server.js` (route `GET
/api/layout/prev`, cùng cổng gác và header `X-Terrarium: layout` như `GET /api/layout`), `web/layout-sync.js` (`pullPrev(host)`),
`web/layout-ops.js` (`restore`), `web/edit-state.js` (`prev`, `prevLoaded`, `reset { how: 'prev' }`, `confirm 'prev'`),
`web/office-build.js` (vào chế độ xây: tải `prev` một lần), `web/edit-panel.js` (nút trong `island()`), `web/edit-ui.js` (hộp
xác nhận với ngày giờ của bản trước), `web/i18n/*.js` (`build.restore.button`, `build.restore.confirm`, `build.restore.none`),
`tests/layout-store.test.mjs`, `tests/edit-state.test.mjs`, `tests/edit-panel.test.mjs`

**Interfaces:** Q12. `store.prev()` đọc mỗi lần gọi (file nhỏ); `{ layout: null }` hợp lệ. `LayoutOps.restore(doc, prev)` trả
`{ ...prev.layout, nextId: max }` hay `make({ events: [] })` khi `prev.layout === null`.

- [ ] **Bước 1:** test hỏng trước: store mới → `prev()` `null`; hai lần `put` → `prev().layout` deepEqual tài liệu thứ nhất,
  `savedAt` của nó; file `prev` hỏng → `null`, không ném, không đổi file; route: không header `X-Terrarium` → 403 (cùng cổng gác `GET /api/layout`), có →
  200 `{ layout, savedAt }` hay `null`; `EditState`: `prevLoaded` rồi `reset { how: 'prev' }` → `confirm === 'prev'`,
  `confirmYes` → `draft` bằng bản trước (trừ `nextId` không giảm), `past` thêm đúng một, `undo` trả nháp cũ; `prev` `null` → nút
  tắt, chú thích `build.restore.none`; bản trước `layout: null` → nháp = mặc định; bản trước có `pending` → Xong tắt, bảng lỗi liệt
  kê; nút ≥ 36 px khi `(any-pointer: coarse)`.
- [ ] **Bước 2:** thử tay: Xong hai lần, vào lại, Khôi phục, Xong → tải lại trang thấy bản trước; hình nền theo. Commit `feat:
  restore the island as it was before the last Done`.

### Task 10: Đặt và dời bằng bàn phím (G10)

**Files:** Create `web/edit-keys.js`, `tests/edit-keys.test.mjs`; Modify `web/office-build-input.js` (`buildKey`: mũi tên, Enter theo
Q13, camera theo con trỏ), `web/edit-ui.js` (hộp "?": ba dòng mới), `web/i18n/*.js` (`build.keys.arrows`, `build.keys.enter`,
`build.keys.wasd`), `tests/office-build.test.mjs`

**Interfaces:** `EditKeys.step(key)` (bảng Q13); `EditKeys.actions(state, key, cursor)` → các hành động `EditState` sẵn có:
đang đặt: `move { tile: cursor + d }`; Enter: `down { tile }` rồi `up {}`; có lựa chọn, chưa kéo: `down { tile: neo, id }` rồi
`move`; đang kéo bằng phím: `move`; Enter: `up {}`; không gì: `[]` (mũi tên kéo camera). `cursor` khởi đầu: ô của bóng, ô neo của
món chọn đầu, hay ô giữa khung nhìn.

- [ ] **Bước 1:** test hỏng trước: đặt một cái cây bằng ← ← ↓ Enter → một lệnh, cây ở ô `start + (−2, +1)`; đặt tới `max` bằng Enter
  → `tool === 'select'`; chọn một bàn, → → Enter → một lệnh dời `(+2, 0)`, undo một bước; ô đỏ → Enter không lệnh, dòng trạng
  thái nói lý do; Esc giữa chừng → không lệnh, món ở chỗ cũ; W/A/S/D luôn kéo camera (không lệnh); không chọn, không đặt: ↑ kéo
  camera như hôm nay; con trỏ ra khỏi khung → camera dời theo; focus trong ô chữ → phím không tới editor (như US-28).
- [ ] **Bước 2:** thử tay chỉ bàn phím: vào Xây (Tab, Enter), chọn thẻ kho, đặt, dời, Xong. Commit `feat: place and move pieces
  with the arrow keys and Enter`.

### Task 11: Chạm và bảng Xây: iPad, `any-pointer`, nhãn công cụ, tên một món, chữ lý do

**Files:** Modify `web/office-touch.js` (`gesturestart`/`gesturechange` `preventDefault` trên khung đảo khi chạm), `web/styles.css`
(khối `(any-pointer: coarse)` cho cỡ đích; nhãn công cụ ẩn khi tràn), `web/edit-panel.js` (`title`/`aria-label` cho nút công cụ),
`web/i18n/*.js` (g1: một tên mỗi món ở 7 bảng — "ghế câu"/"đình" và bản dịch đã có của thẻ kho; g2 `rules.scenery.off`; g3
`build.removed.with`), `web/layout-rules-scenery.js` (`scenery.clear` `args.off` khi lý do duy nhất là ra ngoài đảo), `web/edit-text.js`,
`web/edit-state.js` (g3: dòng trạng thái sau xoá hồ nêu món đi cùng), `web/edit-thumb.js` (D12: dải thác theo môi thật),
`tests/edit-panel.test.mjs`, `tests/office-touch.test.mjs`, `tests/scenery-rules.test.mjs`

- [ ] **Bước 1:** test hỏng trước: CSS có `(any-pointer: coarse)` với `min-height: 36px` cho nút bảng, nhãn hồ, nút gợi ý;
  `(pointer: coarse)` vẫn điều khiển nút "Chọn nhiều"; trang giả phát `gesturestart` trên khung đảo → `defaultPrevented`; vi ở 1180
  × 820 chạm: mọi nút công cụ `scrollWidth ≤ clientWidth`, có `aria-label`; quét 7 bảng: các khoá tên của `fishing-chair`,
  `pavilion` trong kho, luật, hộp Xoá trắng dùng **cùng** từ (bảng từ ghi trong test); hồ ra ngoài đảo một phần → `rules.scenery.off`;
  xoá hồ mặc định → trạng thái nêu đình, thác, ghế câu; thẻ thác có dải nước dài bằng môi của con dấu.
- [ ] **Bước 2:** thử tay chạm 1180 × 820 (es, vi, ja). Commit `fix: touch on iPad and touch laptops, tool labels that fit,
  one name per piece, plainer reasons`.

### Task 12: Lật gương đồ nội thất; thác và ghế câu lật (US-20, Q15, Q16)

**Files:** Create `tests/mirror-flip.test.mjs`; Modify `web/catalog-office.js`, `web/catalog-pantry.js`, `web/catalog-outdoor.js`
(`flip: 'mirror'` theo Q15; `scenery.falls`, `fishing-chair` `flip: 'mirror'`), `web/catalog.js` (`problems()`: định nghĩa
`mirror` mà op-log hàm vẽ có `fillText` → báo), `web/item-paint.js` (`mirror`), `web/draw-sprite.js` (ảnh dán vẽ gương bằng
`drawImage` trong cùng phép biến đổi, không ảnh mới), `web/build-spots.js` và `web/build-furniture.js` (chỗ ngồi, chỗ chơi, đèn thiết
bị đổi trục; `mir: true` trên chỗ của món `mirror` lật), `web/office-draw-walk.js` (`walkActor`: người ở chỗ `mir` vẽ trong
`scale(−1, 1)` quanh `sx` của họ), `web/layout-ops.js` (lần lật đầu bỏ `nudge`), `web/layout-rules-scenery.js` (thác `f: 1` đứng
trên ô môi có mặt `+x` là biển; `lake.spill` east-only thành dang dở với chữ mới), `web/island-life-water.js`,
`web/island-art-lake.js`, `web/sky-island.js` (thác `f: 1`: lạch và cột nước qua mặt `+x`, vẽ gương), `web/i18n/*.js`
(`rules.lake.spill.east` đổi chữ theo Q16), `tests/placed-drawn.test.mjs` (`f: 1`), `tests/move-kinds.mjs`

**Interfaces:** Q15, Q16. `ItemPaint.mirror(ctx, inst, paint)`: `save(); translate(X0, 0); scale(−1, 1); translate(−X0, 0);
paint(); restore()` với `X0` = cột màn hình góc sau của ô neo. Mọi chỗ đọc vị trí phụ của bàn (`DESK_AT`, ánh màn hình, đồ trang
trí trên bàn) đọc qua cùng phép đổi trục của `Catalog.footprint(def, f)`.

- [ ] **Bước 1:** test hỏng trước: với mỗi định nghĩa `mirror`, op-log của món `f: 1` tại `(x, y)` = `[save, translate, scale(−1,1),
  translate]` + op-log của `f: 0` tại cùng ô + `[restore]`; vùng chiếm `h × w`; bàn lật: ghế ở ô đổi trục, người ngồi vẽ gương,
  ánh màn hình nằm trong hộp gương của bàn; sofa lật: chỗ ngồi đổi trục; `Catalog.problems()` rỗng (không định nghĩa `mirror` nào
  vẽ chữ); R trên cây → `flip.none` như GĐ4b; món pantry mặc định có `nudge`: lật → `nudge` mất, món bám ô; thác `f: 1` trên ô môi
  có `+x` là biển → không `falls.shore`, ảnh nền có lạch qua mặt `+x`, cột nước có lệnh vẽ; hồ chỉ giáp biển ở `+x` + thác `f: 1`
  → hết `lake.spill`; ghế câu `f: 1` quay ra hồ ở `+y` → một chỗ `fish`, người câu vẽ gương; `placed-drawn` ba cỡ, mọi định nghĩa
  `mirror` `f: 1` có lệnh vẽ trong khung (hè và đông); **bẫy cấp phát** 600 khung với 20 món lật → 0 chỗ mới; mặc định không có món
  lật → op-log y hệt.
- [ ] **Bước 2:** xem bằng mắt (ngày, đêm, Giáng sinh) bàn, sofa, quầy pantry, thác lật; ảnh chụp. Golden `<base-m>` 12/12, `<base-sl>`
  (đã cập nhật ở Task 5, 7, 8) 12/12. Commit `feat: furniture and pantry pieces flip as mirror images; a falls pours east and a
  fishing chair faces south when flipped`.

### Task 13: Lều tuyết của mặc định (G7, Q17-B)

**Files:** Create `tests/igloo-default.test.mjs`; Modify `web/layout-default.js` (lều tuyết của `make()` có `wn: 1`),
`web/layout-schema.js` (`wn` chỉ trên `igloo`, giá trị 1), `web/layout-ops.js` (lần sửa đầu bỏ `wn`, như `hide`),
`web/layout-build.js` (lều `wn` ngoài mùa đông: không vẽ, vùng chiếm vẫn giữ — như hôm nay ở `layout: null`), `web/edit-overlay.js`
(nét đứt ngoài mùa đông), `web/edit-props.js` (chú thích khi chọn), `web/i18n/*.js` (`build.igloo.winter`)

- [ ] **Bước 1:** test hỏng trước: `make()` có lều `wn: 1`; `layout: null` và `make()` lưu như tài liệu riêng → tháng 7 không lệnh vẽ
  lều, tháng 12 có (bằng hôm nay); chế độ xây tháng 10 → lều nét đứt, chọn được, chú thích `build.igloo.winter`; dời một ô → `wn`
  mất, tháng 7 có lệnh vẽ lều; tài liệu đã lưu không `wn` → lều vẽ quanh năm như GĐ4b (không nâng cấp); `wn` trên món khác →
  `LayoutSchema.clean` lỗi; gấu vẫn chỉ mùa đông.
- [ ] **Bước 2:** golden `<base-m>` 12/12 từng bit. Commit `fix: the default igloo shows in Build as the island draws it: in
  winter, dashed otherwise, all year once moved`.
  *(Nếu PO chọn Q17-A: bỏ `wn`; `layout: null` vẽ lều quanh năm; ghi lại `<base-m>` trong một commit riêng nêu lý do, 6 cảnh
  tháng 7 và 10 khác chỉ ở lều.)*

---

## Nửa 5-D — hiệu năng, đo, tài liệu

### Task 14: Nợ cấp phát mỗi khung (Q18)

**Files:** Modify `web/decor-kit.js` (`kit` dựng một lần mỗi `ctx`, gốc `ox, oy` đặt bằng `kit.at(ox, oy)`; `P` ghi vào bộ đệm,
`poly`/`box`/`faceL`/`faceR` vẽ thẳng từ toạ độ, không mảng điểm), các hàm vẽ gọi `kit(` (chỉ dòng gọi), `web/office-draw-walk.js`
(danh sách entry dùng lại mảng có sẵn, không gán `length = 0` rồi đẩy vào mảng mới), `web/office-goals.js` (`taken` thành
`Uint8Array` dựng một lần mỗi khung trong vòng `updateAgent`; chỗ cạnh bàn cha, chỗ thăm bàn thành bảng hằng dịch theo bàn; `filter`
thành đếm), `web/office-agents.js` (`stepDogs`: `w.agents` là mảng giữ lại, phần tử dùng lại), `web/office.js` (vòng `forEach`
thành vòng chỉ số), `tests/draw-cull.test.mjs` (d2: bỏ ngoại lệ "walkBegin 1 mảng"), `tests/frame-alloc.test.mjs` (mới)

**Interfaces:** không đổi tên công khai. `kit(ctx, ox, oy)` vẫn chạy (bọc `kit.at`), để code chưa đổi vẫn đúng.

- [ ] **Bước 1:** test hỏng trước (`frame-alloc.test.mjs`): 600 khung của mặc định (20/7 12:00, 16 người đang làm, đi, rảnh ở
  chỗ chơi, một người rời đảo) và `town('s')` trên đường vector → 0 chỗ cấp phát trong `decor-kit.js`, `office-draw-walk.js`,
  `office-goals.js`, `office-agents.js` (`stepDogs`, `updateAgent`); op-log mặc định 6 cảnh × 0/16 **y hệt** (cùng toạ độ đã làm
  tròn); dãy `Math.random` của 2.000 bước mô phỏng có hạt giống y hệt (so vị trí mọi người mỗi 100 bước với bản trước khi sửa);
  ảnh cửa sổ lúc chạng vạng (D15): 120 khung `town('l')` 18:30 → ≤ 12 lần vẽ lại.
- [ ] **Bước 2:** đo `perf-frame` mặc định 3 cảnh trước/sau (p50 không tệ hơn); golden `<base-m>` 12/12. Commit `perf: the
  furniture kit, the walk's list, the people's goals and the dogs' view of them allocate nothing frame after frame`.

### Task 15: Cổng đo, golden, i18n, tài liệu, review

**Files:** Create `tools/fixtures/crowd-eval.js` (`blank('m')` + 4 bàn, 32 người + 3 con: 28 người đứng theo nhóm),
`tools/fixtures/arrive-eval.js` (12 cảnh xuất hiện đang chạy, hai mỗi kiểu, trên `town('m')`); Modify `tests/placed-drawn.test.mjs`
(D18: `ok.inside` theo hộp lệnh, không theo vị trí), `tests/office-build.test.mjs` (D18: gợi ý Xây dựng kiểm qua trang, không chỉ props),
`tools/README.md`, `CHANGELOG.md`, `README.md` (đoạn "Agent": xuất hiện, bến, cửa gần nhất, nhóm đứng; đoạn "Xây dựng": khôi phục,
bàn phím, lật), `docs/specs/2026-11-20-island-builder-design.md` (chỉ thêm dòng "Đã quyết ở GĐ5" ở mục 6, 11, 12 trỏ về Q1–Q19 —
không viết lại spec), `web/i18n/*.js`

- [ ] **Bước 1 — cổng hiệu năng** (ba lượt xen kẽ đầu GĐ4b / đầu GĐ5, cách đo của GĐ4b Task 11, Chrome có GPU):
  - Mặc định 3 cảnh (20/12 12:00, 20/12 21:00, 20/7 12:00, 16 agent): p50 ≤ +10%, lệnh canvas **không tăng**.
  - `heavy()`, `town()`, `town('s')`, `town('l')`, `terrain('l')` (zoom nhà và zoom 1): như GĐ4b, không tệ hơn quá 10%.
  - `crowd-eval` (32 người + 3 con, 28 đứng): p50 ≤ 9 ms, p95 ≤ 12 ms, ≤ 45.000 lệnh trang.
  - `arrive-eval` (12 cảnh cùng lúc): p95 ≤ 12 ms; lệnh thêm ≤ 12 × 160.
  - Node: `BuildExits.make` ≤ 2 ms, `BuildStand.groups` ≤ 1 ms, `BuildWallShade.of` ≤ 1 ms trên `terrain('l')`; `build(terrain('l'))`
    ≤ 110 ms lạnh, ≤ 20 ms có `prev`; `check` ≤ 2 ms; `bfs` ≤ 1,5 ms; bẫy cấp phát của Task 3, 5, 7, 12, 14 đều 0.
  - D17: M5 (zoom bánh xe rồi dừng trên `town('l')`, `terrain('l')`) đo lại: > 100 ms → rải việc vẽ lại hình qua các khung, commit
    riêng; ánh nhà thờ đo lại so `PAD`.
- [ ] **Bước 2 — hình ảnh:** `node tools/golden.mjs --check <base-m>` 12/12 **từng bit** (không `--tolerance`); các nền `s`/`l` theo
  bản mới nhất (`golden-gd5-*` của Task 5, 7, 8; còn lại `<base-sl>`) 12/12; ghi `golden-gd5-final-*` (bare s/l, town l, terrain s/l,
  `crowd`) làm nền cho giai đoạn sau, đường dẫn vào `tools/README.md`.
- [ ] **Bước 3:** i18n: mọi khoá mới dưới đây đủ 7 bảng, ô chọn kiểu xuất hiện và nút Khôi phục không tràn ở es, ja. `node --test
  tests/*.test.mjs` hai lần; `npx --yes prettier@3.3.3 --check` trên mọi file `web/` đã đổi của nhánh. Review toàn nhánh
  (superpowers:requesting-code-review) + kiểm US-L8…US-L12, G5, G7, G10, US-20 trên trình duyệt (chuột, chạm, bàn phím; `s/m/l`),
  một vòng sửa. Commit `docs: phase 5's perf gate and golden results; arrivals, the dock, the nearest door and standing groups in
  the readme and the changelog`.

**Khoá i18n mới:** `settings.arrive`, `settings.arrive.random|walk|boat|parachute|balloon|beam|bird`, `rules.fit.dock`, `build.dock`,
`assets.item.people.stander`, `build.restore.button|confirm|none`, `build.keys.arrows|enter|wasd`, `rules.scenery.off`,
`build.removed.with`, `build.igloo.winter`; đổi chữ (không đổi khoá) `rules.lake.spill.east` và các khoá tên ghế câu/đình (g1).

---

## Review Focus

1. **Mặc định cỡ vừa xê dịch** (một lệnh vẽ của op-log vì bến, dáng đứng, nợ cấp phát; `IDLE_SPOTS` đổi thứ tự khi `FREE_SPOTS`
   thành chỗ của món; `DOG_ROAM` đổi vì vùng che tường; thứ tự `Math.random` đổi khi sửa `goalFor`). Người dùng thấy: đảo hôm nay
   khác đi. Ghim: `scene-default.json`, op-log và golden `<base-m>` ở mọi task; Task 6 (`IdleSpots` bằng fixture), Task 8
   (`DOG_ROAM` bằng fixture), Task 14 (dãy mô phỏng y hệt).
2. **Người mắc kẹt khi tới hay khi đi** trên đảo lạ: bến bị tường vây, bãi cỏ rỗng, không cửa, cửa giữa hai phòng, toà nền nâng
   không bậc. Người dùng mong: ai cũng tới được chỗ làm và rời được. Ghim: Task 3 (lùi `walk` → cửa; `blank('s')`, tài liệu bến bị
   vây), Task 4 (không cửa → bến; cửa giữa hai phòng không tính).
3. **Cấp phát mỗi khung khi đông người** (12 cảnh xuất hiện, 28 người đứng, bầy chó lẫn, món lật). Người dùng thấy: giật khung trên
   đảo lớn. Ghim: bẫy cấp phát Task 3, 5, 7, 12, 14; cổng `crowd-eval`, `arrive-eval` (Task 15).
4. **Hub đổi theo** (người đảo khác hiện bằng thuyền, đứng theo nhóm, con ngồi bàn) dù PO nói hub không đổi. Ghim: `IslandScene`
   `hubIsland` trong test Task 3, 4, 5, 6; `git diff -- hub lib/public-view.js web/world-*.js` rỗng ở Task 15.
5. **Tài liệu cũ hay lệnh lật làm mất món hay chỗ:** món đã nằm trên ô bến, `nudge` của pantry khi lật, chỗ `late` rơi vào ô bị
   chặn, bản trước hỏng khi Khôi phục. Ghim: Task 1 (`fit.dock` nêu tên, tải được), Task 6, Task 9 (file `prev` hỏng → `null`),
   Task 12 (`nudge`).
6. **Bàn phím và chạm đi lệch đường chuột** (Enter đặt ở ô đỏ, Esc để lại nửa lệnh, đặt tới `max` không về Chọn, phím vào ô chữ).
   Ghim: Task 10, Task 11.

## Điều kiện xong GĐ5 (lộ trình) và cổng đo

- Đảo không bàn, đảo không hồ, đảo không toà nào đều có agent sống hợp lý: xuất hiện theo kiểu đã chọn, làm việc (ngồi hay đứng theo
  nhóm), rảnh theo đồ có trên đảo, rời bằng cửa gần nhất hay bến (Task 1–6).
- 32 agent + agent con trong ngân sách (`crowd-eval`); 12 cảnh xuất hiện cùng lúc trong ngân sách (Task 15).
- Chó một bầy, gấu không nhảy, mỗi hồ một nhịp (Task 7); chó không đứng sau tường của toà người dùng xây (Task 8).
- Khôi phục bản trước, bàn phím, chạm iPad, lật gương, thác và ghế câu lật, lều tuyết mặc định nhất quán (Task 9–13).
- Mặc định: op-log, golden 12/12 từng bit so `<base-m>`, `scene-default.json` y hệt; hub không đổi (Task 15).
- Cổng đo (Task 15): mặc định p50 ≤ +10%, lệnh không tăng; `crowd-eval` p50 ≤ 9 ms, p95 ≤ 12 ms, ≤ 45.000 lệnh; `arrive-eval` p95
  ≤ 12 ms; dựng và kiểm như GĐ4b; mọi bẫy cấp phát 0.

## PO review 24/11 (bản host 4317) — việc thêm trước Task 14

PO dùng thử bản Task 1–13 và báo; các việc sau làm trước Task 14, mỗi việc test trước, golden không dung sai, review:

- **R1 — sinh vật Giáng sinh kẹt chỗ cũ khi Build** (chim cánh cụt trên vách, yêu tinh ngoài mép, ông già Noel ngồi trên
  sàn sau khi đổi sang đảo nhỏ trống): `EventCritters.sync` bỏ con nào có nhà không còn là nhà nơi chốn mới cho, `seePlaces`
  đồng bộ ngay cả khi Build/tạm dừng. **Xong** (`aaba660`).
- **R2 — tuyết đè lên sàn** (một dải tuyết mờ phủ một phần sàn, một hàng ụ tuyết trên cỏ chỗ không có gì): tìm gốc, sửa.
- **R3 — bảng Xây trên màn lớn:** bảng to theo cỡ màn (nấc), camera tính đúng bề rộng bảng; tên công cụ hiện khi đủ chỗ;
  bậc thang đặt cạnh sàn chưa nâng nói rõ "chọn sàn, bật Nền nâng"; dòng phím mũi tên trong hộp "?" theo con trỏ ô (Task 10).
- **R4 — món theo ô:** rà mọi món trong kho (hình so với ô chiếm), món nào lệch giữa ô thì vẽ lại cho gọn 1 hoặc 2 ô; tủ
  sách; chậu cây đôi tách thành từng cây 1 ô; bóng đồ treo tường bám đúng cạnh đang trỏ. Gửi PO bảng hình để duyệt.
- **R5 (PO 2026-11-25) — cỡ đảo "Rất nhỏ" = 50% số ô của Nhỏ:** đất, giới hạn món theo cỡ, bến, camera, chuyển tài liệu,
  nút cỡ, 7 bảng. Khoá `'xs'`, thứ tự `xs, s, m, l`. Đất: lục giác `R 11, K 15.5` cùng tâm (18.5, 7), **476 ô** (0.49 của
  968; R, K của Nhỏ chia √2 rồi làm tròn). Giới hạn `SIZE_LIMITS.xs`: tổng 100, bàn 8, cây 32, đèn 5, hồ 1, núi 1, thác 1;
  mỗi `maxBy.xs` = `s` chia đôi, làm tròn, ít nhất 1. Bến (7, 9), chỗ chó ngủ (25, 7), `BOX_AT` (8, 9); khung
  `LW 592, LH 577, OX 112, OY 40, FH 480` (kMax 4). Nhãn: vi "Rất nhỏ", en "Tiny", es "Muy pequeña", ja "極小",
  ko "아주 작게", zh "极小", th "เล็กมาก". Test `tests/size-xs.test.mjs`.
- **R6 (PO 2026-11-25) — người tuyết thành món người dùng đặt:** món `event.snowman` (tab Sự kiện), 1 ô trên cỏ,
  di chuyển được, chắn đường như bụi cây, `max 6` (chỉ tính vào tổng), 3 dáng chọn bằng trục màu (cao mũ chóp, mập
  đội xô, nhỏ nghiêng đầu), luật `off-path` (không trên đường mòn, đường lát, nước, sàn, món khác: `fit.ground`).
  Hiện, đặt được và có trong kho khi mùa đang hiện là đông (cả chọn trong Settings và xem thử 1 phút) hoặc có sự kiện;
  ngoài lúc đó nằm ẩn trong tài liệu như cây thông lớn ngoài Giáng sinh. Cơ chế chung: `def.when` (`['christmas',
  'winter']`), `Catalog.shownIn`, `SceneLayout.occasions(event, season)` đưa mùa vào `events` của build chỉ khi có món
  hỏi tới mùa đó; đổi mùa thì dựng lại cảnh. Đảo của người dùng không còn người tuyết tự động (đảo, trời, hub, bake);
  đảo mặc định giữ ba người tuyết như cũ. Chữ: tên món và "Chỉ có vào mùa đông hoặc khi có sự kiện" ở 7 bảng. Test
  `tests/snowman-item.test.mjs`.
  Vòng sửa 1: mở Build trên đảo mặc định khi người tuyết đang hiện (mùa đông hoặc sự kiện) thì ba người tuyết của
  mặc định vào nền Build thành món `event.snowman` đúng ô, đúng dáng (`BuildEvent.snowmen`, như cây thông lớn), nên sau
  Xong đảo của người dùng vẫn có đúng ba người tuyết đó; ngoài mùa không thêm gì, Hủy không lưu gì. Vòng sửa 2: bản
  nháp bằng đúng nền Build đã mở (kể cả phần thêm của sự kiện và người tuyết) là không có nháp, tải lại không mở lại
  Build; món đang ẩn ngoài mùa vẫn giữ ô của nó (sàn, đường lát hoặc món khác đè lên bị từ chối, luật `fit.hidden`
  "Ô của một món đang ẩn chờ mùa" ở 7 bảng).
- **R7 (PO 2026-11-25) — nâng sàn tìm được ("hiện tại vẫn chưa biết cách nâng sàn"):** công cụ Sàn có hàng **Độ cao**
  (Tự động · Phẳng · Nâng, `data-floor-level`) dưới Kiểu và Màu: đặt `brush.floor.lv` null / 0 / 1 (Tự động là mặc
  định, hàng ẩn khi Xoá/Cỏ đang bật). Nét kéo đã nhận `lv` rõ ràng từ trước (`LayoutOps.paintFloor` ghi đúng mức đó),
  nên chip chỉ đặt cọ: trên bãi cỏ trống Nâng cho toà nâng, Phẳng cho toà phẳng, Tự động như cũ. Kéo Nâng cạnh toà
  phẳng (hay ngược lại) ra toà hai mức: luật có sẵn `building.levels` ("Sàn của một toà phải cùng một độ cao") báo ở
  thanh trạng thái, không thêm luật mới. Ô "Nền nâng" của bảng Toà giữ nguyên; lời gợi ý của công cụ Sàn
  (`build.building.hint`) nói thêm "Bấm vào sàn để ghim toà, rồi bật Nền nâng". Chữ ở 7 bảng: `build.floor.level`,
  `.auto` / `.flat` / `.raised` và mô tả (`.tip`) của từng chip. Test `tests/floor-level.test.mjs`.
- **R9 (PO 2026-11-25, làm từ 01/12) — bảng Build phương án B ("anh thao tác rất khó xài"):** PO chọn phương án B cùng
  4 điểm đề xuất. Spec `docs/specs/2026-11-25-build-panel-b-design.md`, kế hoạch
  `docs/plans/2026-11-25-build-panel-b-plan.md`. Bảng có 4 vùng: **đầu** đứng yên (↶ ↷, Huỷ, Xong, A−/A+, ?, »; A−/A+/?
  vào menu ⋮ khi hàng không đủ chỗ), **thanh công cụ dọc** 44 px đứng yên (7 công cụ, rồi trang 👁 Hiển thị và 🏝 Đảo;
  phím 1–7, 8, 9), **phần giữa** đổi theo việc đang làm và cuộn (dòng gợi ý một dòng; kho đồ có cột danh mục dọc, ô tìm
  `/`, lưới 3 cột; thuộc tính món; tuỳ chọn công cụ), **chân** đứng yên (trạng thái nháp, tổng món, giới hạn của danh mục,
  "N vấn đề" mở danh sách; dòng từ chối đỏ hiện 4 giây). Xoá là ô kiểu đầu tiên ("Cỏ ✕", tường "Xoá ✕"), Alt + kéo vẫn
  xoá. Công cụ Chọn bấm vào đường lát thì chọn cả đoạn liền cùng kiểu: đổi kiểu hoặc "Xoá đoạn này", một lần Undo.
  Thu gọn còn Xong, ↶, ↷, 7 công cụ, «. Task 1 `f6fea36` (+ `7ddbb42` phím mở menu ⋮), Task 2 `0fbdd3b`, Task 3
  `cd78ce5`, Task 4 `2016468`, Task 5 dọn 27 mục review, soát trên trình duyệt (7 ngôn ngữ × 4 cỡ ở 1440×900 và
  1024×768, 1024×600, tablet 768×1024 cảm ứng) và tài liệu. PO thêm 01/12: panel luôn cao bằng sân khấu (đầu, chân
  ghim; phần giữa lấp chỗ còn lại và cuộn bên trong), tên danh mục chỉ xuống dòng ở dấu cách (cột 76 px, từ không vừa
  thì nhãn nhỏ xuống 10 px; tiếng Thái ngắt từ như trình duyệt, tiếng Hàn keep-all). Test `tests/panel-b-*.test.mjs`.
- **PO quyết sau (không chặn):** người đứng dồn quanh bến trên
  đảo trống (bán kính 6 ô); chỗ gọi điện thứ 4 của sofa cách 8 hàng; túi cỏ 63 ô chó không tới ở town('l').

## Đẩy sang giai đoạn sau

- **GĐ6 Hub + MCP:** brainstorm và thiết kế mới với PO trước mọi kế hoạch (sổ GĐ4a: không viết kế hoạch GĐ6 từ spec cũ). Các dòng
  đã gom: D21; đảo người khác với layout riêng trong toàn cảnh (US-L13).
- **Sau:** cầu tàu cố định (Q2 phương án khác), mây trong cửa sổ cắt theo khung kính (Q20), toilet lật/đứng tự do, tường cong, nhiều
  tầng, hồ/núi xoay, điện thoại (R§9).
