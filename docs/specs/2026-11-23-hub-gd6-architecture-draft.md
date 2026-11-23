# Hub GĐ6: kiến trúc 1000 đảo, agent đa hãng (BẢN NHÁP)

Ngày: 2026-11-23 · Người đặt hàng: anh PO · Người viết: Claude

> **Trạng thái: bản nháp để review, CHƯA làm.** Theo quyết định Q6, hub chỉ bắt đầu khi Xây Đảo tới bản final (hết
> GĐ5) và anh PO đã review bản này nhiều lần. Trước khi làm: đọc lại toàn bộ, kiểm lại các dòng code được dẫn (code
> sẽ đổi qua GĐ4b–GĐ5), rồi mới viết spec chính thức và plan.

Bản trình bày đầy đủ (bảng, sơ đồ): artifact "Kiến trúc Hub GĐ6", bản 4,
https://claude.ai/artifact/XduwSaYjd9tARYde8e9VvZ (riêng tư). File này là bản lưu trong repo, cùng nội dung.

Nguồn: hai lượt nghiên cứu (repo mã nguồn mở về agent đa hãng; realtime một server 1000 đảo), ba lượt review độc lập
(đối chiếu code, đọc như kỹ sư lên plan, bảo mật). Code đối chiếu: `hub/` trên `main` (2.6.0) và nhánh
`claude/island-builder-gd4a`.

## 1. Mục tiêu

Hub thành nơi chứa mọi thứ cho người dùng online: tài khoản, layout, editor, danh sách đảo. Máy người dùng chỉ còn một
connector mỏng báo trạng thái agent. Agent đến từ nhiều hãng. Chế độ chạy riêng trên máy vẫn giữ cho ai không lên hub.

## 2. Quyết định đã chốt

| Mục | Đã chốt | Nguồn |
|---|---|---|
| Quy mô | Tới 1000 đảo online, **một server duy nhất** (RAM + SQLite) | anh PO |
| Người dùng | Mở công khai, đăng nhập Google; web **bắt buộc đăng nhập** kể cả chỉ để xem | Q2 |
| Đảo | Một tài khoản, một đảo; agent của mọi máy cùng tài khoản về chung đảo | Q4 |
| Agent | Agent chạy trên máy người dùng: Claude Code, Codex (ChatGPT), Gemini CLI, OpenCode… (không phải bản chat web) | anh PO |
| Hai chế độ | Giữ chế độ **Local** đầy đủ cho người dùng mã nguồn mở chạy riêng; **Hub** là chế độ thứ hai | Q3 |
| Tìm đảo | Danh sách có tìm kiếm, không bản đồ | Q1 |
| Ảnh đảo | Không có ảnh thu nhỏ | Q7 |
| Chiều dữ liệu | Chỉ máy → hub; hub **không** gửi lệnh xuống agent (bảo mật) | Q5 |
| Connector | macOS trước, rồi Windows, rồi Linux | Q8 |
| Mật danh project | Hub giữ chìa khoá băm tên project (tiện; chấp nhận hub về lý thuyết đoán được repo công khai) | Q10 |
| Dữ liệu hub cũ | Làm lại từ đầu, xoá sạch 8 đảo và tài khoản hiện tại | Q9 |
| Thời điểm | Sau khi Xây Đảo hoàn tất và anh PO review bản final nhiều lần | Q6 |
| Backend | Node.js như hub hiện tại (lý do: dùng chung module layout thuần với trình duyệt; tải chủ yếu là chờ I/O) | anh PO đồng ý |
| Ưu tiên | Bảo mật, rồi hiệu năng (60 khung hình/giây); editor chỉ máy tính, danh sách và xem đảo giữ bố cục điện thoại | anh PO |

## 3. Phương án

- **A. Phát triển tiếp hub hiện tại (chọn):** Node không package, SSE + HTTP, SQLite; thêm kênh theo đảo, kho layout,
  connector đa hãng. Giữ auth Google, ghép máy, chống quá tải đã có.
