# Việc còn mở

Cập nhật 06/12/2026. Những gì đã xong nằm ở [docs/history.md](history.md); luật chung cho mọi việc mới cũng ở đó
(mục "Luật chung còn hiệu lực"). Đánh dấu `[x]` khi xong, rồi chuyển một dòng tóm tắt sang `history.md`.

## Hub GĐ6d: mở công khai

Plan (đã cắt còn phần chưa làm): [docs/plans/2026-12-01-hub-gd6d-launch-plan.md](plans/2026-12-01-hub-gd6d-launch-plan.md).
Hub đang chạy tạm trên kham-server (`terrarium.chanhkiet.site`, Docker, `make deploy`), Google OAuth ở chế độ
**Testing**.

- [ ] Sao lưu ngoài máy, mã hoá (`zstd` + `age` + R2, khoá chỉ ghi). Hiện mọi bản sao nằm trên một đĩa của kham-server.
      **[PO]** tạo bucket R2, khoá API chỉ ghi, cặp khoá `age`.
- [ ] Diễn tập khôi phục trên máy trắng, bấm giờ (mục tiêu dưới 2 giờ, NFR-R2), ghi lại vào `deploy/README.md`.
- [ ] Thử tải xuyên tunnel Cloudflare (1000 đảo, 2500 luồng xem). Đã đo trên loopback và trong container, chưa qua
      tunnel (`tools/README.md`).
- [ ] Giám sát và cảnh báo từ ngoài: `/healthz` mỗi 3–5 phút, tuổi sao lưu, các ngưỡng của `/metrics`
      (`docs/hub-setup.md` mục 9). Hiện mới có healthcheck của Docker và kiểm sức khoẻ lúc deploy.
- [ ] Cổng chặn bot đăng ký ở mức code (rà bảo mật, H2) trước khi đưa màn đồng ý Google sang Production.
- [ ] Kiểm thử xâm nhập bởi người ngoài nhóm (SEC-18) và rà bí mật trong journal, log Cloudflare, lịch sử shell.
- [ ] Cổng 6d: US-20 (sao lưu, khôi phục) và US-21 (dựng một hub theo tên miền công ty theo `docs/hub-setup.md`).
- [ ] **[PO]** Quyết ngày mở công khai và việc phát hành connector lên npm với thẻ `latest`.

## Hub GĐ6e và 6f: connector trên Windows và Linux

- [ ] Chưa bắt đầu. Plan: [docs/plans/2026-12-01-hub-gd6ef-windows-linux-plan.md](plans/2026-12-01-hub-gd6ef-windows-linux-plan.md).

## Xoay 4 hướng

- [ ] **[PO]** Duyệt ảnh golden đã đổi vì xoay 4 hướng, rồi mới ghi lại golden. Theo spec, chỉ `terrain-s` và
      `terrain-l` được phép khác (ghế câu quay đúng hướng); mọi nền khác phải giữ 12/12. Xem
      [history.md#rotation](history.md#rotation).

## Bộ asset mới: giường, tủ quần áo, máy lạnh, quạt đứng, tranh treo tường

- [ ] Đang làm dở, **chưa commit**: spec và plan nằm trong cây làm việc của nhánh `claude/hub-gd6`
      (`docs/specs/2026-12-06-new-assets-design.md`, `docs/plans/2026-12-06-new-assets-plan.md`), trạng thái "chờ
      duyệt mẫu". Phần vẽ, đăng ký `/assets` và chữ 7 ngôn ngữ đã có trong cây làm việc; còn chạy test, kiểm trên
      `/assets` và PO duyệt mẫu.
- [ ] Đảo mặc định cho cỡ Rất nhỏ (`xs`) và Nhỏ (`s`), dùng bộ asset trên: đang làm dở, **chưa commit**
      (`docs/specs/2026-12-06-tiny-small-default-islands-design.md`, `web/layout-default-sizes.js`), "chờ duyệt mẫu".

## Phát hành và nhánh

- [ ] **[PO]** Push và merge nhánh `claude/hub-gd6` vào `main`.
- [ ] **[PO]** Tạo tổ chức `ai-terrarium` trên npmjs.com, bootstrap publish, gắn Trusted Publisher
      ([docs/release.md](release.md) mục 2). Tài liệu cài đặt đang ghim `@ai-terrarium/cli@2.6.0`, bản chưa có trên npm.

## Thử tay và kiểm lại (chưa thấy ghi nhận đã làm)

- [ ] Thử tay connector trên Mac thật (từ 6c): `connect --hub` rồi `launchctl print`; kill tiến trình nền thì job tự
      sống lại trong ~10 giây; đăng xuất/đăng nhập macOS; mở thêm session không sinh server thứ hai; Claude và Codex
      cùng repo về cùng một khu; `private` rồi `disconnect` đưa trang local về; đo NFR-P5 khi rảnh (< 1% CPU,
      < 80 MB); hình nền ở chế độ Hub hiện đảo của mình; cổng chỉ-xem từ chối mọi API điều khiển; chuỗi hình nền →
      `/open` → cookie trong WKWebView.
- [ ] Người bản ngữ đọc lại chữ ja, ko, zh, es, th (từ 6a).
- [ ] Đo lại golden hub-heavy trên máy yên tĩnh: p50 9,0–9,5 ms khi máy tải nặng, sát ngân sách 9 ms (từ 6b).
- [ ] **[PO]** Xác nhận hai điểm còn treo từ 6a: tiếng Thái hiện năm Phật lịch; cảnh báo "Máy mới" hiện 24 giờ.

## Bảng Build: phần còn lại của đề xuất UX (07/12)

Đã làm: [history.md#build-ux](history.md#build-ux). Còn lại:

- [ ] Món gần đây / ghim món hay dùng (chip "Gần đây" ở đầu kho đồ).
- [ ] Tooltip khi rê chuột trên đảo: tên món, số lượng, gợi ý bấm để chọn.
- [ ] Gom lại 9 nút ở đầu bảng (A-, A+, ?, » vào một menu).
- [ ] Dọn cảnh báo sẵn có của đảo mặc định: Rất nhỏ (`warn.noSmoking`), Nhỏ (bảng trắng `warn.unreached`).
- [ ] Người bản ngữ đọc lại tên kệ, từ khoá và chữ onboarding ở ja, ko, zh, es, th.
