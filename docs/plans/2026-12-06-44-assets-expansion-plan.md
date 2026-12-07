# Kế hoạch triển khai 44 Asset mới

**Spec:** `docs/specs/2026-12-06-44-assets-expansion-design.md`

### Task 1: Viết 4 module vẽ & đăng ký `ItemPaint`
- `web/decor-office-pro.js` (10 món văn phòng)
- `web/decor-home.js` (10 món nhà ở)
- `web/decor-lounge-pro.js` (8 món bếp/lounge)
- `web/decor-garden.js` (16 món cây cảnh & sân vườn)

### Task 2: Đăng ký `OfficeDecor`, `Catalog`, `/assets`
- `web/office-decor.js`: import 4 module mới + thêm 44 entry vào `ITEMS`.
- `web/catalog-office-more.js` + `web/catalog-office.js`: đăng ký 44 definition vào `OFFICE_DEFS`.
- `web/assets-cat-office-more.js` + `web/assets-cat-office.js`: đăng ký 44 entry vào `KIT`.

### Task 3: Dịch 7 ngôn ngữ & Cập nhật Test
- `web/catalog-names.js` + `web/i18n/{vi,en,ja,ko,zh,es,th}.js`: thêm 88 khoá dịch (`assets.item.office.*` + `catalog.*`).
- `tests/catalog-coverage.test.mjs` & `tests/move-kinds.mjs`: cập nhật danh sách item mới.

### Task 4: Kiểm tra toàn diện
- Chạy `node --test tests/catalog-coverage.test.mjs tests/move-test.test.mjs tests/assets-registry.test.mjs tests/i18n.test.mjs tests/web-style.test.mjs`.
