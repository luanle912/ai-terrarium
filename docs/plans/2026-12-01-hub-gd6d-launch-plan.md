# Hub GĐ6d: mở công khai — phần còn lại

> Plan này đã được cắt ngày 06/12/2026, chỉ còn việc chưa làm. Phần đã xong (trang chính sách và điều khoản, chạy tạm
> bằng Docker trên kham-server, sao lưu trong container, rà bảo mật nội bộ) ghi ở `docs/history.md#gd6d`. Bản đầy đủ
> ban đầu: `git show ea0c990:docs/plans/2026-12-01-hub-gd6d-launch-plan.md`. Danh sách đánh dấu: `docs/roadmap.md`.

**Mục tiêu:** hub có sao lưu ngoài máy đã diễn tập khôi phục, có giám sát và cảnh báo, đã qua thử tải xuyên tunnel và
kiểm thử xâm nhập, rồi mở cho mọi người đăng ký.

**Hiện trạng:** hub chạy tạm trên kham-server (`terrarium.chanhkiet.site`): Cloudflare Tunnel → Caddy → container
(`Dockerfile`, `deploy/compose.yml`, `make deploy`; cách làm ở `deploy/README.md`, "Docker on kham-server"). Thiết kế
gốc là một VPS Ubuntu 24.04 với systemd (`deploy/hub.service`, `deploy/hub-backup.*`, `docs/hub-setup.md` mục 10);
cả hai đường vẫn được tài liệu hoá. Màn đồng ý Google OAuth ở chế độ **Testing** (chỉ người được mời): PO chốt 06/12
đây là cổng chặn bot trong lúc chạy tạm.

**Spec:** `docs/specs/2026-11-23-hub-gd6-system-design.md` mục D và E; `docs/specs/2026-11-23-hub-gd6-requirements.md`
(FR-L2, NFR-P1, NFR-R1, R2, R3, NFR-O1, SEC-14–18; US-20, US-21).

**Ai làm:** bước có nhãn **[PO]** cần anh PO hoặc người vận hành tự làm (tạo tài khoản, trả tiền, giữ khoá, duyệt).
Agent chuẩn bị lệnh, file và danh sách kiểm; agent **không** tự tạo tài khoản, không giữ khoá riêng, không ssh hay đổi
máy chủ khi PO chưa cho.

## Global Constraints

- Không bí mật nào nằm trong repo, log hay bản sao lưu: `GOOGLE_CLIENT_SECRET`, `HUB_SECRET_KEY`, `HUB_METRICS_TOKEN`,
  khoá riêng `age`, token tunnel.
- Máy chủ không mở cổng vào nào ra Internet; container chỉ publish cổng trên loopback.
- Thử tải và diễn tập khôi phục không chạy trên máy chủ thật.
- Mọi thay đổi cấu hình máy chủ được ghi trong `deploy/README.md` dưới dạng lệnh chạy lại được.
- Mở đăng ký công khai là bước cuối, chỉ sau khi mọi cổng của plan này đạt và anh PO nói mở.
- Luật chung của GĐ6: `docs/history.md`, mục "Luật chung còn hiệu lực".

## Review Focus

1. **Khôi phục khi máy chủ mất hẳn** (không còn SSH, không còn đĩa): làm theo `deploy/README.md` trên máy trắng mà
   không cần hỏi ai. Kiểm ở Task B.
2. **Người vận hành làm sai một bước** (triển khai bản lỗi, sửa nhầm `.env`, nâng cloudflared lên bản giới hạn luồng):
   có bước lùi ghi sẵn và thử được.
3. **Tải thật qua tunnel khác tải trên máy làm việc** (đệm của tunnel, giới hạn luồng, độ trễ). Kiểm ở Task C.
4. **Người dùng thật làm điều không ai test** (tên đảo phản cảm, hàng loạt tài khoản, máy gửi liên tục): admin có công
   cụ, có cảnh báo, có cổng chặn bot. Kiểm ở Task D, E.
