# Bảng Build phương án B: kế hoạch

> **Cho agent làm:** dùng superpowers:subagent-driven-development. Các bước có ô `- [ ]`.

**Mục tiêu:** bảng Build có đầu, thanh công cụ dọc và chân đứng yên; phần giữa đổi theo việc đang làm; kho đồ có cột danh mục
dọc và ô tìm; xoá là một ô kiểu; công cụ Select chọn được đường.

**Kiến trúc:** giữ EditPanel.panel(host) làm gốc và giữ cơ chế render key. Tách khung, thanh dọc và các trang thành module mới.
Trạng thái trang của panel là `host.buildPage`, nhận một trong các giá trị null, 'view', 'island' hoặc 'issues'; nó không nằm
trong EditState và không có trong Undo.

**Công nghệ:** React qua h() (web/office-scene.js), tr() (web/i18n.js), node --test, tools/golden.mjs.

**Spec:** docs/specs/2026-11-25-build-panel-b-design.md

## Ràng buộc chung

- Đảo mặc định bit-exact. Golden: `scratchpad/golden-all.sh` cho 6 × 12/12, không bao giờ chạy cùng lúc với suite.
- Panel không render mỗi khung hình. Mọi trạng thái mới phải vào render key (web/office-build-ui.js buildUi), nếu không panel
  sẽ không vẽ lại.
