# Hub GĐ6d: mở công khai — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hub chạy thật trên một máy chủ sau Cloudflare, có sao lưu đã diễn tập khôi phục, có giám sát, có chính
sách riêng tư, đã qua thử tải xuyên tunnel và kiểm thử xâm nhập, rồi mở cho mọi người đăng ký.

**Architecture:** Một VPS Ubuntu 24.04 không mở cổng vào; `cloudflared` ghim phiên bản; hub và bản staging là hai
dịch vụ systemd tách người dùng và dữ liệu; sao lưu mã hoá lên kho ngoài máy. Phần lớn plan này là việc vận hành có
tiêu chí đạt, không phải code.

**Tech Stack:** Ubuntu 24.04, Node 24 (ghim), systemd, cloudflared, `age`, `zstd`, `rclone`, Cloudflare R2.

**Spec:** `docs/specs/2026-11-23-hub-gd6-system-design.md` mục D và E; `docs/specs/2026-11-23-hub-gd6-requirements.md`
(FR-L2, NFR-P1, NFR-R1, R2, R3, NFR-O1, SEC-14, 15, 16, 17, 18; US-20, US-21).

**Cần trước:** GĐ6a, 6b, 6c đã qua cổng và đã được anh PO cho push.

**Ai làm:** các bước có nhãn **[PO]** cần anh PO hoặc người vận hành tự làm (tạo tài khoản, trả tiền, giữ khoá,
duyệt pháp lý). Agent chuẩn bị lệnh, file và danh sách kiểm; agent **không** tự tạo tài khoản, không nhập thông tin
thanh toán, không giữ khoá riêng.

## Global Constraints

- Không bí mật nào nằm trong repo, trong log hay trong bản sao lưu: `GOOGLE_CLIENT_SECRET`, `HUB_SECRET_KEY`,
  `HUB_METRICS_TOKEN`, khoá riêng `age`, token tunnel.
- Máy chủ không mở cổng vào nào ra Internet. SSH chỉ qua Tailscale, chỉ bằng khoá, không root.
- Staging không bao giờ chứa dữ liệu thật hay khoá thật.
- Thử tải và diễn tập khôi phục chạy trên VPS thuê theo giờ, không chạy trên máy chủ thật.
- Mọi thay đổi cấu hình máy chủ được ghi trong `deploy/README.md` dưới dạng lệnh chạy lại được.
- Mở đăng ký công khai là bước cuối và chỉ sau khi mọi cổng của plan này đạt và anh PO nói mở.

## Review Focus

1. **Khôi phục khi máy chủ mất hẳn** (không còn SSH, không còn đĩa): làm theo `deploy/README.md` trên máy trắng mà
   không cần hỏi ai. Kiểm ở Task 4.
2. **Người vận hành làm sai một bước** (triển khai bản lỗi, sửa nhầm `hub.env`, nâng cloudflared lên bản giới hạn
   luồng): có bước lùi ghi sẵn và thử được. Kiểm ở Task 2, 5.
3. **Tải thật qua tunnel khác tải trên máy làm việc** (đệm của tunnel, giới hạn luồng, độ trễ): số đo lấy xuyên
   tunnel. Kiểm ở Task 5.
4. **Người dùng thật làm điều không ai test** (tên đảo phản cảm, hàng loạt tài khoản từ một IP, máy gửi liên tục):
   admin có công cụ và có cảnh báo. Kiểm ở Task 6, 7.
5. **Bí mật lộ qua đường phụ** (log của Cloudflare, journal, lịch sử shell, bản sao lưu): quét cụ thể từng nơi. Kiểm
   ở Task 3, 7.

---

### Task 1: Trang chính sách riêng tư và điều khoản

**Files:**
- Modify: `hub/pages.js`, `hub/strings.js`, `hub/server.js` (route `GET /privacy`, `GET /terms`)
- Create: `docs/policy/privacy-vi.md`, `docs/policy/terms-vi.md` (bản gốc để duyệt)
- Test: `tests/hub-pages.test.mjs`

**Interfaces:**
- `/privacy` và `/terms` mở được khi chưa đăng nhập, `Cache-Control: no-cache`, link ở chân mọi trang.
- Nội dung `/privacy` phải có đủ các mục, viết từ bản thiết kế: (1) dữ liệu hub lưu: email Google, tên đảo, layout,
  danh sách máy (tên, hệ điều hành, phiên bản), nhật ký quản trị; (2) dữ liệu rời máy người dùng: đúng bảng trường
  của gói v1; (3) dữ liệu không bao giờ rời máy: prompt, tham số và kết quả tool, đường dẫn, tên project, tên
  model; (4) mật danh project và giới hạn của nó: hub giữ chìa khoá băm, ai lấy được database có thể thử đoán tên
  repo công khai; (5) ai thấy gì: mọi người đã đăng nhập thấy tên đảo, layout, trạng thái agent, nhãn khu; (6) thời
  hạn: phiên 30 ngày, gỡ đảo và tài khoản sau 60 ngày không hoạt động, sao lưu 30 ngày, nhật ký 180 ngày; (7) cách
  xoá tài khoản và cách bật riêng tư; (8) bên thứ ba: Google (đăng nhập), Cloudflare (đường truyền, lưu sao lưu);
  (9) liên hệ.