5. **Bí mật lộ qua đường phụ** (log Cloudflare, journal, lịch sử shell, bản sao lưu). Kiểm ở Task A, F.

---

### Task A: Sao lưu ngoài máy

Đã có: bản sao trong container mỗi giờ và ngay sau xoá, thu hồi, khoá (`deploy/kham/terrarium-backup.*`), bản trước
mỗi deploy, app-backup 03:00 của máy chủ. Chưa có: bản sao rời khỏi đĩa của kham-server.

- [ ] **[PO]** Tạo bucket R2 với hai tiền tố `hourly/` (vòng đời 3 ngày) và `daily/` (30 ngày); khoá API **chỉ ghi**;
  cặp khoá `age` trên máy người vận hành, chỉ đưa khoá công khai lên máy chủ, khoá riêng vào trình quản lý mật khẩu.
- [ ] Nối bản sao của container vào `zstd` → `age -r` → `rclone copyto` (như `deploy/hub-backup.service` làm trên VPS),
  chạm dấu `HUB_BACKUP_MARK` sau khi lên R2.
- [ ] Sửa thời hạn sao lưu trong `hub/strings.js` và `docs/policy/privacy-vi.md` cho khớp (`tests/hub-policy.test.mjs`).
- [ ] **Tiêu chí đạt:** sau một giờ có object trong `hourly/`; giải mã được và `PRAGMA integrity_check` trả `ok`; khoá
  của máy chủ không đọc hay xoá được object; thu hồi một máy làm xuất hiện bản sao mới trong 2 phút; bản giải mã không
  chứa `HUB_SECRET_KEY` hay bí mật OAuth.

### Task B: Diễn tập khôi phục

- [ ] Trên một máy trắng (VPS thuê theo giờ hoặc máy ảo), chỉ dùng `deploy/README.md`, bản sao lưu mới nhất, `.env` và
  khoá riêng `age`: dựng lại hub, làm đúng trình tự khôi phục (kể cả `DELETE FROM sessions`).
- [ ] **Tiêu chí đạt:** tới lúc đăng nhập được dưới 2 giờ (NFR-R2); đảo, layout, máy đã ghép còn nguyên; máy đã ghép
  gửi lại được mà không ghép lại; phiên trình duyệt cũ phải đăng nhập lại; máy đã thu hồi trước bản sao vẫn bị từ chối.
- [ ] Ghi thời gian từng bước và mọi chỗ tài liệu thiếu vào `deploy/README.md`; huỷ máy thử.

### Task C: Thử tải xuyên tunnel

Đã đo trên loopback và trong container (`tools/README.md`, "Hub load test", "Hub in Docker"), chưa qua tunnel.

- [ ] Một máy chạy hub + cloudflared đúng phiên bản sẽ dùng (hostname tạm), một máy chạy `tools/hub-load.mjs`.
- [ ] 1000 đảo, 2500 luồng xem, 30% đảo bận, 10 phút, **qua hostname của tunnel**.
- [ ] **Tiêu chí đạt (NFR-P1):** không luồng nào bị cắt ngoài ý muốn; p99 độ trễ gói → khung dưới 2 giây; p99 vòng sự
  kiện dưới 100 ms; RSS hub dưới 400 MB; không 502 hay 524; đủ 2500 luồng đồng thời.
- [ ] Khởi động lại hub giữa bài thử: trong 30 giây mọi luồng nối lại.
- [ ] Quá tải 3000 gói mỗi giây trong 60 giây: hub trả 429 cho phần vượt, người xem vẫn nhận khung (NFR-R3).
- [ ] Ghi số đo và phiên bản cloudflared vào `tools/README.md`. Không đạt thì dừng, báo PO kèm số đo; không tự nới ngưỡng.

### Task D: Giám sát và cảnh báo

Đã có: `/healthz`, `/version`, `/metrics` (`hub/health.js`), healthcheck của Docker, kiểm sức khoẻ và tin ntfy lúc
deploy. Chưa có: kiểm từ ngoài và cảnh báo.

