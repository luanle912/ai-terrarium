# Kế hoạch triển khai bộ asset mới

**Spec:** `docs/specs/2026-12-06-new-assets-design.md`

**Ràng buộc chung:**
- Module `web/` ≤ 700 dòng, mỗi dòng ≤ 120 ký tự; chạy `npx --yes prettier@3.3.3 --write web` và `node --test tests/web-style.test.mjs`.
- Đủ 7 ngôn ngữ trong `web/i18n/*.js`; chạy `node --test tests/i18n.test.mjs`.
- Chạy `node --test tests/assets-registry.test.mjs` và `node --test tests/assets-logic.test.mjs`.

---

### Task 1: Thêm hàm vẽ nội thất sàn (`bedSingle`, `bedBunk`, `wardrobe`, `standingFan`)
- **File:** `web/decor-furniture.js` (hiện 404 dòng — đủ chỗ thêm ~200 dòng, nếu sát 700 thì tách `web/decor-bedroom.js` và import từ `web/office-decor.js`).
- **Chi tiết:**
  - `F.bedSingle(K, t, o)` với `o.tone` (`'sage' | 'terracotta' | 'navy'`).
  - `F.bedBunk(K, t)`.
  - `F.wardrobe(K, t, o)` với `o.door` (`'closed' | 'open'`).
  - `F.standingFan(K, t, o)` với `o.power` (`'on' | 'off'`).
- **Kiểm tra:** Kiểm tra số dòng không vượt 700.

### Task 2: Thêm hàm vẽ đồ treo tường (`aircon`, `painting`)
- **File:** `web/decor-wall.js` (hiện 210 dòng).
- **Chi tiết:**
  - Export `airconDraw(g, t, o)` (`36 × 14`, `o.power`, `o.night`) và `F.aircon`.
  - Export `paintingDraw(g, style)` (`24 × 22`, 6 style: `'sunset' | 'starry' | 'geometric' | 'botanical' | 'wave' | 'cat'`) và `F.painting`.
- **Kiểm tra:** Export thêm vào `web/office-decor.js` nếu cần.

### Task 3: Đăng ký vào `OfficeDecor.ITEMS` và danh mục `/assets`
- **Files:** `web/office-decor.js`, `web/assets-cat-office.js`.
- **Chi tiết:**
  - Thêm 6 mục vào `OfficeDecor.ITEMS`: `bedSingle`, `bedBunk`, `wardrobe`, `aircon`, `standingFan`, `painting`.
  - Thêm 6 entry tương ứng vào `KIT` trong `web/assets-cat-office.js` với `catalogueOnly: true`, đầy đủ `axes`, `tags`, `uses`, và reuse options objects (`BED_O`, `WARDROBE_O`, `AC_O`, `FAN_O`, `PAINT_O`).
  - Cập nhật `SOURCES` trong `tests/assets-registry.test.mjs` để kiểm tra đủ 6 kiểu tranh và các trục biến thể.

### Task 4: Chuỗi dịch 7 ngôn ngữ (`web/i18n/*.js`)
- **Files:** `web/i18n/vi.js`, `en.js`, `ja.js`, `ko.js`, `zh.js`, `es.js`, `th.js`.
- **Keys mới:**
  - `assets.item.office.bed-single`, `bed-bunk`, `wardrobe`, `aircon`, `standing-fan`, `painting`
  - `assets.axis.tone`, `assets.tone.sage`, `assets.tone.terracotta`, `assets.tone.navy`
  - `assets.axis.door`, `assets.door.closed`, `assets.door.open`
  - `assets.axis.power`, `assets.power.on`, `assets.power.off`
  - `assets.painting.sunset`, `starry`, `geometric`, `botanical`, `wave`, `cat`

### Task 5: Format & chạy test xác nhận
- Chạy `npx --yes prettier@3.3.3 --write web`.
- Chạy `node --test tests/assets-registry.test.mjs tests/assets-logic.test.mjs tests/i18n.test.mjs tests/web-style.test.mjs`.
- Mở `/assets` kiểm tra trực quan từng item và biến thể.