- **B. Viết lại trên Colyseus + Postgres/Redis:** loại, kéo theo package và WebSocket cho thứ không cần.
- **C. Agent chạy trên server** (kiểu AgentSystemLabs/agent-office): loại, ngược yêu cầu, chi phí và bảo mật.
- Cũng loại: hook bắn thẳng lên hub không qua connector (lộ dữ liệu thô, hook giữ token, mạng chậm làm chậm agent).

## 4. Quyết định khó đảo ngược

| Quyết định | Cách giữ đường lui |
|---|---|
| Dữ liệu chỉ đi một chiều | Không có kênh xuống; hub chỉ trả về số phiên bản connector tối thiểu dạng chữ |
| Giao thức connector → hub | `v` trong mọi gói; hub **bỏ qua** trường lạ (bài học: `hub/validate.js:15,23` làm gói publish bị đóng băng) |
| Hook đã cài vào máy | Hook chỉ gọi lệnh cố định `terrarium-hook <hãng>`; logic nằm trong connector |
| Mô hình riêng tư | Mặc định kín; danh sách trường cho phép |
| Định danh | Id đảo ngẫu nhiên; link `/i/<id>` giữ mãi; người dùng theo Google `sub` |
| Mật danh project | Băm theo chìa khoá tài khoản, có phiên bản khoá |
| Schema layout (vừa) | `layout-migrate.js` dùng chung cho hai chế độ |
| SQLite (vừa) | Mọi truy cập qua một module dữ liệu |

Đổi dễ: kênh realtime, giao diện danh sách, ngôn ngữ backend.

## 5. Hai chế độ

| | Local (như hôm nay) | Hub |
|---|---|---|
| Layout, editor | `island-layout.json` trên máy, editor ở trang local | Trên hub, editor là trang hub |
| Agent | Server local đọc transcript và hook, vẽ tại máy | Connector gửi sự kiện v1 lên hub |
| Hình nền macOS | Trang local | Trang local chỉ-xem lấy đảo của mình từ hub (token chỉ-xem theo máy) |
| Gửi ra ngoài | Không gì | Chỉ sự kiện v1 đã lọc |

- Một chương trình: `terrarium connect` sang Hub, `terrarium disconnect` về Local. Lần đầu sang Hub thì hỏi có đưa
  layout local lên không.
- Dùng chung: bộ dịch hook đa hãng (Local cũng được hưởng), bộ lọc riêng tư, module layout thuần trong `web/`.
- Hai nguồn layout không trộn: ở Hub, file local không dùng để vẽ hay sửa.

## 6. Connector

- **Phát hành:** gói npm có scope (tên tạm `@terrarium/cli`; repo hiện không có `package.json`). Node, dùng lại bộ
  đọc transcript và publisher; sau có thể đóng gói thành file chạy độc lập.
- **Hệ điều hành:** macOS (launchd, Keychain) → Windows → Linux (systemd user, file 0600).
- **Ghép máy:** dùng lại luồng mã thiết bị `hub/pairing.js`, bỏ phần 8 chỗ (`:71-76,200`, `:18`); tên đảo mặc định
  ngẫu nhiên thay cho "Đảo " + tên Google (`:74`).
- **Cài hook:** hỏi đồng ý trước; cấp người dùng; sao lưu một lần, không ghi qua symlink, ghi nguyên tử, đánh dấu mục
  của mình, chạy lại an toàn; gỡ chỉ mục của mình (học `install-tool-hooks.mjs` của Claude-Office, MIT). Không tự
  duyệt hook Codex thay người dùng.
- **Hook:** mọi hãng dùng hook lệnh trỏ đường dẫn tuyệt đối `terrarium-hook` (Claude, Codex `async:true`), ghi vào
  Unix socket trong thư mục 0700, in hằng số (`{}` cho Gemini), luôn exit 0, không đọc câu trả lời. **Không dùng hook
  HTTP của Claude** (thân câu trả lời được Claude đọc như lệnh). OpenCode: plugin JS cùng luật. Connector tắt thì
  hook bỏ cuộc sau ~300 ms; bật lại thì đọc transcript để bù. Phải đo độ trễ mỗi hook.