- [ ] **[PO]** Tài khoản dịch vụ kiểm uptime và dịch vụ kiểm "việc định kỳ còn chạy".
- [ ] Kiểm `GET /healthz` mỗi 3–5 phút, báo sau 2 lần hỏng; báo khi sao lưu im lặng quá 2 giờ; cảnh báo theo
  `/metrics` (ngưỡng ở `docs/hub-setup.md` mục 9). Ghi cấu hình và việc cần làm cho từng cảnh báo vào `deploy/README.md`.
- [ ] **Tiêu chí đạt:** dừng hub → có cảnh báo trong 10 phút; tắt sao lưu → có cảnh báo trong 2 giờ 15 phút.

### Task E: Cổng chặn bot đăng ký

Rà bảo mật ngày 06/12 (H2): với `HUB_ALLOWED_DOMAINS=*`, bot có thể tạo tài khoản lấp đầy đảo và luồng. Hiện chặn
bằng chế độ Testing của Google OAuth.

- [ ] **[PO]** Chọn cách chặn ở mức code (ví dụ Turnstile hoặc mã mời) trước khi đưa màn đồng ý sang Production.
- [ ] Làm, có test, đủ 7 ngôn ngữ.

### Task F: Kiểm thử xâm nhập và rà bí mật

- [ ] Soạn `docs/policy/pentest-scope.md`: phạm vi (hub, connector, cổng chỉ-xem), ngoài phạm vi (Cloudflare, Google,
  DoS lưu lượng lớn), tài khoản thử, 19 yêu cầu SEC và bảng E của bản thiết kế.
- [ ] **[PO]** Mời một người ngoài nhóm kiểm theo phạm vi đó (SEC-18).
- [ ] Tự rà trước: test SEC; quét journal và log container sau một ngày dùng tìm `trd_`, `trv_`, `__Host-tr_sess`, mã
  ghép, query string (SEC-15); log HTTP của Cloudflare không có token hay mã trong URL; lịch sử shell trên máy chủ không
  có bí mật; `npm pack` không chứa `hub/`, `tests/`, `deploy/`.
- [ ] Mỗi phát hiện Critical hoặc Important thành một task sửa có test. **Tiêu chí đạt:** không còn phát hiện Critical
  hay Important đang mở.

### Task G: Mở công khai

- [ ] **[PO]** Google Cloud: màn đồng ý sang "In production", link trang chủ, `/privacy`, `/terms`, tên miền đã xác
  minh; chỉ xin `openid email profile`.
- [ ] Triển khai bản thật với `HUB_ALLOWED_DOMAINS=*`, `HUB_MAX_ISLANDS=1000`; kiểm `/healthz`, đăng nhập bằng tài
  khoản ngoài nhóm, ghép một máy, xem đảo; sao lưu đầu tiên đã lên R2; cảnh báo trỏ vào bản thật; `/admin` 403 với
  người không phải admin.
- [ ] **[PO]** Quyết thời điểm công bố và có phát hành connector lên npm với thẻ `latest` không.
- [ ] Tuần đầu: mỗi ngày đọc `/metrics`, số đăng ký, số chờ, báo cáo mở, cảnh báo; ghi một dòng vào trang trạng thái.

## Cổng của bước 6d

- [ ] Mọi "Tiêu chí đạt" ở Task A–F đã đạt và được ghi lại kèm ngày.
- [ ] US-20 mọi AC (Task A, B). US-21: dựng một hub theo `docs/hub-setup.md` với `HUB_ALLOWED_DOMAINS=example.com`,
  tài khoản ngoài tên miền bị từ chối, connector nối được bằng `--hub`.
- [ ] Anh PO xác nhận mở.

## Ngoài phạm vi

Máy chủ dự phòng, nhiều vùng, tự mở rộng. Ứng dụng di động. Thanh toán.
