# Thiết kế mở rộng 44 Asset mới (Văn phòng, Nhà ở, Bếp/Lounge & Sân vườn)

Ngày: 2026-12-06 · Nhánh: `claude/hub-gd6`

## 1. Mục tiêu

Bổ sung 44 asset mới vào hệ thống vẽ thủ tục (`decor-kit.js`, `ItemPaint`, `Catalog`, `/assets`) để đáp ứng đầy đủ nhu cầu xây dựng từ văn phòng công ty, studio nhỏ, nhà ở ấm cúng đến sân vườn & tiểu cảnh ngoài trời.

## 2. Phân nhóm & Quy cách (44 món)

### Nhóm 1 — Văn phòng & Tech Studio (`web/decor-office-pro.js`, 10 món)
- `meeting-table` (`3×2`, `rot: 2`, `height: 22`) — Bàn họp dài kèm 6 ghế & laptop.
- `whiteboard-stand` (`1×1`, `rot: 2`, `height: 36`) — Bảng trắng di động có biểu đồ & sticky notes.
- `printer` (`1×1`, `rot: 2`, `height: 20`) — Máy in văn phòng có khay giấy & đèn LED.
- `server-rack` (`1×1`, `rot: 2`, `height: 44`, `uses: ['light']`, `animated`) — Tủ server kính tối có đèn LED nhấp nháy.
- `filing-cabinet` (`1×1`, `rot: 2`, `height: 32`) — Tủ hồ sơ sắt 3 ngăn kéo.
- `trash-bin` (`1×1`, `rot: 1`, `height: 12`) — Thùng rác văn phòng.
- `coat-rack` (`1×1`, `rot: 1`, `height: 42`) — Cây treo áo gỗ.
- `beanbag` (`1×1`, `rot: 1`, `height: 14`) — Ghế lười cam đất.
- `reception-desk` (`2×1`, `rot: 2`, `height: 26`) — Quầy lễ tân sảnh.
- `wall-tv` (`2×1`, `mount: [24, 48]`, `uses: ['light']`, `animated`) — TV treo tường hiển thị code/dashboard.

### Nhóm 2 — Nhà ở, Phòng ngủ & Giải trí (`web/decor-home.js`, 10 món)
- `bed-double` (`2×2`, `rot: 4`, `height: 24`) — Giường đôi 2 gối + chăn rộng.
- `vanity-table` (`2×1`, `rot: 2`, `height: 30`) — Bàn trang điểm có gương & ghế đôn.
- `tv-stand` (`2×1`, `rot: 2`, `height: 28`, `uses: ['light']`, `animated`) — Kệ tivi + màn hình sáng ban đêm.
- `washing-machine` (`1×1`, `rot: 2`, `height: 22`, `animated`) — Máy giặt cửa ngang lồng quay.
- `dining-table-home` (`2×2`, `rot: 1`, `height: 20`) — Bàn ăn gia đình 4 ghế + bình hoa.
- `shoe-cabinet` (`2×1`, `rot: 2`, `height: 22`) — Tủ giày gỗ đặt cạnh cửa.
- `clothes-rack` (`1×1`, `rot: 2`, `height: 38`) — Sào treo quần áo nhiều màu.
- `fireplace` (`2×1`, `rot: 2`, `height: 36`, `uses: ['light']`, `animated`) — Lò sưởi lửa bập bùng.
- `piano` (`2×1`, `rot: 2`, `height: 28`) — Đàn piano đứng + ghế đôn.
- `aquarium` (`2×1`, `rot: 2`, `height: 28`, `uses: ['light']`, `animated`) — Bể cá cảnh phát sáng & cá bơi.

### Nhóm 3 — Bếp, Cafe & Lounge (`web/decor-lounge-pro.js`, 8 món)
- `stove` (`1×1`, `rot: 2`, `height: 22`, `animated`) — Bếp nấu + nồi bốc hơi nước.
- `toaster-kettle` (`1×1`, `rot: 2`, `height: 16`) — Máy nướng bánh & ấm siêu tốc.
- `pool-table` (`3×2`, `rot: 2`, `height: 20`) — Bàn bi-a nỉ xanh + bi màu.
- `bar-shelf` (`2×1`, `mount: [30, 50]`) — Kệ chai/ly treo tường quầy bar.
- `drink-vending` (`1×1`, `rot: 2`, `height: 44`, `uses: ['light']`, `animated`) — Máy bán nước tự động xanh dương.
- `sofa-l` (`3×2`, `rot: 2`, `height: 18`) — Ghế sofa chữ L phòng khách rộng.
- `water-dispenser-home` (`1×1`, `rot: 2`, `height: 26`) — Bình lọc nước nóng lạnh gia đình.
- `speaker-tower` (`1×1`, `rot: 2`, `height: 30`) — Loa cây đứng.

### Nhóm 4 — Cây cảnh & Sân vườn Ngoài trời (`web/decor-garden.js`, 16 món)
*Cây cảnh (7 món):* `plant-monstera`, `plant-cactus`, `plant-bamboo`, `plant-bonsai` (`ground: 'both'`), `tree-sakura` (`ground: 'grass'`), `tree-palm` (`ground: 'grass'`), `flower-bed` (`2×1`, `ground: 'grass'`).
*Ngoài trời (9 món, `ground: 'grass'`):* `wooden-bridge` (`2×1`), `fountain` (`2×2`, `animated`), `swing` (`2×1`, `animated`), `lounger-umbrella` (`2×1`), `bbq-grill` (`1×1`, `animated`), `mailbox` (`1×1`), `stone-lantern` (`1×1`, `uses: ['light']`), `well` (`1×1`), `bicycle` (`2×1`).

## 3. Ràng buộc kỹ thuật
- Mỗi module `web/*.js` ≤ 700 dòng, mỗi dòng ≤ 120 ký tự (`tests/web-style.test.mjs`).
- Tách phần đăng ký mở rộng sang `web/catalog-office-more.js` và `web/assets-cat-office-more.js` để không vượt ngưỡng 700 dòng.
- Đủ 7 ngôn ngữ trong `web/i18n/*.js`, kiểm tra bằng `tests/i18n.test.mjs`, `tests/assets-registry.test.mjs`, `tests/catalog-coverage.test.mjs`, `tests/move-test.test.mjs`.