- **Dịch, lọc, gộp:** mỗi hãng một hàm thuần `translate(payload)`; tên tool thành nhóm cố định; ≤ 2 lần/giây mỗi đảo
  khi bận, nhịp tim 30 giây.
- **Dự phòng transcript:** khi chưa có hoặc chưa duyệt hook; `source:"transcript"`, đoán chờ người sau 7 s, rảnh sau
  5 s (theo pixel-agents).

### Sự kiện chung v1 (chỉ dạng này rời khỏi máy)

```js
{
  v: 1, vendor: "claude" | "codex" | "gemini" | "opencode" | "cursor",
  sessionKey: HMAC(deviceSecret, vendor + nativeSessionId),
  agentKey: sessionKey | sessionKey + "/" + HMAC(deviceSecret, agentId),
  parentKey?,
  state: "starting" | "thinking" | "tool" | "talking" | "waiting_human" | "idle" | "done" | "error" | "ended",
  toolKind?: "read" | "edit" | "shell" | "search" | "web" | "mcp" | "subagent" | "other",
  waitReason?: "permission" | "question" | "input",
  roomKey?: HMAC(accountSecret, repoId),   // repoId: git remote chuẩn hoá, không có thì tên thư mục
  roomName?: "…",                          // chỉ khi người dùng cho phép project đó hiện tên
  model?: "opus" | "sonnet" | "gpt-5" | …, // danh sách cho phép
  seq, ts, source: "hook" | "transcript"
}
```

- Gói gửi: `{v, seq, agents: [...]}`. Không prompt, tham số tool, đường dẫn, email (bỏ `user_email` của Cursor).
- Ánh xạ sang `STATUSES` trang đang vẽ (`hub/validate.js:7`): `waiting_human+permission` → `permission`, còn lại →
  `waiting`. Mức chia sẻ: `kin` chỉ `roomKey`; `co-ban` thêm `roomName` cho project được phép; `private` chỉ số agent
  bận.

### Độ tin cậy theo hãng

| Hãng | Đang làm | Chờ người | Rảnh/xong | Agent con | Kết thúc |
|---|---|---|---|---|---|
| Claude Code | có | có | có | có | có |
| Codex CLI/app | có | chỉ khi xin duyệt | có | có | chỉ luồng chính |
| Gemini CLI | có | một phần | một phần | không | có |
| OpenCode | có (plugin) | có | có | có | có |
| Cursor | theo tài liệu | không rõ | có | có | CLI chưa rõ |

Thứ tự: Claude → Codex → Gemini → OpenCode; Cursor sau khi xác nhận CLI chạy hook. Mỗi bộ dịch test bằng payload thật.

## 7. Hub server

- **Ingest** `POST /api/agents`: token máy tra SHA-256 trong SQLite (`hub/publish.js:253`) + đệm RAM; gộp theo đảo;
  429 + `Retry-After`, không xếp hàng; trạng thái sống không ghi SQLite. Không giữ `/api/publish` cũ (Q9).
- **World RAM:** mỗi đảo `{name, busy, online, rev, agents[]}`, ~6 MB cho 30k agent.
- **Layout:** `PUT /api/islands/me/layout`, so-và-ghi theo `rev`, draft, khoá tab 60 s (chuyển từ
  `lib/layout-store.js`); `null` = theo mặc định. Kiểm bằng `layout-schema/migrate/rules` trong worker có giới hạn tài
  nguyên, hàng đợi, hạn mức theo người. Dựng lại layout từ trường đã biết (`layout-schema.js` giữ khoá lạ, dòng 5–6);
  chữ tự do chỉ: tên đảo, nhãn khu, biển tên.
- **Tìm kiếm:** theo tên đảo trên danh sách RAM; lọc online; sắp theo số agent bận.
- **Auth:** Google `openid email profile`, `HUB_ALLOWED_DOMAINS=*` (`hub/auth.js:205`). **Giữ refresh token**: bỏ đi
  thì máy bị từ chối sau 24 h (`publish.js:258`) và phiên xem giới hạn 24 h (`auth.js:122,173`).
