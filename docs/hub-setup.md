# Cài đặt hub

Hub là một server Node nhỏ (`hub/server.js`, không cần cài package) cho mọi người đăng nhập bằng Google, ghép máy của
mình rồi xem đảo của nhau. Tài liệu này dành cho ai muốn dựng hub: hub công khai cho mọi tài khoản Google (mục 3), hoặc
hub chỉ cho tài khoản của một công ty (mục 4). Thiết kế đầy đủ ở `docs/specs/2026-11-23-hub-gd6-system-design.md`;
tài liệu này mô tả hub hiện tại (GĐ6, các bước 6a–6c và phần đã xong của 6d): mỗi tài khoản một đảo, tới 1000 đảo,
danh sách chờ khi đầy, trang `/me`, `/admin`, `/build`, `/privacy`, `/terms`, API `/api/v1`. Việc còn mở trước khi mở
công khai: `docs/roadmap.md`.

Yêu cầu: **Node ≥ 22.16** cho hub (dùng `node:sqlite` và `backup()` có sẵn trong Node); máy chủ thật dùng Node 24, ghim
đúng bản. Server local trên máy từng người vẫn chạy được với Node 18 trở lên.

Hub cũ hơn bước 6a dùng schema khác: xem mục 12 trước khi nâng cấp.

## 1. Tạo OAuth client trong Google Cloud

1. Mở **APIs & Services → OAuth consent screen** (Google Auth Platform) trong Google Cloud project của bạn.
2. Chọn kiểu người dùng:
   - **External** cho hub công khai (`HUB_ALLOWED_DOMAINS=*`), rồi **Publish app** ở mục Audience. Hub chỉ xin
     `openid email profile` là các quyền không nhạy cảm, nên không phải chờ Google duyệt mới đăng nhập được; phần duyệt
     branding (logo trên màn hình đồng ý) là tuỳ chọn, logo dùng `assets/logo.png`.
   - **Internal** cho hub của một Google Workspace (`HUB_ALLOWED_DOMAINS` là tên miền đó).
3. Mở **Credentials → Create credentials → OAuth client ID**, loại **Web application**.
4. Thêm **Authorized redirect URI**: `<HUB_PUBLIC_URL>/auth/callback`
   (ví dụ `https://terrarium.example.com/auth/callback`).
5. Lấy `Client ID` và `Client secret` đặt vào `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Chỉ đặt qua biến môi trường
   (trên máy chủ: `/etc/terrarium/hub.env`, mục 10), không ghi vào file trong repo.

Staging dùng OAuth client, khoá, DB và tên miền riêng, không bao giờ chứa dữ liệu thật.

## 2. Biến môi trường của hub

Thiếu hoặc sai biến thì hub từ chối khởi động và in ra **mọi** lỗi một lượt.

| Biến | Bắt buộc | Mặc định | Ý nghĩa |
|---|---|---|---|
| `HUB_PUBLIC_URL` | ✔ | | URL công khai của hub, ví dụ `https://terrarium.example.com`. Phải là `https://`; `http://` chỉ được dùng với localhost |
| `HUB_ALLOWED_DOMAINS` | ✔ | | `*`: hub công khai, mọi tài khoản Google đã xác minh email (mục 3). Hoặc các tên miền email cách nhau bằng dấu phẩy, ví dụ `example.com`: hub theo tên miền (mục 4) |
| `HUB_OWNER_EMAILS` | ✔ | | Email của admin, cách nhau bằng dấu phẩy (mục 6) |
| `HUB_SECRET_KEY` | ✔ (cả khi dev) | | 32 byte ngẫu nhiên mã hoá base64 (`openssl rand -base64 32`). Mã hoá bí mật tài khoản và (hub theo tên miền) refresh token Google khi lưu, và băm dấu khoá theo tài khoản Google. Mất khoá là mất các bí mật đó: cất một bản ngoài máy chủ (mục 10) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | ✔ (trừ khi `HUB_DEV_LOGIN=1`) | | OAuth client ở mục 1 |
| `HUB_PORT` | | `4318` | Cổng hub nghe |
| `HUB_HOST` | | `127.0.0.1` | Địa chỉ hub nghe. Sau Cloudflare Tunnel thì giữ loopback. Khi bật `HUB_DEV_LOGIN` thì bắt buộc là loopback |
| `HUB_DB` | | `./data/hub.sqlite` | File SQLite. Trên máy chủ: `/var/lib/terrarium/hub.sqlite`. Hub ghi file `backup-now` cạnh file này để xin sao lưu sớm (mục 10) |
| `HUB_TRUST_PROXY` | | tắt | `cloudflare` khi đứng sau Cloudflare Tunnel: IP người dùng lấy từ `CF-Connecting-IP`. `1` sau một proxy khác: lấy mục cuối của `X-Forwarded-For`. Không bật khi hub lộ thẳng ra mạng, vì các header này giả được. Giá trị khác `1`/`cloudflare` là lỗi cấu hình |
| `HUB_MAX_ISLANDS` | | `1000` | Số đảo tối đa (1–100000). Đầy thì người mới vào danh sách chờ (mục 5) |
| `HUB_STREAMS_TOTAL` | | `5000` | Số luồng xem (SSE) tối đa của cả hub |
| `HUB_SESSION_DAYS` | | `30` | Hub công khai: phiên hết hạn sau từng ấy ngày không dùng (trượt theo mỗi lần dùng, trần 180 ngày kể từ lúc đăng nhập) |
| `HUB_DEVICE_IDLE_DAYS` | | `60` | Máy không gửi gì từng ấy ngày thì bị thu hồi |
| `HUB_ISLAND_IDLE_DAYS` | | `60` | Đảo và chủ cùng không hoạt động từng ấy ngày thì đảo bị gỡ, kèm cả tài khoản (mục 5) |
| `HUB_MIN_CONNECTOR` | | không | Phiên bản connector tối thiểu, dạng `1.2.3`; máy hỏi `/api/v1/device/me` sẽ thấy con số này |
| `HUB_METRICS_TOKEN` | | tắt | Token Bearer cho `GET /metrics`, ít nhất 32 ký tự (`openssl rand -hex 32`). Để trống thì `/metrics` trả 404 |
| `HUB_BACKUP_MARK` | | không | File mà việc sao lưu chạm vào sau mỗi lần thành công (trên máy chủ: `/var/lib/terrarium/backup-ok`). `/metrics` báo tuổi của nó là `terrarium_backup_age_seconds` |
| `HUB_CONTACT_EMAIL` | | không | Địa chỉ liên hệ của người vận hành, hiện ở `/privacy` và `/terms` (link mailto). Phải là một địa chỉ email thường. Để trống thì hai trang trỏ tới GitHub issues của dự án |
| `HUB_DEV_LOGIN` | | tắt | `1` bật đăng nhập giả, **chỉ để phát triển trên máy local** |

