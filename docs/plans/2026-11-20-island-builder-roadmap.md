# Xây Đảo — lộ trình các giai đoạn

**Spec:** `docs/specs/2026-11-20-island-builder-design.md` (thiết kế), `docs/specs/2026-11-20-island-builder-requirements.md`
(yêu cầu, R§n).

Mỗi giai đoạn là một nhánh và một PR riêng, tự nó dùng được, và có **điều kiện xong** đo được. Plan chi tiết từng
task đã có cho GĐ0 và GĐ1 (`2026-11-20-island-builder-gd0-plan.md`, `…-gd1-plan.md`). Plan chi tiết của GĐ2 trở đi
viết khi giai đoạn trước xong, vì tên hàm và hình dạng dữ liệu của chúng do giai đoạn trước chốt; ở đây ghi phạm vi,
danh sách task và điều kiện xong.

| GĐ | Tên | Cỡ | Cần trước | Người dùng thấy gì |
|---|---|---|---|---|
| 0 | Kho đồ và bộ kiểm chứng | L | – | Trang `/assets` hiện vùng chiếm, nền, giới hạn; game không đổi |
| 1a | Cửa ngõ `adopt` | L | 0 | Không gì đổi (giống từng bit) |
| 1b | Layout là dữ liệu | XL | 1a | Không gì đổi (giống từng bit) |
| 2 | Bày đồ | XL | 1b | Nút Xây dựng: thêm, xoá, dời, lật, chọn nhiều, undo; con vật bật tắt |
| 3 | Xây văn phòng | XL | 2 | Lát sàn, xây tường, cửa, bậc thang, khu và project, dời toilet |
| 4a | Ba cỡ đảo | L | 3 | Đổi cỡ đảo; kéo xem đảo lớn; hình nền tự thu |
| 4b | Cảnh lớn | XL | 4a | Hồ, núi, thác đặt được; tuỳ chọn của hồ |
| 5 | Agent trong đảo mới | L | 2 (4b cho phần hồ) | 6 kiểu xuất hiện; đứng làm việc theo nhóm; hoạt động theo đồ |
| sau | Hub | – | 5 | Toàn cảnh vẽ đảo riêng của từng người |

## Ràng buộc chung cho mọi giai đoạn

- Module `web/` ≤ 700 dòng, dòng ≤ 120 ký tự, `npx --yes prettier@3.3.3 --write web` (`tests/web-style.test.mjs`).
  Các file sát trần (`office-agents.js` 692, `office-draw.js` 679, `dog-logic.js` 699, `office-draw-people.js` 683,
  `island-life.js` 691): thêm code thì tách file mới trước.
- Module mới phải vào đồ thị import của `web/main.js` và/hoặc `web/assets-main.js` (`tests/web.mjs moduleGraph`).
- Chữ qua `tr('…')`, đủ 7 ngôn ngữ (vi en ja ko zh es th); `tests/i18n.test.mjs`.
- Các module thuần `layout-*.js`, `build-*.js`, `catalog-*.js` không import `office-scene.js`, React hay DOM: server
  nạp chúng bằng `await import()`.
- Mỗi khung hình: không `shadowBlur`, filter, `getImageData`, gradient hay canvas mới; không cấp phát theo món.
- Không push khi chưa được bảo. Không đụng cổng 4317, `~/.claude-terrarium`, `~/.claude/sessions`. Server thử chạy
  cổng riêng với `HOME` tạm; dừng theo PID. Công cụ dùng `__office.useLayout(doc)`, không ghi file layout thật.
- Cổng hiệu năng ở cuối mỗi giai đoạn: ba lượt xen kẽ gốc/mới bằng `tools/perf-frame.mjs`; mặc định p50 ≤ +10%; từ
  GĐ2 thêm fixture nặng (p50 ≤ 9 ms, p95 ≤ 12 ms). Ghi kết quả vào `tools/README.md` như mọi tính năng trước.
- Cổng hình ảnh: GĐ0–1 `tools/golden.mjs --check` bằng nhau từng bit trên 12 cảnh; từ GĐ2 trong dung sai (spec 4.5).

## GĐ2 — Bày đồ

