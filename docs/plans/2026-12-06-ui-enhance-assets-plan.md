# Kế hoạch triển khai bộ Asset nâng cao UI

**Spec:** `docs/specs/2026-12-06-ui-enhance-assets-design.md`

### Task 1: Tạo `web/decor-enhance.js`
- Vẽ 7 asset (`F.nightstand`, `F.rugSmall`, `F.sideboard`, `F.roomDivider`, `F.wallShelf`, `F.ceilingFan`, `F.fence`) dùng `turn` (2 hướng `front`/`side` hoặc `back`/`left`) và painter's order chuẩn isometric.
- Đăng ký `ItemPaint.register(...)` cho cả 7 ID (`nightstand`, `rug.small`, `sideboard`, `room-divider`, `wall-shelf`, `ceiling-fan`, `fence`).

### Task 2: Đăng ký `OfficeDecor`, `Catalog`, `/assets`
- `web/office-decor.js`: import `./decor-enhance.js` và thêm 7 item vào `ITEMS`.
- `web/catalog-office.js`: thêm 7 definition vào `OFFICE_DEFS` (đúng `layer`, `ground`, `mount`, `rot`, `size`, `mask`, `asset`).
- `web/assets-cat-office.js`: thêm 7 `kitPiece` vào `KIT` với đủ `axes`, `tags`, `uses`, `def`.

### Task 3: Dịch 7 ngôn ngữ & Test
- `web/catalog-names.js`: thêm 7 `catalog.*` keys.
- `web/i18n/{vi,en,ja,ko,zh,es,th}.js`: thêm đủ `assets.item.office.*` và `catalog.*`.
- `tests/catalog-coverage.test.mjs` & `tests/move-kinds.mjs`: cập nhật `NOT_PLACED_TODAY` và `DEFS.kit` / `SHELL_DEFS`.

### Task 4: Nâng cấp `xs` & `s` trong `web/layout-default-sizes.js` và kiểm tra toàn diện
- Thêm các món mới + `floor.word` vào `makeXs()` và `makeS()`.
- Chạy `LayoutSchema.clean` + `LayoutBuild.build` + `LayoutRules.check`.
- Chạy `node --test tests/catalog-coverage.test.mjs tests/move-test.test.mjs tests/assets-registry.test.mjs tests/i18n.test.mjs tests/web-style.test.mjs tests/size-xs.test.mjs`.