`HUB_DEV_LOGIN=1` bỏ qua Google và cho đăng nhập bằng một đường dẫn tự gõ email (`/auth/dev?email=...`). Hub chỉ cho
bật khi `HUB_PUBLIC_URL` là `http://localhost` hoặc `http://127.0.0.1`, và `HUB_HOST` (nếu đặt) là loopback. Không bao
giờ dùng trên máy chủ thật.

Khi `HUB_PUBLIC_URL` là `https://`, hub gửi `Strict-Transport-Security: max-age=31536000` ở mọi phản hồi và dùng cookie
`__Host-tr_sess` ở chế độ `Secure`.

Chạy thử trên máy local:

```bash
HUB_PUBLIC_URL=http://localhost:4318 HUB_DEV_LOGIN=1 \
HUB_ALLOWED_DOMAINS='*' HUB_OWNER_EMAILS=owner@example.com \
HUB_SECRET_KEY="$(openssl rand -base64 32)" HUB_DB=/tmp/hub-dev/hub.sqlite \
node hub/server.js
```

## 3. Hub công khai (`HUB_ALLOWED_DOMAINS=*`)

- Đăng nhập chỉ xin `openid email profile`, **không** xin quyền offline: hub không giữ refresh token Google nào, nên
  không có màn hình đồng ý thêm và không có kiểm Google hằng giờ.
- Phiên **trượt**: hết hạn sau `HUB_SESSION_DAYS` (30) ngày không dùng, và không bao giờ sống quá 180 ngày kể từ lần đăng
  nhập. Đăng xuất ở `/me` đóng phiên và mọi luồng xem của phiên đó.
- Mỗi IP tạo tối đa 5 tài khoản mới mỗi 24 giờ (đếm trong DB, khởi động lại không làm mới); quá thì trang báo 429.
- Người tự xoá tài khoản phải chờ 7 ngày mới đăng ký lại được bằng cùng tài khoản Google; người bị khoá không đăng ký
  lại được tới khi admin bỏ khoá.

## 4. Hub theo tên miền công ty

`HUB_ALLOWED_DOMAINS=example.com` (một hoặc vài tên miền) giữ cách làm cũ, để người nghỉ việc mất quyền trong 24 giờ:

- `/auth/login` gửi `access_type=offline` và `prompt=select_account`; Google chỉ trả refresh token ở lần đồng ý đầu
  tiên, nên người mới thấy **màn hình đồng ý** một lần (hub chuyển hướng lại một lần với `prompt=consent` nếu thiếu).
  Refresh token được mã hoá bằng `HUB_SECRET_KEY` khi lưu.