**Phạm vi:** chế độ Xây dựng cho các món đã qua test dời-thử: nội thất, đồ pantry, cây, bụi, đá, nấm, hoa (lớp
phủ), đèn, ghế đá, chuồng chó, góc hút thuốc. Chưa có: sàn, tường, toilet, cảnh lớn, cỡ đảo.

**Task (thứ tự):**
1. `build-order.js`: nút, quan hệ, Kahn với ưu tiên `z` cũ, `slot`, nới theo bề rộng nhân vật, nhân vật là con của
   nút chủ; test tính chất `tests/build-order.test.mjs`. Vòng vẽ đi theo `built.draw.nodes`; xoá `behind`. So op-log
   với GĐ1: phần tĩnh phải giống hệt, phần nhân vật khác chỗ nào thì liệt kê và duyệt bằng ảnh.
2. Bàn và khu đọc từ `Built`: `colOwners`, `drawSeg`, `zoneAt`, `PropUse` (bảng theo `(id món, prop)`), `DESK_AT`
   theo số bàn thật. Test với 0, 1, 32 bàn và bàn ngoài mọi khu.
3. Đứng làm việc tối giản: `built.places.stand`; `addAgent` không còn trả `null` khi hết bàn.
4. Event là đầu vào của `build`: xoá sửa tại chỗ trong `eventNow`; `layout: null` giữ event như hôm nay; layout của
   người dùng không tự đặt; món event trong kho + thông báo; món event ngoài mùa ẩn và giữ chỗ.
5. `withBuilt` cho `IslandScene`; khoá bộ nhớ ảnh thêm `rev.all`; đảo trong chế độ hub ghim mặc định.
6. `layout-ops.js` (đủ lệnh cho món) và `layout-rules.js` lớp từ chối + dang dở + nhắc; `reach.cut` loang từ điểm
   xuất hiện.
7. Server: `PUT /api/layout`, nháp, `prev`, khoá nhiều tab, `layoutRev` dẫn tới `adopt`; `onBuilt` đối chiếu agent,
   chó, gấu, thú; xếp hàng session tới/đi trong lúc xây.
8. `edit-state.js` (reducer, undo ảnh chụp), `edit-pick.js` (`screenToTile`/`tileToScreen`, bao lồi), test khứ hồi.
9. `edit-overlay.js`: lưới, bóng, ô xanh đỏ, viền chọn, kéo khung.
10. `edit-ui.js`, `edit-inventory.js`, `edit-props.js`: nút Xây dựng, thanh công cụ, kho đồ theo nhóm với hình từ
    `/assets`, bảng thuộc tính (kiểu, màu, lật), dòng trạng thái, phím tắt, Xong/Huỷ, Về mặc định, Xoá trắng.
11. Đặt lên mặt bàn/quầy/kệ (`on`, `slot`); nhân bản; chọn nhiều.
12. Con vật: bảng bật tắt theo loài và số lượng; chó không chuồng ngủ ngoài trời; gấu cần lều.
13. Dán hình cho món đứng yên (đòn bẩy 3) nếu fixture nặng cần.
14. i18n, đo, cập nhật README và CHANGELOG.

**Điều kiện xong:** bày lại văn phòng mặc định rồi Xong: tải lại trang và hình nền đều thấy; dời mọi món đi rồi về
chỗ cũ cho op-log như ban đầu; xoá hết bàn thì agent đứng làm việc, không session nào biến mất; không đặt được món
cắt lối tới bàn/cửa/toilet; mặc định trong dung sai; fixture nặng trong ngân sách.

**Rủi ro:** thứ tự vẽ mới với nhân vật; hai file sát 700 dòng; kéo khung chọn tranh với kéo camera.

## GĐ3 — Xây văn phòng

**Task:**
1. `ShellPaint`: sàn theo toà, mặt nền nâng, mép nền nâng là nút cạnh, tường trên cạnh bất kỳ với góc và nóc; A/B với
   bộ vẽ cũ trên mặc định (`golden --ab shell`), rồi xoá bộ vẽ cũ.