- [ ] **Step 1:** Viết bản tiếng Việt vào `docs/policy/`. **[PO]** Người chịu trách nhiệm pháp lý của bên vận hành
  duyệt và điền tên pháp nhân, địa chỉ liên hệ. Chưa duyệt thì dừng task ở đây.
- [ ] **Step 2: Test đỏ:** hai trang trả 200 khi chưa đăng nhập; có đủ 9 mục (kiểm theo khoá tiêu đề trong
  `strings.js`); đủ 7 ngôn ngữ; chân trang của `/`, `/me`, `/device` có hai link.
- [ ] **Step 3–4:** đưa nội dung vào `strings.js` (7 ngôn ngữ; bản tiếng Việt là bản gốc, các bản khác ghi "bản dịch;
  bản tiếng Việt có giá trị khi khác nhau") → xanh.
- [ ] **Step 5: Commit** `feat: privacy policy and terms pages in seven languages`

### Task 2: Dựng máy chủ và staging

**Files:**
- Modify: `deploy/README.md`, `deploy/hub.service`
- Create: `deploy/hub-staging.service`, `deploy/cloudflared.md`, `deploy/sysctl.conf`, `deploy/provision.sh`

- [ ] **Step 1: [PO]** Thuê VPS 2 vCPU / 4 GB, Singapore (Vultr hoặc DigitalOcean), Ubuntu 24.04; cài Tailscale; đưa
  khoá SSH công khai của người vận hành.
- [ ] **Step 2:** Viết `deploy/provision.sh` (chạy lại được, không chứa bí mật): tạo người dùng `terrarium` và
  `terrarium-staging`; cài Node 24 từ tarball chính thức có kiểm SHA-256 vào `/opt/node`; cài `age`, `zstd`,
  `rclone`; cài `cloudflared` đúng phiên bản ghi trong `deploy/cloudflared.md` (≥ 2026.10.7) và giữ gói không tự nâng
  (`apt-mark hold`); `ufw default deny incoming`; `unattended-upgrades`; `deploy/sysctl.conf`
  (`net.core.somaxconn=4096`, `net.core.rmem_max` và `wmem_max` 7500000); journald `SystemMaxUse=500M`,
  `MaxRetentionSec=30day`; tắt đăng nhập SSH bằng mật khẩu và bằng root.
- [ ] **Step 3: [PO]** Tạo hai OAuth client trên Google Cloud (thật và staging), tunnel Cloudflare với hai hostname;
  đặt staging sau Cloudflare Access. Ghi `hub.env` (0600, chủ root) cho mỗi dịch vụ trên máy chủ; cất bản sao
  `hub.env` thật vào trình quản lý mật khẩu.
- [ ] **Step 4:** Cấu hình Cloudflare theo mục D4 của bản thiết kế và ghi từng mục vào `deploy/cloudflared.md`: tắt
  Rocket Loader, Email Obfuscation, Bot Fight Mode; luật bộ nhớ đệm chỉ cho `/web/*`; một luật rate-limit cho
  `/auth/*` và `/api/v1/device/*`.
- [ ] **Step 5:** Triển khai staging theo quy trình ở `deploy/README.md` (thư mục `releases/<bản>`, symlink
  `current`). `hub-staging.service` có `User=terrarium-staging`, `MemoryMax=512M`, cổng 4319, `StateDirectory`
  riêng.
- [ ] **Step 6: Tiêu chí đạt:** từ Internet, `nmap` máy chủ không thấy cổng mở; `https://<staging>/healthz` trả 200
  sau Cloudflare Access; đăng nhập Google trên staging được; `systemd-analyze security hub-staging` cho điểm
  "OK" hoặc tốt hơn; `systemctl restart` làm trang người xem tự nối lại mà không tải lại.
- [ ] **Step 7: Commit** `ops: provisioning script, staging unit and the Cloudflare checklist`

### Task 3: Sao lưu thật

**Files:**
- Modify: `deploy/hub-backup.service`, `deploy/hub-backup.timer`, `deploy/README.md`
- Create: `deploy/hub-backup.path`

- [ ] **Step 1: [PO]** Tạo bucket R2 có hai tiền tố `hourly/` (vòng đời 3 ngày) và `daily/` (vòng đời 30 ngày); tạo
  khoá API **chỉ có quyền ghi** vào bucket đó; tạo cặp khoá `age` trên máy của người vận hành, đưa **khoá công khai**
  lên máy chủ, cất khoá riêng vào trình quản lý mật khẩu.
- [ ] **Step 2:** `hub-backup.service`: `node tools/hub-backup.mjs --db … --out /var/lib/terrarium/backup --mark
  …/backup.ok` → `zstd` → `age -r <khoá công khai>` → `rclone copyto` tới `hourly/hub-<giờ>.sqlite.zst.age` → lúc 03
  giờ thêm bản `daily/` → xoá file tạm → gọi URL "còn sống" của dịch vụ kiểm (Task 6). `hub-backup.timer`:
  `OnCalendar=hourly`. `hub-backup.path`: `PathExists=/var/lib/terrarium/backup-now` → chạy service rồi xoá file.
- [ ] **Step 3: Tiêu chí đạt trên staging:** sau một giờ có một object trong `hourly/`; tải về, giải mã bằng khoá
  riêng trên máy người vận hành, `PRAGMA integrity_check` trả `ok`; dùng khoá API của máy chủ để **xoá** hoặc **đọc**
  một object thì bị từ chối; thu hồi một máy trên staging làm xuất hiện một bản sao lưu mới trong 2 phút; `grep` bản
  sao lưu đã giải mã không thấy `HUB_SECRET_KEY` hay bí mật OAuth.
- [ ] **Step 4: Commit** `ops: encrypted hourly backups with a write-only key`

### Task 4: Diễn tập khôi phục

- [ ] **Step 1:** Thuê một VPS theo giờ. Chỉ dùng `deploy/README.md`, `deploy/provision.sh`, bản sao lưu mới nhất
  của staging, `hub.env` staging và khoá riêng `age`: dựng lại hub.
- [ ] **Step 2:** Làm đúng trình tự khôi phục ở mục D5 của bản thiết kế, kể cả `DELETE FROM sessions`.
- [ ] **Step 3: Tiêu chí đạt:** từ lúc bắt đầu tới lúc đăng nhập được trên máy mới dưới 2 giờ (NFR-R2); đảo, layout
  và máy đã ghép của tài khoản thử còn nguyên; máy đã ghép gửi lại được mà không phải ghép lại; mọi phiên trình duyệt
  cũ phải đăng nhập lại; một máy đã bị thu hồi trước bản sao lưu vẫn bị từ chối.
- [ ] **Step 4:** Ghi thời gian từng bước và mọi chỗ tài liệu thiếu vào `deploy/README.md`; sửa tài liệu; huỷ VPS.
- [ ] **Step 5: Commit** `docs: the restore drill, timed, with the gaps it found closed`

### Task 5: Thử tải xuyên tunnel

- [ ] **Step 1:** Thuê hai VPS theo giờ: một chạy hub + cloudflared đúng phiên bản sẽ dùng (hostname tạm), một chạy
  `tools/hub-load.mjs`.
- [ ] **Step 2:** Chạy 1000 đảo, 2500 luồng xem, 30% đảo bận, 10 phút, **qua hostname của tunnel**.
- [ ] **Step 3: Tiêu chí đạt (NFR-P1):** không luồng nào bị cắt ngoài ý muốn; p99 độ trễ từ gói tới khung dưới 2
  giây; p99 vòng sự kiện dưới 100 ms; RSS hub dưới 400 MB; không có 502 hay 524; số luồng đồng thời đạt đủ 2500 (bắt
  được lỗi giới hạn luồng của cloudflared nếu có).
- [ ] **Step 4:** Khởi động lại hub giữa bài thử: trong 30 giây mọi luồng nối lại; không quá một khung `world` mỗi
  luồng trong 30 giây đầu.
- [ ] **Step 5:** Thử quá tải: 3000 gói mỗi giây trong 60 giây → hub trả 429 cho phần vượt, người xem vẫn nhận khung
  (NFR-R3).
- [ ] **Step 6:** Ghi mọi số đo và phiên bản cloudflared vào `tools/README.md`. Không đạt thì dừng, báo anh PO kèm
  số đo; không tự nới ngưỡng. Huỷ hai VPS.
- [ ] **Step 7: Commit** `docs: load test through the tunnel, the numbers and the cloudflared version`

### Task 6: Giám sát và cảnh báo

**Files:**
- Modify: `deploy/README.md`
- Create: `deploy/monitoring.md`

- [ ] **Step 1: [PO]** Tạo tài khoản dịch vụ kiểm uptime (gói miễn phí) và dịch vụ kiểm "việc định kỳ còn chạy".
- [ ] **Step 2:** Cấu hình và ghi vào `deploy/monitoring.md`: kiểm `GET /healthz` mỗi 3–5 phút, báo sau 2 lần hỏng;
  kiểm "sao lưu còn chạy" báo sau 2 giờ im lặng; một script `deploy/check-metrics.sh` chạy bằng timer mỗi phút đọc
  `/metrics` và gửi cảnh báo khi: p99 vòng sự kiện trên 200 ms trong 5 phút, luồng tụt quá 50% trong 1 phút hoặc
  trên 90% trần, 5xx trên 1% trong 5 phút, đĩa trên 80%, `terrarium_backup_age_seconds` trên 7200.
- [ ] **Step 3: Tiêu chí đạt trên staging:** dừng `hub-staging` → có cảnh báo trong 10 phút; tắt timer sao lưu → có
  cảnh báo trong 2 giờ 15 phút; mỗi cảnh báo ghi rõ việc cần làm và mục tương ứng trong runbook.
- [ ] **Step 4: Commit** `ops: uptime, backup and metrics alerts with what to do for each`

### Task 7: Kiểm thử xâm nhập và rà bí mật

- [ ] **Step 1:** Soạn `docs/policy/pentest-scope.md`: phạm vi (hub staging, connector, trang chỉ-xem), ngoài phạm
  vi (Cloudflare, Google, tấn công từ chối dịch vụ lưu lượng lớn), tài khoản thử, danh sách 19 yêu cầu SEC và các
  mối đe doạ ở mục 11 của bản nháp kiến trúc để người kiểm bám theo.
- [ ] **Step 2: [PO]** Mời một người ngoài nhóm làm kiểm thử trên staging theo phạm vi đó (SEC-18).
- [ ] **Step 3:** Tự rà trước, ghi kết quả vào file phạm vi: chạy toàn bộ test có tên chứa `SEC`/bảo mật; quét
  journal của staging sau một ngày dùng thử tìm `trd_`, `trv_`, `__Host-tr_sess`, mã ghép, dấu `?` trong đường dẫn
  (SEC-15); xem log HTTP của Cloudflare cho hostname staging: không có token hay mã trong URL; `history` của người
  dùng hệ thống trên máy chủ không có bí mật; `npm pack` của connector không chứa file `hub/`, `tests/`, `deploy/`.
- [ ] **Step 4:** Mỗi phát hiện Critical hoặc Important của người kiểm thành một task sửa có test; sửa xong người
  kiểm xác nhận lại. Phát hiện Minor vào danh sách dọn.
- [ ] **Step 5: Tiêu chí đạt:** không còn phát hiện Critical hay Important đang mở.

### Task 8: Mở công khai

- [ ] **Step 1: [PO]** Trên Google Cloud: màn hình đồng ý chuyển sang "In production", điền link trang chủ, chính
  sách riêng tư, điều khoản, tên miền đã xác minh. Chỉ xin `openid email profile`.
- [ ] **Step 2:** Triển khai bản thật theo `deploy/README.md` với `HUB_ALLOWED_DOMAINS=*`, `HUB_MAX_ISLANDS=1000`,
  DB mới. Kiểm `/healthz`, đăng nhập bằng một tài khoản Google ngoài nhóm, ghép một máy, xem đảo.
- [ ] **Step 3:** Chạy danh sách kiểm sau triển khai: sao lưu đầu tiên đã lên R2; cảnh báo đã trỏ vào bản thật;
  `HUB_OWNER_EMAILS` đúng; trang `/admin` mở được với admin và 403 với người khác.
- [ ] **Step 4: [PO]** Anh PO quyết thời điểm công bố và có phát hành connector lên npm bằng thẻ `latest` không.
- [ ] **Step 5:** Tuần đầu: mỗi ngày đọc `/metrics`, số đăng ký, số chờ, báo cáo mở, cảnh báo; ghi một dòng mỗi ngày
  vào trang trạng thái.

## Cổng của bước 6d

- [ ] Mọi "Tiêu chí đạt" ở Task 2–7 đã đạt và được ghi lại kèm ngày.
- [ ] US-20 mọi AC (Task 3, 4). US-21: dựng một hub theo `docs/hub-setup.md` với `HUB_ALLOWED_DOMAINS=example.com`
  trên staging phụ, đăng nhập bằng tài khoản ngoài tên miền bị từ chối, connector nối được bằng `--hub`.
- [ ] Anh PO xác nhận mở.

## Ngoài phạm vi của plan này

Máy chủ dự phòng, nhiều vùng, tự mở rộng. Ứng dụng di động. Thanh toán.