- Mỗi giờ hub kiểm những người có lần kiểm gần nhất cũ hơn 24 giờ: đổi refresh token lấy token mới. Google trả
  `invalid_grant` hoặc tài khoản không còn thuộc tên miền thì hub tự khoá với lý do `google_revoked` (thu hồi máy, xoá
  phiên, đóng luồng, ẩn đảo). Lỗi mạng hoặc 5xx thì thử lại lượt sau; lỗi liên tục quá 72 giờ thì ghi cảnh báo vào
  `audit`. Đăng nhập thành công lại thì án `google_revoked` được gỡ.
- Phiên cố định 7 ngày. Người không có refresh token chỉ có phiên 24 giờ, và máy của họ nhận **403 `login_required`**
  khi quá 24 giờ kể từ lần đăng nhập gần nhất; đăng nhập lại là máy gửi tiếp.
- Tự xoá tài khoản hoặc bị khoá thì hub gọi `https://oauth2.googleapis.com/revoke` để huỷ refresh token.
- Đổi `HUB_SECRET_KEY` thì hub không giải mã được refresh token cũ: hub bỏ chúng (ghi `refresh_unreadable` vào `audit`)
  và những người đó về luật 24 giờ cho tới khi đăng nhập lại. Đừng đổi khoá nếu không cần.
- Google giữ tối đa 100 refresh token cho mỗi tài khoản và OAuth client; đăng nhập lại bình thường không chạm giới hạn này.

## 5. Đảo, danh sách chờ và việc dọn hằng giờ

- **Mỗi tài khoản một đảo**, tên lấy ngẫu nhiên từ kho tên (đổi được ở `/me`, 3–24 ký tự, 3 lần mỗi ngày; tên cũ được
  giữ cho chủ 7 ngày). Đảo có tối đa 5 máy và 32 agent.
- **Đầy chỗ.** Khi số đảo cộng số suất đã cấp chạm `HUB_MAX_ISLANDS`, người mới đăng nhập được nhưng vào **cuối danh
  sách chờ** (trang hiện vị trí). Chỗ trống luôn cấp cho người chờ lâu nhất trước: họ nhận một **suất** giữ 14 ngày
  (thông báo `island_granted`), ghé hub trong hạn là có đảo; quá hạn thì suất về cuối hàng. Người mới không chen trước
  người đang chờ.
- **Việc dọn hằng giờ (reaper):** gỡ đảo cùng tài khoản khi cả đảo lẫn chủ không hoạt động `HUB_ISLAND_IDLE_DAYS` (60)
  ngày, hoặc đảo chưa từng ghép máy và chưa từng xây sau 14 ngày (chủ được báo trước 7 ngày ở `/me`; một lần ghé là tính
  lại từ đầu); thu hồi máy không gửi gì `HUB_DEVICE_IDLE_DAYS` (60) ngày; cấp suất cho người chờ; xoá phiên, mã ghép,
  dấu và nhật ký đã hết hạn. Một đảo bị gỡ là chỗ đó đi ngay tới người chờ đầu hàng.
- Gỡ vì không hoạt động không để lại dấu: người đó quay lại là có ngay tài khoản và đảo mới.

## 6. Admin

**Admin** là người có email trong `HUB_OWNER_EMAILS`. Vai trò tính lại ở **mỗi request**: bỏ email khỏi biến môi trường
rồi khởi động lại thì người đó về thành viên thường. Email chỉ cấp quyền admin khi Google bảo đảm nó thuộc tài khoản
đăng nhập, tức là địa chỉ `@gmail.com` hoặc địa chỉ Workspace có claim `hd` trùng tên miền của email (tính từ lần
đăng nhập gần nhất); một tài khoản Google thường dùng email tên miền khác thì không thành admin dù email có trong biến.

Trang `/admin` (không script, form có CSRF) và API `/api/v1/admin/*`:

- **Đảo:** tìm theo tên, ẩn và bỏ ẩn (kèm lý do), đổi sang một tên ngẫu nhiên trong kho, xoá. Xoá đảo giữ tài khoản và
  giữ chỗ cho chủ: lần ghé sau họ nhận đảo mặc định mới (thông báo `island_deleted`).
- **Người dùng:** tìm theo email, khoá và bỏ khoá. Khoá thu hồi mọi máy, xoá phiên, đóng luồng và ẩn đảo; án khoá gắn
  với tài khoản Google nên xoá tài khoản không xoá được án.
- **Báo cáo:** thành viên báo cáo một đảo (tên, bảng chữ, lạm dụng, khác; mỗi người 10 báo cáo mỗi ngày); admin đọc và
  đánh dấu đã xử lý.