- **Kiểm duyệt:** báo cáo, owner ẩn đảo, audit có hạn lưu; chỉ kiểm chữ.
- **Đảo không hoạt động:** đề xuất 90 ngày không máy gửi và chủ không đăng nhập thì cất, trả chỗ cho danh sách chờ.
- **Sao lưu:** `VACUUM INTO` hằng đêm, mã hoá, chép ra ngoài; hoặc Litestream.

### Kênh realtime

| Kênh | Nội dung | Nhịp | Cỡ |
|---|---|---|---|
| `world` (SSE) | `{id, name, busy, online, rev}`: trọn khi kết nối, sau đó phần thay đổi; **bỏ `viewers`** (hôm nay mỗi người vào/ra kích một lần phát cho tất cả, `publish.js:103-104`) | ≤ 1 / 2–5 s | ~40 KB đầu, < 1 KB sau |
| `island:X` (SSE) | trạng thái đầy đủ khi đăng ký, sau đó agent thay đổi | ≤ 2/s | 1–2 KB, 0,3–0,5 KB |
| Layout (HTTP) | `GET /api/islands/:id/layout?rev=`, bất biến, gzip, ETag, cần đăng nhập | khi rev đổi | ~14 KB, ≤ 256 KB |

Giữ: ping 25 s, `X-Accel-Buffering: no`, `retry` ngẫu nhiên. Đổi: bộ đệm luồng 1 MB → 256 KB; giới hạn luồng 5/người
và 300 tổng (`hub/server.js:36`) → ~4/IP, 5/tài khoản, 5000 tổng.

## 8. Trình duyệt

- Danh sách đảo (tên, online, số agent bận, tìm kiếm, lọc) thay bầu trời 8 chỗ; không dựng `Built` ở màn hình này.
- Bỏ giả định 8 đảo: `web/world-logic.js:2-83` (`SLOTS = 8`, vòng 7 đảo), `drawSky8` (`world-draw.js:196`), khung
  `world` có `slot/capacity/viewers`, `hub/health.js:57-63`, bảng 8 màu `hub/pages.js:8`.
- Xem một đảo: tải layout theo `(id, rev)`, dựng một `Built` (10–35 ms; có thể dùng worker); thay `hubPin`
  (`world-draw.js:107-120`) bằng `withBuilt` theo đảo (`web/scene-layout.js:282`). Agent giả lập ở trình duyệt.
- Chỉ đảo đang mở chạy giả lập (hôm nay mỗi đảo nền 4 lần/s, `OFF_MS = 250`): tránh tách 68 module khỏi trạng thái
  dùng chung (XL).
- Còn phải sửa (L): `SCENE_ISLAND_CACHE` xoá khi đủ 6 mục, bảng `prop-use/island-life/lake-life` dựng lại khi đổi
  cảnh, `dogWorld` chụp lúc khởi tạo, `kMax = 4` trong `drawOne`, event/mùa theo từng `Built`.
- Editor `edit-*` dùng chung hai chế độ, khác lớp gọi API.
- Luật repo: module `web/` ≤ 700 dòng; 7 ngôn ngữ cho mọi chữ, kể cả các trang hub (hiện chỉ tiếng Việt).
- Hình nền ở chế độ Hub: Google chặn OAuth trong webview nhúng (`disallowed_useragent`), nên dùng trang local chỉ-xem ở
  cổng riêng, tách khỏi API điều khiển, CSP chặt.

## 9. Dữ liệu (SQLite WAL, schema mới tạo sạch)

| Bảng | Cột chính |
|---|---|
| `users` | id, google_sub, email, name, account_secret_enc, refresh_enc, created_at, banned |
| `islands` | id, owner_id (duy nhất), name, color, visibility, hidden_by, last_active, archived_at |
| `devices` | id, island_id, token_sha256, os, connector_ver, vendors, last_at, expires_at |
| `layouts` | island_id, rev, json (NULL = mặc định), prev_json, draft_json, draft_tab, updated_at |
| `reports` | id, island_id, reporter_id, reason, at, resolved |
| `waitlist` | user_id, at |
| `audit` | như hiện có, thêm hạn lưu |