2. Sàn và lối của người dùng vào ảnh nền (`rev.shell`); màu khu và biển tên vẽ đè.
3. Công cụ Sàn (6 kiểu, kéo hình chữ nhật, Alt để xoá, công tắc nền nâng theo toà), công cụ Lối, quét lớp phủ hoa.
4. Công cụ Tường (4 kiểu, vách thấp, kéo theo cạnh), cửa, cửa sổ và đồ treo tường, "Ẩn tường".
5. Bậc thang (cạnh nam/đông), `groundZ` tổng quát, luật `stairs.*`, `door.need`.
6. `build-zones.js` đầy đủ: toà, khu (mép sàn và khe ≤ 2 cạnh là kín), thừa hưởng phần gán khi tường đổi; công cụ
   Khu: gán project, biển tên project.
7. Toilet thành khối dời được với `attach-floor`; góc hút thuốc và chuồng chó dùng `parts` cho thứ tự vẽ.
8. Test dời-thử cho tường và sàn; fixture "bốn toà bốn góc"; đo.

**Điều kiện xong:** từ đảo xoá trắng, xây được bốn toà riêng (có toà hình chữ L) và Xong; agent vào đúng cửa, ngồi
đúng khu theo project; mặc định qua A/B trong dung sai; bộ vẽ vỏ cũ đã xoá.

**Rủi ro:** tái hiện đúng nóc tường và chữ trên sàn; toilet dính pantry; toà lõm (chữ L, chữ U) trong thứ tự vẽ.

## GĐ4a — Ba cỡ đảo

**Task:** `build-land.js` nhận cỡ (vừa = `cx 18.5, cy 7, R 23, K 30.5` hôm nay; nhỏ và lớn nhân `R`, `K` với 0,775
và 1,265, không có phần đất phụ); `FRAME[size]`; hộp thoại đổi cỡ với cảnh báo xoá sạch; bến thuyền theo cỡ;
`kMax`; cắt nút ngoài vùng nhìn; kéo tới hết mép đảo, tự trượt khi kéo món sát mép, mũi tên/WASD; hình nền thu cho
vừa; fixture nặng trên đảo lớn.

**Điều kiện xong:** `tests/island-land.test.mjs` không đổi cho cỡ vừa; mặc định trong dung sai; đảo lớn với fixture
nặng giữ 60 khung hình mỗi giây trên máy PO.

## GĐ4b — Cảnh lớn

**Task:** (1) mọi trường đơn lẻ của hồ thành danh sách theo hồ ở `IslandLife`, đời sống hồ, chỗ uống của chó, điểm
rời đảo, băng của thú — với một hồ, kết quả phải giống hệt; (2) hồ là con dấu mặt nạ: `lake.l` bằng hồ hôm nay,
vẽ `lake.s`; tuỳ chọn vịt, cá, bèo, sen; đình và ghế câu là món; (3) thác là món cạnh bờ; (4) núi thành vật đứng
theo dải mặt nạ, `occluded[]` thay vùng cấm của chó; vẽ `mountain.s`; (5) mở giới hạn 3 hồ, 2 núi; (6) đo.

**Điều kiện xong:** dời hồ và núi mặc định sang chỗ khác rồi Xong; đảo lớn có 3 hồ, 2 núi trong ngân sách; không
hồ thì agent không tắm, không câu.

**Rủi ro:** hạng mục đắt nhất dự án; hình hồ và núi đặt giữa đảo phải đọc được ở mọi phía.

## GĐ5 — Agent trong đảo mới

**Task:** `arrive-logic.js` và 6 kiểu xuất hiện (đi bộ lên bậc thang, thuyền mây, nhảy dù, khinh khí cầu, tia dịch
chuyển, chim lớn thả), thiết lập trong Settings có "ngẫu nhiên"; đứng làm việc theo nhóm 2–4 có dáng cầm laptop và
màu trạng thái; agent con ngồi bàn trống gần cha; xoá các chỗ chơi còn gắn vị trí cứng, mọi hoạt động đi từ `spots`
của món; kiểm tra "cửa gần nhất".

**Điều kiện xong:** đảo không bàn, đảo không hồ, đảo không toà nào đều có agent sống hợp lý; 32 agent + agent con
trong ngân sách.