- **Nhật ký:** mọi việc của admin, mọi lần thu hồi máy, xoá đảo, xoá tài khoản, khoá đều ghi vào bảng `audit` (không
  kèm email). IP trong nhật ký bị xoá sau 30 ngày, dòng nhật ký sau 180 ngày.

Admin không khoá, ẩn hay xoá được tài khoản hoặc đảo của admin (kể cả của mình).

**Email cấp lại.** Nếu Workspace xoá một tài khoản rồi cấp lại cùng email cho người khác, người mới có `sub` Google mới
nên là một tài khoản mới; nếu email đó vẫn ở `HUB_OWNER_EMAILS` thì người mới là admin. Gỡ email khỏi biến trước khi cấp
lại nếu không muốn vậy.

## 7. Bảo vệ trình duyệt và giới hạn tốc độ

- Các trang do server dựng (`/`, `/device`, `/me`, `/admin`, `/privacy`, `/terms`, trang lỗi) có đủ 7 ngôn ngữ (vi, en,
  ja, ko, zh, es, th): theo cookie `tr_lang` nếu có (chọn ở thanh ngôn ngữ cuối trang, `?lang=xx`, không cần script;
  trang đảo dùng chung cookie này), không thì theo `Accept-Language`. Lệnh `terrarium` và `server.js` trên máy vẫn
  in tiếng Anh.
- Script chỉ lấy từ chính hub (React cũng do hub phục vụ, không còn CDN), CSP `script-src 'self'` kèm Trusted Types,
  `frame-ancestors 'none'`, `Cross-Origin-Opener-Policy: same-origin`. Mọi phản hồi `/api` và `/auth` là `no-store`.
- Mọi route ghi của trình duyệt cần phiên, `Origin` đúng và token CSRF. Route của máy chỉ nhận `Authorization: Bearer`,
  không đọc cookie.
- Giới hạn (token bucket, trả 429 kèm `Retry-After`): đăng nhập 60 lần/giờ mỗi IP; bắt đầu ghép máy 30 lần/giờ mỗi IP;
  máy gửi 50 gói/giây (burst 100) mỗi IP, xét trước khi tra token (nhiều máy chung một NAT), rồi 4 gói/giây (burst 8)
  mỗi máy và 8 gói/giây mỗi đảo; kiểm tên 2 lần/giây; các route còn lại 120 yêu cầu/phút mỗi người (hoặc mỗi IP khi
  chưa đăng nhập; route `/api` trả JSON `rate_limited`). Luồng xem: 5 mỗi người, 20 mỗi IP, `HUB_STREAMS_TOTAL` cả hub.
- Các giới hạn theo IP cần IP thật của người dùng: sau Cloudflare Tunnel phải đặt `HUB_TRUST_PROXY=cloudflare` (mục 8),
  nếu không mọi yêu cầu mang IP của tunnel và giới hạn 50 gói/giây mỗi IP thành giới hạn chung của cả hub.
- Không token, cookie, mã ghép hay query string nào trong log của hub.
- Mỗi dòng log yêu cầu có `c=<12 ký tự hex>`: HMAC của IP người gọi (IPv6 tính theo /64) với một khoá ngẫu nhiên tạo
  lúc hub khởi động, chỉ nằm trong RAM. Các dòng của cùng một người trong một lần chạy có cùng thẻ; không đọc ngược
  ra IP được, và khởi động lại thì thẻ đổi.

## 8. Đứng sau Cloudflare Tunnel

Hub nghe ở `127.0.0.1:4318`, không tự lo HTTPS, máy chủ không mở cổng nào vào. `cloudflared` (ghim bản ≥ 2026.10.7,
tắt tự cập nhật, `LimitNOFILE=70000`) trỏ hostname công khai tới `http://127.0.0.1:4318`; đặt
`HUB_TRUST_PROXY=cloudflare`. **Chỉ** dùng `cloudflare` khi origin chỉ tới được qua tunnel, nếu không ai cũng giả được
`CF-Connecting-IP`. Hệ điều hành: `net.core.somaxconn=4096`.

Cấu hình Cloudflare:

- Tắt **Rocket Loader**, **Email Obfuscation** và **Bot Fight Mode** (chúng chèn script hoặc thách đố connector).
- Không bật Cache Everything; Browser Cache TTL để "Respect Existing Headers". Hub gửi `/web/*` là `private, no-cache`
  kèm ETag (trình duyệt hỏi lại mỗi lần tải, nhận 304), nên bản triển khai mới tới người xem ngay; trang HTML là
  `no-cache` hoặc `no-store`, `/api` và `/auth` là `no-store`.