Cỡ: ~42 KB mỗi đảo đã xây, tối đa ~42 MB cho 1000 đảo. `node:sqlite` đồng bộ: `synchronous=NORMAL`, câu lệnh chuẩn
bị sẵn, `busy_timeout`.

## 10. Năng lực (VPS 2 vCPU / 4 GB)

RAM SSE ~60 MB cho 2000 người xem (đo ~28 KB/luồng trên loopback, Node 24); tổng Node < 300 MB; CPU phát tin ~2% một
nhân, nhận tin 10–15% (400–600 POST/s); băng thông ~21 Mbit/s khi chỉ gửi phần thay đổi. Nghẽn đầu tiên: vòng sự kiện
bị chặn và thông lượng cloudflared. Bài thử tải phải chạy xuyên qua tunnel.

## 11. Bảo mật

**Không bao giờ đụng tới tài khoản AI:** không đăng nhập thay, không giữ API key, không đọc file đăng nhập
(`~/.claude/.credentials.json`, `~/.codex/auth.json`, `~/.gemini/oauth_creds.json`, keychain của agent). "Nối agent"
chỉ là nghe sự kiện vòng đời. Payload thô lọc trong bộ nhớ rồi bỏ; test "bí mật mồi" trong CI.

Mối đe doạ xếp hạng: (1) câu trả lời hook điều khiển agent, nghiêm trọng; (2) chuỗi cung ứng npm, nghiêm trọng;
(3) lộ bí mật trong payload/transcript, cao; (4) API local không xác thực (`server.js:189-193`, Origin rỗng lọt qua
`:115`, cổng 4317 cố định), cao, cả hai chế độ; (5) lừa duyệt mã ghép máy (`pairing.js:152-159`), cao vừa;
(6) XSS do CSP cho phép cả cdnjs (`hub/csp.js:23`), cao vừa; (7) database hub bị đánh cắp lộ chìa khoá mật danh, vừa;
(8) phân quyền nhiều người dùng (`publish.js:145,327-329`), vừa; (9) token máy không hết hạn (`hub/db.js:20-22`),
vừa; (10) DoS: 300 luồng, `hub/limits.js:14` xoá sạch khi đầy, không timeout, vừa; (11) Cloudflare cache/chèn
script/log URL, vừa; (12) xoá tài khoản chưa đủ (`hub/accounts.js:78-83`), thấp vừa.

Code hiện tại đã tốt: token băm, cookie `__Host-` + `SameSite=Lax`, CSRF Origin + token (`hub/auth.js:130-132`),
PKCE/nonce/state, chặn DNS rebinding ở server local (`server.js:102-106`).

### 15 luật bắt buộc (mỗi luật có test)

1. Đầu ra hook là hằng số; không gì từ mạng/connector lọt vào; luôn exit 0; không hook HTTP.
2. Lệnh hook là đường dẫn tuyệt đối tới file người khác không ghi được; không `npx`, không ra mạng.
3. Không đọc file đăng nhập/keychain của agent; payload thô không ghi đĩa, log hay gửi; test bí mật mồi trong CI.
4. Chỉ dạng v1 trong danh sách cho phép rời máy; trường lạ bỏ trên máy; hub cũng bỏ qua.
5. Connector không tự cập nhật, không script cài đặt, không phụ thuộc; phát hành có provenance và 2FA.
6. Hub không gửi nội dung chạy được, URL ngoài origin, hay cấu hình connector thực thi.
7. API local đòi bí mật riêng mỗi lần cài, Host loopback và Origin chính xác cho mọi request, cả hai chế độ.
8. Token máy chỉ quyền gửi trạng thái; Keychain hoặc file 0600; hết hạn sau 90 ngày không dùng; thu hồi ở `/me`.
9. Trang duyệt ghép máy hiện IP/quốc gia và tuổi yêu cầu; không điền sẵn mã từ link ngoài.
10. Mọi endpoint theo đảo kiểm quyền ở server cho từng request, có test; không trả dữ liệu đảo khi chưa đăng nhập.
11. CSP hub: script chỉ `'self'` + hash; Trusted Types; chữ người dùng qua `textContent`.
12. Giới hạn theo tài khoản và IP, không xoá toàn bộ; đặt timeout server; hub chỉ nghe loopback.
13. `HUB_SECRET_KEY` không nằm trong bản sao lưu; bản sao lưu mã hoá, hết hạn trong 30 ngày.
14. Không token, cookie, mã hay query string trong log ở hub, connector, Cloudflare.
15. Xoá tài khoản thì mọi dòng biến mất trong 30 ngày, kể cả bản sao lưu.