- 7 bảng chữ, khoá `build.*`. Test i18n đọc các khoá `tr('…')` dạng chữ cố định.
- Module ≤ 700 dòng, dòng ≤ 120 ký tự. Không dùng prettier trên tests/.
- Vùng bấm ≥ 36px khi any-pointer: coarse. Giữ A−/A+ và `--build-ui`.
- Commit kết thúc bằng `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Cần soát kỹ (không có task nào tự kiểm)

1. Đổi ngôn ngữ khi đang mở trang 🏝 hoặc đang có chữ trong ô tìm: trang và chữ phải giữ nguyên, panel vẽ lại đúng.
2. Gõ trong ô tìm: các phím tắt Build (V, F, R, Delete, số…) không được chạy. Đã có EditPanel.textEntry, phải dùng nó.
3. Thu gọn panel khi đang chọn món hoặc đang ở trang 🏝, rồi mở lại: về đúng chỗ cũ.
4. Màn thấp (1024×600, D15): đầu và chân vẫn thấy, phần giữa cuộn, Done không bao giờ khuất.
5. Undo sau khi "Xoá đoạn này" một đoạn đường: đoạn hiện lại và vẫn đang được chọn hoặc bỏ chọn sạch, không lỗi.

---

### Task 1: Khung, thanh công cụ dọc, chân, các trang 👁 và 🏝

**Files:**
- Tạo: web/edit-panel-frame.js (khung, chân), web/edit-rail.js (thanh dọc, dải thu gọn), web/edit-pages.js (trang
  Hiển thị, Đảo, Vấn đề)
- Sửa: web/edit-panel.js (gốc gọi khung; chuyển view, animals, island, status, counts, openList sang các module mới),
  web/edit-shell-ui.js (bỏ hàng công cụ ngang, bỏ "Hide walls" khỏi tuỳ chọn), web/office-build-ui.js (render key gồm
  buildPage), web/styles.css, 7 bảng i18n
- Test: tests/panel-b-frame.test.mjs (mới); sửa tests/edit-panel.test.mjs và tests/fw4-panel.test.mjs cho cấu trúc mới

**Giao diện:**
- Cung cấp:
  - `EditPanel.page(host)`: trả về null, 'view', 'island' hoặc 'issues'.
  - `EditPanel.openPage(host, p)`: bấm lại cùng trang thì đóng nó.
  - Các vùng có `data-panel` lần lượt là 'head', 'rail', 'middle', 'foot'. Nút thanh dọc có `data-action` là tên công cụ như
    hiện nay, cộng 'page-view' và 'page-island'. Chân có `data-action="issues"`.

- [ ] Test hỏng trước (panel-b-frame):
  - panel có đúng 4 vùng, theo thứ tự head, rail, middle, foot;
  - đổi công cụ thì head, rail và foot vẫn là cùng các phần tử (cùng `data-action` và cùng thứ tự);
  - thanh dọc có 7 công cụ cộng 2 nút trang, mỗi nút có `aria-label` và `title` chứa phím tắt;
  - bấm page-island thì phần giữa có 4 nút cỡ đảo, phần động vật, Khôi phục, Về mặc định và Xoá hết; bấm lại thì về trang
    công cụ;
  - page-view có Ẩn tường, Lưới, Auto, Ngày và Đêm, và "Hide walls" không còn trong tuỳ chọn công cụ;
  - chân có trạng thái nháp, tổng món và "N vấn đề" khi có vấn đề; bấm vào thì trang là 'issues' và danh sách chọn được món;
  - thu gọn còn Done, Undo, 7 công cụ và nút mở; bấm Floor khi đang gọn thì panel mở lại.
- [ ] Làm cho test qua; các test panel cũ được viết lại theo cấu trúc mới, phần kiểm tra hành vi giữ nguyên.
- [ ] Chạy cả suite, rồi golden riêng.
- [ ] Commit.

### Task 2: Kho đồ có cột danh mục dọc và ô tìm

**Files:** sửa web/edit-inventory.js (tách phần lọc ra nếu module vượt 700 dòng), web/edit-keys.js (`/`, Tab trong cột
danh mục), 7 bảng i18n. Test: tests/panel-b-inventory.test.mjs (mới).

**Giao diện:** `EditInventory.search(host, text)`. Chữ tìm nằm ở `host.buildFind` và có trong render key.

- [ ] Test hỏng trước:
  - cột danh mục dọc có đủ các danh mục hiện nay theo đúng thứ tự, Event chỉ hiện khi có;
  - lưới có 3 cột;
  - tìm "cay" (không dấu) bằng tiếng Việt ra mọi món có "cây" ở mọi danh mục;
  - đang gõ trong ô tìm thì phím V và Delete không đổi công cụ hay xoá món;
  - `/` đưa focus vào ô tìm, Esc xoá chữ;
  - thẻ hết lượt có `aria-disabled` và mờ đi;
  - ở cỡ 1, sân khấu cao 800px, đo được ≥ 4 hàng thẻ thấy trong phần giữa (đo bằng layout trên trình duyệt ở Task 5, còn
    unit test kiểm số cột).
- [ ] Làm, chạy suite, commit.

### Task 3: Trang của từng công cụ, xoá là một ô kiểu

**Files:** sửa web/edit-shell-ui.js (floorRows, pathRows, coverRows, wall rows), web/edit-shell-panels.js (khung toà nằm
trong trang Floor), web/edit-props.js (nút "← Kho đồ"), 7 bảng i18n. Test: tests/panel-b-tools.test.mjs (mới), sửa
tests/floor-level.test.mjs nếu cấu trúc đổi.

- [ ] Test hỏng trước:
  - mỗi công cụ có đúng một dòng gợi ý (data-panel 'hint');
  - Path, Flowers và Wall không còn nút Erase riêng;
  - ô đầu hàng kiểu là "Cỏ ✕" (Wall là "Xoá ✕"), bấm vào thì `erase` bật, bấm một kiểu khác thì tắt;
  - Alt + kéo vẫn xoá;
  - trang Floor có Kiểu, Màu, Độ cao và khung toà đang ghim;
  - trang Path có dòng "N đoạn đường · M ô" đúng số;
  - đang chọn món thì có nút "← Kho đồ", bấm vào thì bỏ chọn và hiện lại kho đồ.
- [ ] Làm, chạy suite, commit.

### Task 4: Công cụ Select chọn được đường

**Files:** sửa web/edit-pick.js (chọn ô đường khi không có món), web/edit-state.js (lựa chọn kiểu `{ path: cells }`),
web/edit-overlay.js (viền đoạn chọn), một module trang thuộc tính đường (mới hoặc trong edit-props), web/layout-ops-shell.js
nếu cần một thao tác đổi kiểu một tập ô, 7 bảng i18n. Test: tests/panel-b-path-select.test.mjs (mới).

- [ ] Test hỏng trước:
  - bấm Select vào một ô đường thì chọn đúng các ô cùng kiểu nối nhau theo 4 hướng;
  - "Xoá đoạn này" bỏ các ô đó khỏi `doc.paths`, Undo trả lại y nguyên;
  - "Đổi kiểu → Sỏi" đổi đúng các ô đó;
  - Delete xoá, Esc bỏ chọn;
  - bấm vào ô có món thì vẫn chọn món như cũ;
  - viền đoạn chọn được vẽ (overlay có đường viền), và không cấp phát mỗi khung (dùng lại mảng).
- [ ] Làm, chạy suite, commit.

### Task 5: Kiểm tra trên trình duyệt, chữ vừa khung, tài liệu

**Files:** tests/text-fit.test.mjs (các khoá mới), README (mục Build), docs/plans/2026-11-24-island-builder-gd5-plan.md
(ghi R9 = phương án B).

- [ ] Kiểm tra trên trình duyệt, với server riêng (HOME tạm, không dùng cổng 4317):
  - 7 ngôn ngữ × 4 cỡ ở 1440×900 và 1024×768: không tràn, không cắt chữ, Done luôn thấy; chụp vi, en, th ở cỡ 1 và 1.5;
  - 1024×600: đầu và chân vẫn thấy, phần giữa cuộn;
  - tablet dọc 768×1024 có cảm ứng: vùng bấm ≥ 36px; panel mở vẫn để ≥ 40% bề ngang đảo; thu gọn và mở lại được;
  - đi qua 5 mục "Cần soát kỹ" ở đầu plan.
- [ ] Đo hiệu năng bằng perf-frame mặc định khi đang ở Build trước và sau: p50 không tệ hơn.
- [ ] Golden 6 × 12/12.
- [ ] Cập nhật README và plan GĐ5. Commit.