- Một luật rate-limit (gói miễn phí, theo IP) cho `/auth/*` và `/api/v1/device/*`.
- Luồng SSE (`/api/v1/stream`) trả `Content-Type: text/event-stream`, `Cache-Control: no-store, no-transform` và
  `X-Accel-Buffering: no` để tunnel không dồn đệm; hub ping mỗi 25 giây, dưới hạn đọc 125 giây của Cloudflare.
- Không để mã hay token trong URL: log của Cloudflare giữ cả query string. Trang `/device` không bao giờ đọc mã từ URL.

Một proxy khác (ví dụ Caddy `reverse_proxy 127.0.0.1:4318`) cũng chạy được: đặt `HUB_TRUST_PROXY=1` và cho luồng SSE
đi qua không đệm.

**Khởi động lại êm.** Khi nhận SIGTERM, hub gửi cho mọi luồng `event: restarting` kèm `retry:` ngẫu nhiên 5–20 giây rồi
mới đóng, nên trang người xem tự nối lại sau khi hub lên. Dừng hub bằng `systemctl stop` / `restart`, đừng dùng
`kill -9`. Sau khi hub lên, đảo chưa có máy gửi lại hiện "đang chờ máy" tối đa 90 giây rồi mới chuyển offline.

## 9. Theo dõi: `/healthz` và `/metrics`

- **`GET /healthz`** (hoặc `HEAD`): không cần đăng nhập, trả `200 {ok: true, db: "ok"}` (không lộ số liệu nào), hoặc
  `503` khi không đọc được SQLite. Kiểm từ ngoài mỗi 3–5 phút, báo khi hỏng 2 lần liền.
- **`GET /version`**: `{commit, built}` của bản đang chạy (file `VERSION` do bộ deploy ghi; `{commit: "dev"}` khi
  không có). Bộ deploy dùng nó để chắc bản đang chạy là bản vừa gửi.
- **`GET /metrics`** (Prometheus) chỉ bật khi đặt `HUB_METRICS_TOKEN`; gọi với `Authorization: Bearer <token>`. Không có
  token, email, tên hay id nào trong đó. Số liệu: `terrarium_uptime_seconds`, `terrarium_islands`,
  `terrarium_islands_online`, `terrarium_agents`, `terrarium_waitlist`, `terrarium_signups_total`, `terrarium_streams{kind}`,
  `terrarium_ingest_total{result}`, `terrarium_stream_refused_total{reason}`,
  `terrarium_view_stream_refused_total{reason}`, `terrarium_http_responses_total{class}`,
  `terrarium_requests_without_client_ip_total` (chỉ khi `HUB_TRUST_PROXY=cloudflare`: yêu cầu thiếu `CF-Connecting-IP`
  hợp lệ, trừ `/healthz`, `/version` và `/metrics` từ bất kỳ địa chỉ nào),
  `terrarium_layout_queue`, `terrarium_layout_saves_total{result}`,
  `terrarium_event_loop_lag_ms{q}`, `terrarium_rss_bytes`, `terrarium_open_fds`, `terrarium_backup_age_seconds`.
- Cảnh báo gợi ý: vòng sự kiện p99 trên 200 ms trong 5 phút; luồng xem tụt quá 50% trong 1 phút hoặc trên 90% hạn mức;
  5xx trên 1% trong 5 phút; `absent(terrarium_backup_age_seconds) or terrarium_backup_age_seconds > 7200`; đĩa trên 80%;
  số tài khoản mới mỗi giờ (`increase(terrarium_signups_total[1h])`) cao bất thường;
  `terrarium_requests_without_client_ip_total` tăng (có yêu cầu đi vòng qua Cloudflare, hoặc Caddy làm mất header).
- Thử tải (`tools/hub-load.mjs`) và kết quả đo: `tools/README.md`, mục "Hub load test".

## 10. Triển khai, sao lưu và khôi phục

Có hai cách chạy hub trên máy chủ, cả hai mô tả ở `deploy/README.md`:

- **Docker** (`Dockerfile`, `deploy/compose.yml`, `make deploy`): cách hub đang chạy tạm trên kham-server, mục
  "Docker on kham-server" của `deploy/README.md`. Ở đó sao lưu nằm trong container (`deploy/kham/terrarium-backup.*`);
  bản sao ngoài máy (R2) **chưa** dựng.
- **systemd trên một VPS**, như phần còn lại của mục này: `hub.service` (hub chạy bằng người dùng `terrarium`, dữ
  liệu ở `/var/lib/terrarium`, hộp cát systemd), `hub-backup.service`, `hub-backup.timer` (hằng giờ) và
  `hub-backup.path` (sao lưu sớm).