Trước khi mở công khai: nhờ người ngoài pentest có giới hạn.

## 12. Lộ trình (sau khi Xây Đảo hoàn tất)

| Bước | Phạm vi | Cỡ | Xong khi |
|---|---|---|---|
| 6a Nền hub | schema mới, module dữ liệu, kênh `world` delta + `island:X`, bỏ 8 chỗ, mở công khai, danh sách chờ, tên ngẫu nhiên, danh sách có tìm kiếm, sửa điểm yếu bảo mật, thử tải xuyên tunnel | L | đạt ngân sách năng lực; luật bảo mật phía hub có test |
| 6b Layout trên hub | bảng layout, editor dùng chung, bộ lọc trường, `withBuilt` theo đảo, sửa bộ nhớ dùng chung | L | Xong trên hub thì người khác thấy trong vài giây; Local không đổi |
| 6c Connector macOS | gói npm, hai chế độ, launchd, Keychain, sự kiện v1, hook Claude → Codex → Gemini → OpenCode, đưa layout local lên, trang chỉ-xem cho hình nền | L | một Mac chạy Claude + Codex hiện đúng; tắt connector không làm chậm agent; test bí mật mồi xanh |
| 6d Mở công khai | kiểm duyệt chữ, chính sách riêng tư (có câu về mật danh), OAuth production, i18n 7 ngôn ngữ, cất đảo cũ, sao lưu/khôi phục, `/metrics`, pentest | M | diễn tập khôi phục một lần; pentest không còn lỗi nghiêm trọng |
| 6e Windows | chạy nền, nơi lưu token, đường dẫn hook | M | như 6c trên Windows |
| 6f Linux | systemd user, 0600 hoặc Secret Service | S | như 6c trên Linux |

6a và 6c gần như độc lập, làm song song được.

## 13. Rủi ro

Đường phát cho tất cả vỡ ở 1000 đảo; connector nằm trong đường đi của agent trên máy người lạ; vòng sự kiện bị chặn;
trạng thái hãng khác Claude kém chính xác và định dạng có thể đổi; hai chế độ dùng chung code dễ có lỗi một phía; kiểm
duyệt chữ; một máy chủ không dự phòng.

## 14. Tham khảo mã nguồn mở

W17ant/Claude-Office (MIT: bảng dịch sự kiện, cài/gỡ hook), pixel-agents (MIT: `AgentEvent`, hỏi đồng ý, ngưỡng
đoán), KbWen/agent-virtual-office (MIT: lọc riêng tư), agent-hooks (MIT: JSONL chung), hookmux (MIT, chỉ tham khảo,
không tự duyệt hook), Colyseus (MIT, chỉ ý tưởng), WorkAdventure (AGPL + Commons Clause, tránh).

## 15. Việc cần làm khi lấy bản này ra dùng

1. Kiểm lại mọi dòng code được dẫn: GĐ4b–GĐ5 sẽ đổi `web/` và có thể đổi `hub/`.
2. Kiểm lại hook của từng hãng theo tài liệu mới nhất (Codex, Gemini đổi nhanh).
3. Anh PO review lại các quyết định ở mục 2, nhất là Q10 (mật danh) và Q3 (hai chế độ).
4. Viết spec chính thức thay cho bản nháp này, rồi plan cho 6a và 6c.