**Bí mật.** `/etc/terrarium/hub.env` (chủ root, quyền 0600, nạp bằng `EnvironmentFile=`) giữ `HUB_SECRET_KEY`,
`GOOGLE_CLIENT_SECRET`, `HUB_METRICS_TOKEN` và các biến khác. Nó không nằm trong repo và không nằm trong bản sao lưu.
Một bản `hub.env` và khoá riêng `age` phải được **cất ở trình quản lý mật khẩu của người vận hành, ngoài máy chủ**
trước khi mở hub công khai: mất `HUB_SECRET_KEY` là mất mọi bí mật đã mã hoá bằng nó.

**Sao lưu.** `tools/hub-backup.mjs` chạy ở tiến trình riêng:

```bash
node tools/hub-backup.mjs --db /var/lib/terrarium/hub.sqlite --out <thư mục> [--mark <file>]
```

Nó chép DB bằng `backup()` của `node:sqlite` ra `<thư mục>/hub-<giờ UTC>.sqlite` (quyền 0600) trong lúc hub vẫn ghi,
mở bản sao và chạy `PRAGMA integrity_check`, rồi in đường dẫn bản sao. Kiểm không ra `ok` thì thoát mã 1 và xoá bản
sao; thiếu tham số hay không có DB thì thoát mã 2. `--mark` chạm vào file dấu sau một lần thành công. Trên máy chủ,
`hub-backup.service` nối tiếp: `zstd` → `age -r <khoá công khai>` → `rclone copyto` lên Cloudflare R2 (`hourly/`, giữ 3
ngày, và `daily/`, giữ 30 ngày, bằng luật vòng đời của R2) → chạm `/var/lib/terrarium/backup-ok` (`HUB_BACKUP_MARK`)
→ gọi URL "còn sống" nếu có. Khoá R2 trên máy chủ chỉ có quyền ghi, nên máy chủ bị chiếm cũng không đọc hay xoá được
bản sao lưu cũ.

**Sao lưu sớm.** Ngay sau mỗi lần xoá tài khoản, xoá đảo, thu hồi máy hoặc khoá tài khoản, hub ghi file `backup-now`
trong thư mục của `HUB_DB` (trên máy chủ: `/var/lib/terrarium/backup-now`), tối đa mỗi phút một lần; việc thứ hai trong
cùng phút được dồn vào một lần ghi ở cuối phút đó, không bị bỏ. `hub-backup.path` thấy file thì chạy
`hub-backup.service`, và dịch vụ xoá file trước khi chép. Nhờ vậy khôi phục không làm sống lại tài khoản đã xoá hay
token đã thu hồi quá vài phút trước sự cố. Mất dữ liệu tối đa: 1 giờ.

| Việc | Các bước |
|---|---|
| Triển khai | `systemctl start hub-backup` (sao lưu ngay) → lấy tag vào `/opt/terrarium/releases/<bản>` → chạy test → đổi symlink `/opt/terrarium/current` → `systemctl restart hub` → kiểm `/healthz`, số luồng hồi lại, số lỗi |
| Lùi bản | Đổi symlink về bản trước → restart. Nếu bản mới đã đổi schema: khôi phục bản sao lưu trước triển khai |
| Khôi phục | VPS mới → cài Node, cloudflared và các dịch vụ ở `deploy/` → lấy `hub.env` từ trình quản lý mật khẩu đặt vào `/etc/terrarium/hub.env` → tải bản sao lưu mới nhất, giải mã bằng khoá riêng (`age -d -i <khoá> f.zst.age \| zstd -d -o hub.sqlite`), chạy `PRAGMA integrity_check` → đặt file vào `/var/lib/terrarium/hub.sqlite` (chủ `terrarium`, quyền 0600) → **xoá toàn bộ bảng `sessions`** (`sqlite3 hub.sqlite "DELETE FROM sessions;"`: mọi người đăng nhập lại) → khởi động hub → trỏ tunnel sang máy mới → kiểm đăng nhập. Mục tiêu 2 giờ |
| Diễn tập khôi phục | Hằng quý, trên một VPS thuê theo giờ rồi huỷ: làm đúng các bước khôi phục, đăng nhập thử, ghi lại thời gian |
| Đổi bí mật | Sửa `hub.env` → restart → kiểm đăng nhập → cập nhật bản cất trong trình quản lý mật khẩu |
| Sự cố | Bật "Under Attack" hoặc chặn ở biên → đọc journal và bảng `audit` → thu hồi token, đổi bí mật nếu nghi lộ → viết lại diễn biến |

Đọc nhật ký bằng CLI `sqlite3` (`sudo apt install sqlite3`; bước khôi phục cũng dùng nó), 200 dòng mới nhất (hoặc ở
`/admin`):

```bash
sqlite3 /var/lib/terrarium/hub.sqlite \
  "SELECT datetime(at/1000,'unixepoch') AS time, actor_id, action, target, ip FROM audit ORDER BY id DESC LIMIT 200;"
```

## 11. Người dùng nối máy

Trên máy Mac (Node ≥ 18), người dùng nối máy lên hub bằng một lệnh — **luôn ghim đúng phiên bản** (không dùng `@latest`):

```bash
npx @ai-terrarium/cli@2.6.0 connect --hub https://terrarium.example.com
```

Nếu nối vào hub mặc định (`https://terrarium.openlabs.click`) thì bỏ `--hub`. Cũng có thể nối từ trang local
`http://localhost:4317` (⚙ Cài đặt → **Thế giới** → **Tham gia thế giới**; hub riêng thì đặt
`TERRARIUM_HUB=https://terrarium.example.com`).

Những gì `connect` thực hiện theo thứ tự:

1. **Chép bản ổn định vào `~/.claude-terrarium/app/`:** tiến trình nền và hook chạy từ thư mục này, không phụ thuộc bộ
   đệm `npx`. Connector không tự cập nhật — lên bản mới bằng cách chạy lại `connect` với phiên bản mới đã ghim.
2. **Ghép máy (`/api/v1/device/*`):** CLI in mã 8 chữ (dạng `ABCD-EFGH`) và mở `<hub>/device`; người dùng đăng nhập
   (nếu chưa), **gõ mã** rồi bấm **Cho phép**. Trang `/device` không bao giờ nhận mã qua URL; gõ sai 5 lần trong một giờ
   thì ô nhập khoá 1 giờ. Token máy (`trd_…`), token chỉ-xem (`trv_…`) và các bí mật được lưu ở
   `~/.claude-terrarium/config.json` (quyền `0600` trong thư mục `0700`).
3. **Cài hook (có hỏi trước):** liệt kê từng file cấu hình sẽ sửa của các công cụ AI tìm thấy (Claude Code, Codex,
   OpenCode, Gemini CLI) rồi hỏi đồng ý. Từ chối vẫn nối máy bình thường — agent khi đó lấy từ transcript/rollout.
4. **Xuất layout local một lần (nếu có):** nếu `~/.claude-terrarium/island-layout.json` chứa bố cục đảo tuỳ chỉnh, CLI
   chép một lần sang `~/Downloads/terrarium-layout.json` (không bao giờ ghi đè file sẵn có) để người dùng tự nhập tại
   `<hub>/build`. Ở chế độ hub, file layout local không còn được đọc để vẽ hay ghi.
5. **Cài LaunchAgent duy nhất (macOS):** tạo và nạp `~/Library/LaunchAgents/click.openlabs.terrarium.plist` (`RunAtLoad`,
   `KeepAlive`, log tại `~/Library/Logs/Terrarium/`). Một tiến trình nền duy nhất chạy từ `~/.claude-terrarium/app/server.js`.
6. **Cổng chỉ-xem cho hình nền:** tiến trình nền mở cổng chỉ-xem nội bộ `127.0.0.1:<viewPort>` và ghi URL vào
   `~/.claude-terrarium/view-url` (quyền `0600`), chuyển tiếp luồng đảo của chính chủ từ hub bằng token chỉ-xem mà không
   lộ token cho trình duyệt hay WebView. App hình nền `LiveWallpaper` tự đọc file này để hiển thị đảo hub. Trang
   `http://localhost:4317/` chuyển sang trang dẫn đường trỏ tới `<hub>/i/<islandId>`.

Kiểm tra, tạm ẩn, ngắt nối và gỡ bỏ (dùng `terrarium <lệnh>`, hoặc `node ~/.claude-terrarium/app/server.js <lệnh>` /
`npx @ai-terrarium/cli@2.6.0 <lệnh>` nếu `terrarium` chưa có trong `PATH`):

```bash
terrarium status                     # Chế độ, hub, đảo, trạng thái gửi, số agent theo vendor, hook, LaunchAgent (không in token hay bí mật)
terrarium doctor                     # Kiểm hook, server local, ~/.claude-terrarium/app, LaunchAgent, <hub>/healthz và lệch đồng hồ
terrarium private on                 # Ẩn toàn bộ agent của đảo khỏi người xem (máy vẫn gửi nhịp tim để giữ online)
terrarium private off                # Hiện lại agent của đảo
terrarium disconnect                 # Dừng LaunchAgent, thu hồi token trên hub, xoá bí mật hub (giữ deviceSecret), về chế độ local (alias: leave; thêm --remove-hooks để gỡ hook)
terrarium uninstall                  # Ngắt nối, gỡ hook và xoá ~/.claude-terrarium/{app,bin,run} (giữ config.json và file layout)
```

- **Thu hồi máy trên hub:** mở `<hub>/me` → mục **Thiết bị / Devices** → bấm **Thu hồi / Revoke** bên cạnh máy cần gỡ.
  Trong vài giây (ở lần gửi kế tiếp), hub trả `401`, tiến trình nền ngừng gửi và đóng luồng chỉ-xem, `terrarium status`
  báo `send: unauthorized`. Chạy thêm `terrarium disconnect` trên máy đó nếu muốn dừng LaunchAgent và dọn cấu hình local.
- **Dữ liệu rời máy:** chỉ gói v1 đã lọc (`lib/public-view.js`: trạng thái, `toolKind`, `waitReason`, `key`/`parent`/`room`
  đã băm HMAC và danh sách `vendors` cho bản ghi máy — người xem không thấy). Không tên project, đường dẫn, prompt, mã
  nguồn, model hay tên máy nào rời khỏi máy. Lưu ý giới hạn của `room`: `room` băm bằng `accountSecret` do hub giữ (để
  gom cùng repo giữa nhiều máy của một tài khoản), nên ai có được DB và khoá của hub có thể thử đoán URL repo công khai;
  muốn bí mật tuyệt đối thì dùng chế độ local hoặc bật `terrarium private on`.
- **Trang của hub:** **danh sách đảo** có ô tìm và công tắc "chỉ đảo online"; bấm một đảo để xem (`/i/<id>`), xây đảo ở
  `/build`. Đảo của mình quản lý ở `/me`: đổi tên và màu, riêng tư, đặt tên và thu hồi từng máy (tối đa 5), thông báo,
  xoá tài khoản (có bước xác nhận).

## 12. Nâng cấp từ hub cũ: bắt đầu bằng DB mới

Bước 6a đổi toàn bộ schema và **không có bước chuyển dữ liệu**. Gặp file DB cũ, hub từ chối khởi động với lỗi
`old hub database (schema N): this hub does not migrate it; move the file away or set HUB_DB to a new path to start
fresh`, và không chạm vào file đó.

1. Dừng hub cũ, giữ lại file DB cũ (để đối chiếu, không dùng lại).
2. Đặt `HUB_DB` tới một file mới (hoặc chuyển file cũ đi chỗ khác), cập nhật `hub.env` theo mục 2: thêm các biến mới
   nếu cần, và `HUB_ALLOWED_DOMAINS=*` nếu hub là hub công khai.
3. Khởi động bản mới. Mọi người đăng nhập lại; mỗi tài khoản nhận một đảo mới với tên ngẫu nhiên.
4. Mọi máy phải **ghép lại** (`npx @ai-terrarium/cli@2.6.0 connect --hub <hub>` hoặc nút **Tham gia thế giới**): token cũ không còn giá trị và
   máy nói giao thức cũ (`/api/publish`) không được nhận.

Những thứ đã bỏ: bầu trời 8 đảo và chỗ cố định, mức chia sẻ và danh sách project, "Xem như người khác", lệnh `share`,
cờ `--name` của `join`, `/api/publish`, `/api/me*` (thay bằng `/api/v1/me`).

## 13. Server local: host và quyền truy cập

Server local (cổng `4317`) chỉ tin các tên loopback trên đúng cổng của nó, để chống DNS rebinding. Nếu có người mở trang
local qua tunnel hoặc qua LAN, thêm tên đó vào `ALLOWED_HOSTS`, cách nhau bằng dấu phẩy:

```bash
ALLOWED_HOSTS=my-mac.local:4317 node server.js
```

Mọi request tới server local, kể cả đọc, phải có quyền (SEC-12): CLI và app hình nền gửi **bí mật lần cài**
(`~/.claude-terrarium/local-secret`, quyền 0600, tạo khi server chạy lần đầu); trình duyệt dùng cookie phiên web. Mở
trang bằng lệnh:

```bash
node server.js open
```

Lệnh in và mở một link `http://localhost:4317/open?t=…` dùng một lần, hạn 60 giây; server đổi link đó lấy cookie
phiên web (hạn 30 ngày, không bao giờ chứa bí mật lần cài). Trang chỉ mở được qua `localhost`: `127.0.0.1:4317` và
`[::1]:4317` trả 403 (`127.0.0.1:<viewPort>` chỉ dùng cho cổng chỉ-xem của chế độ hub, không đọc hay đặt cookie). Server
không trả lời trang của origin khác (không còn `ALLOWED_ORIGIN`, trang không còn đọc `?server=`).

Các biến khác của server local: `PORT` (mặc định `4317`), `CLAUDE_DIR` (mặc định `~/.claude/projects`), `TERRARIUM_HUB`.
