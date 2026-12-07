# Hub GĐ6: thiết kế hệ thống

Ngày: 2026-11-23 · Người đặt hàng: anh PO · Người viết: Claude

> **Trạng thái (06/12/2026): đã làm 6-0, 6a, 6b, 6c và một phần 6d; chưa làm 6e, 6f (Windows, Linux).** Đây vẫn là
> chuẩn mà code, `docs/hub-setup.md` và plan 6d, 6e/6f dẫn tới. Chỗ code đã đi khác: thư mục cấu hình là
> `~/.claude-terrarium/` (không phải `~/.terrarium/`, A2.3); tên gói là `@ai-terrarium/cli` (A2.5); schema thật ở
> `hub/data.js` (mục B); hub đang chạy tạm bằng Docker trên kham-server thay cho VPS + systemd của mục D
> (`deploy/README.md`). Việc đã xong và quyết định: `docs/history.md`; việc còn mở: `docs/roadmap.md`.
>
> Yêu cầu và user story: `2026-11-23-hub-gd6-requirements.md` (mã FR/NFR/SEC/US dẫn ở đây là của file đó). Bản
> nháp kiến trúc (bối cảnh, phương án đã loại, nghiên cứu) đã được thay bằng file này; đọc lại bằng
> `git show ea0c990:docs/specs/2026-11-23-hub-gd6-architecture-draft.md`.

Bốn phần: (A) kiến trúc, (B) database, (C) API, (D) hạ tầng. Cuối file: bảng đối chiếu yêu cầu bảo mật, các điểm còn
mở.

Bản này đã qua một lượt review độc lập (23/11) và sửa 6 lỗi chặn, 11 lỗi lớn; các quyết định em tự chọn khi sửa
được gom ở mục F và anh PO đã duyệt ngày 23/11.

Nguồn mới của bản này (23/11): kiểm lại tài liệu hook của Claude Code, Codex, Gemini CLI, OpenCode; nghiên cứu hạ
tầng cho một server sau Cloudflare. Những chỗ thiết kế đổi so với bản nháp kiến trúc được đánh dấu **(đổi)**.

---

## A. Kiến trúc

### A1. Bức tranh chung

```mermaid
flowchart LR
  subgraph M["Máy người dùng"]
    AG["Agent CLI<br/>Claude · Codex · Gemini · OpenCode"]
    HK["terrarium-hook<br/>(tiến trình ngắn)"]
    TR["Transcript trên đĩa"]
    DM["Daemon<br/>thu · dịch · lọc · gộp · gửi"]
    LP["Trang local<br/>(Local: đầy đủ · Hub: chỉ-xem cho hình nền)"]
    AG -- "sự kiện hook (stdin)" --> HK
    HK -- "IPC riêng của người dùng" --> DM
    TR -. "đọc cấu trúc" .-> DM
    DM --- LP
  end
  DM -- "HTTPS POST, token máy<br/>chỉ sự kiện v1" --> CF
  CF["Cloudflare<br/>Tunnel"] --> HUB
  subgraph S["Máy chủ hub (1 tiến trình Node)"]
    HUB["HTTP · Auth · Ingest · World RAM<br/>Streams · Layouts · Names · Admin · Reaper"]
    WK["Worker kiểm layout"]
    DB[("SQLite WAL")]
    HUB --- WK
    HUB --- DB
  end
  BR["Trình duyệt đã đăng nhập<br/>danh sách · xem đảo · editor"] <-- "HTTPS + 1 luồng SSE" --> CF
  DB -. "sao lưu mã hoá hằng giờ" .-> R2[("Kho ngoài máy")]
```

Ba nguyên tắc xuyên suốt:

1. **Một chiều.** Máy gửi lên hub; hub không có đường nào khiến máy chạy lệnh (SEC-2).
2. **Lọc ở nguồn.** Thứ nhạy cảm bị bỏ ngay trong tiến trình hook, trước cả daemon (SEC-4, SEC-5).
3. **Trạng thái sống ở RAM, dữ liệu bền ở SQLite.** Trạng thái agent không bao giờ ghi đĩa trên hub.

### A2. Thành phần trên máy người dùng

| Thành phần | Việc | Ghi chú |
|---|---|---|
| `terrarium-hook` | Được agent gọi ở mỗi sự kiện. Đọc stdin, rút vài trường, ghi một dòng vào IPC, thoát | File Node một mình, không phụ thuộc; ~25 ms mỗi lần gọi (đo trên Mac, Node 24) |
| Daemon | Nhận dòng từ hook, đọc transcript để bù, giữ máy trạng thái của từng agent, băm khoá, gộp, gửi hub (chế độ Hub) hoặc phục vụ trang local (chế độ Local) | Phát triển từ `server.js` + `lib/publisher.js` hôm nay |
| CLI `terrarium` | `connect`, `disconnect`, `status`, `doctor`, `private on/off`, `uninstall` | |
| Trang local | Local: trang, editor, layout trên máy như hôm nay. Hub: chỉ trang chỉ-xem cho hình nền | Hai cổng tách nhau, xem A2.4 |

#### A2.1 Hook

- **Một lệnh cho mọi hãng:** cấu hình của agent chỉ chứa `<node tuyệt đối> ~/.terrarium/bin/terrarium-hook.js <hãng>`.
  Mọi logic nằm trong file của ta, nên cập nhật không phải sửa cấu hình của agent (và không làm Codex đòi duyệt lại).
- **Đầu ra (đổi):** với Claude và Codex, hook **không in gì** ra stdout. Tài liệu của cả hai ghi rõ chữ in ra có thể
  bị chèn vào ngữ cảnh của agent, kể cả với hook `async` (đầu ra được chuyển ở lượt sau). Chỉ Gemini cần in đúng
  `{}`. Hook luôn thoát mã 0 và không in gì ra stderr.
- **Chạy nền khi được:** Claude và Codex đăng ký `async: true` nên agent không chờ. Hai ngoại lệ chạy đồng bộ theo
  quy định của hãng: `SessionEnd` của Codex (ngân sách 1 giây) và của Claude (1,5 giây). Gemini không có async, mọi
  hook chạy đồng bộ. Vì vậy hook có hạn cứng **150 ms cho việc ghi IPC**; quá hạn thì bỏ sự kiện và thoát.
- **Tự lọc:** hook chỉ giữ `{v, vendor, ev, sid, aid?, parent?, tool?, cwd, ts}`. `tool` là tên tool thô, chỉ đi tới
  daemon để đổi thành nhóm; `cwd` chỉ đi tới daemon để tính mật danh. `tool_input`, prompt, kết quả tool không rời
  tiến trình hook.
- **Không ra mạng, không đọc câu trả lời:** hook mở IPC, ghi, đóng. Daemon không trả lời gì trên kênh này.

Sự kiện đăng ký theo hãng (kiểm với tài liệu ngày 23/11/2026):

| Trạng thái chung | Claude Code | Codex | Gemini CLI | OpenCode (plugin V1) |
|---|---|---|---|---|
| bắt đầu | SessionStart | SessionStart | SessionStart | session.created |
| đang nghĩ | UserPromptSubmit | UserPromptSubmit | BeforeAgent | session.status |
| dùng tool | PreToolUse → PostToolUse / PostToolUseFailure | PreToolUse → PostToolUse | BeforeTool → AfterTool | tool.execute.before / after |
| chờ người | PermissionRequest; Notification (`permission_prompt`, `idle_prompt`, `elicitation_dialog`) | PermissionRequest | Notification `ToolPermission` | permission.asked |
| rảnh / xong | Stop | Stop, Interrupt | AfterAgent | session.idle |
| lỗi | StopFailure | không có | không có | session.error |
| agent con | SubagentStart / SubagentStop | SubagentStart / SubagentStop | không có | chưa kiểm |
| kết thúc | SessionEnd | SessionEnd (chỉ luồng chính, có thể trễ 30 phút) | SessionEnd | session.deleted |

Những điều tài liệu buộc thiết kế phải xử lý:

- **Claude không báo khi người dùng ngắt giữa chừng** (`Stop` không chạy). Trạng thái phải được kết thúc nhờ đọc
  transcript. Vì vậy bộ đọc transcript là **phần bắt buộc**, không chỉ là dự phòng **(đổi)**.
- **Hook chưa chạy cho tới khi người dùng tin tưởng** (hộp thoại tin thư mục của Claude; `/hooks` của Codex). Trong
  lúc đó daemon chỉ có transcript.
- **`SubagentStop` của Claude cũng bắn cho agent nội bộ** (gợi ý prompt, `/btw`) với `agent_type` rỗng: phải lọc.
- **`SessionEnd` của Codex không phải tín hiệu "vừa kết thúc"**: dùng luật im lặng 90 giây (FR-S5) làm chính.
- **Tool hook của Codex không phủ tool chạy phía máy chủ của hãng** (ví dụ WebSearch).

#### A2.2 Kênh IPC giữa hook và daemon

| Hệ | Kênh | Bảo vệ |
|---|---|---|
| macOS, Linux | Unix socket `~/.terrarium/run/hook.sock` | Thư mục `run/` quyền 0700: người dùng khác trên máy không vào được |
| Windows **(đổi)** | Thư mục hàng chờ `%LOCALAPPDATA%\terrarium\spool\` | Không dùng named pipe: Node không đặt được ACL cho pipe và tên pipe liệt kê được, nên tiến trình khác có thể chiếm tên và nhận dữ liệu của hook. Thư mục trong `%LOCALAPPDATA%` mặc định chỉ chủ đọc ghi được. Hook ghi một file nhỏ rồi đổi tên; daemon theo dõi thư mục, đọc và xoá |

Giao thức: mỗi kết nối (hoặc mỗi file) một dòng JSON, tối đa 2 KB; daemon bỏ dòng dài hơn hoặc sai dạng. Các tiến trình chạy cùng
người dùng vẫn ghi được vào kênh này; đó là ranh giới tin cậy bình thường của hệ điều hành, và thứ tệ nhất chúng làm
được là báo trạng thái giả cho đảo của chính người dùng đó.

#### A2.3 Daemon

Luồng xử lý: **thu** (IPC + transcript) → **dịch** (`vendors/<hãng>.js`, hàm thuần `translate(line) → AgentEvent`) →
**máy trạng thái** (mỗi agent một trạng thái, nguồn `hook` thắng `transcript` khi cùng thời điểm) → **băm khoá** →
**gộp** (trạng thái mới nhất thắng) → **gửi** hoặc **phục vụ local**.

- **Khoá:** `key = HMAC-SHA256(deviceSecret, vendor|sessionId|agentId)` cắt 64 bit;
  `room = HMAC-SHA256(accountSecret, repoId)` cắt 64 bit. `repoId` là URL git remote `origin` đã chuẩn hoá của repo
  gốc (worktree và thư mục con về cùng repo); không có remote thì là tên thư mục gốc repo; không phải repo thì tên
  thư mục. Ở chế độ Local không có `accountSecret`; daemon dùng thẳng tên project như hôm nay vì không gì rời máy.
- **Luật thời gian:** agent chỉ thấy qua transcript: coi là chờ người sau 7 giây không có kết quả tool, coi là rảnh sau
  5 giây im lặng sau khi chỉ ra chữ. Agent im 90 giây thì gỡ.
- **Gửi (chế độ Hub):** mỗi lần gửi là **ảnh chụp đầy đủ** các agent của máy đó (tối đa 32), không phải phần thay
  đổi; gửi lại là an toàn. Tối đa 2 lần/giây khi có thay đổi, nhịp tim 30 giây khi không. Lỗi mạng thì lùi 2–15 giây;
  429 thì chờ theo `Retry-After`. Không xếp hàng: chỉ ảnh chụp mới nhất được gửi.
- **Thư mục cài:** `~/.terrarium/` (0700) gồm `bin/` (hook, daemon, CLI đã chép vào), `run/` (socket, pid),
  `config.json` (0600: chế độ, URL hub, token máy, token chỉ-xem, `deviceSecret` do máy tự sinh, `accountSecret` do
  hub cấp, bí mật lần cài).
  `npx` chỉ dùng để chạy `connect` lần đầu; sau đó mọi thứ chạy từ `bin/` với đường dẫn Node tuyệt đối đã ghi lại.
- **Chạy nền:** macOS dùng LaunchAgent của người dùng; Linux dùng systemd user; Windows dùng tác vụ lúc đăng nhập.
  Plugin Claude Code vẫn bật daemon ở `session.start` như hôm nay nếu daemon chưa chạy.
- **Không tự cập nhật.** Hub trả về `minConnector`; daemon chỉ ghi log và hiện trong `status`.
- **Daemon cũng không tin hub:** `Retry-After` bị kẹp ở tối đa 300 giây; layout nhận về cho trang chỉ-xem tối đa
  256 KB, khung SSE tối đa 64 KB; quá cỡ thì bỏ. Daemon chỉ đọc các trường đã biết trong phản hồi.
- **Tên máy:** mặc định là tên chung ("Mac 1", "Windows 2"), không lấy hostname; người dùng đổi được trên hub.

#### A2.4 Trang local và hai cổng

| Cổng | Phục vụ | Bảo vệ |
|---|---|---|
| Cổng điều khiển (hôm nay 4317), chỉ nhận host `localhost` | Chế độ Local: trang, editor, `/api/layout`, `/snapshot`, `/events`; lệnh của CLI | Mọi request, kể cả đọc, phải có quyền (SEC-12). CLI gửi bí mật lần cài trong header. Trang local mở bằng link một lần do CLI in ra; server đổi link đó lấy một **token phiên web riêng** đặt trong cookie `HttpOnly; SameSite=Strict` (cookie không bao giờ chứa bí mật lần cài). Server từ chối request có `Sec-Fetch-Site` khác `same-origin`/`none`, Host hoặc Origin sai |
| Cổng chỉ-xem (ngẫu nhiên), chỉ nhận host `127.0.0.1` | Chế độ Hub: một trang chỉ vẽ đảo của mình cho hình nền | Chỉ có GET; CSP `default-src 'self'`; không có API điều khiển. Cookie gắn theo tên host chứ không theo cổng, nên hai cổng dùng **hai tên host khác nhau** (`localhost` và `127.0.0.1`) để cookie của cổng điều khiển không bao giờ được gửi sang trang chỉ-xem |

Ở chế độ Hub, trang chỉ-xem lấy dữ liệu qua daemon: daemon dùng **token chỉ-xem** mở `GET /api/v1/view/stream` và
`GET /api/v1/view/layout` tới hub rồi phát lại cho trang. Token không bao giờ tới trình duyệt.

#### A2.5 Cài và gỡ

1. `npx @terrarium/cli@<bản> connect [--hub <url>]`: hiện URL hub, chép file vào `~/.terrarium/bin/`, ghép máy (C2).
2. Dò agent có trên máy; hiện danh sách file sẽ sửa và nội dung sẽ thêm; chờ người dùng đồng ý (FR-C5).
3. Với mỗi file: sao lưu một lần (`.terrarium.bak`), từ chối nếu là symlink, ghi nguyên tử, mục của ta có dấu nhận
   biết, chạy lại không tạo mục trùng.
4. Codex: nhắc người dùng chạy `/hooks` để duyệt; ta không duyệt thay.
5. `uninstall`: xoá đúng các mục có dấu của ta; file không đổi gì khác từ lúc cài thì trả lại nguyên bản sao lưu.

Thứ tự hãng **(đổi, anh PO duyệt 23/11)**: Claude Code → Codex → OpenCode → Gemini. Lý do: trang tài liệu Gemini
CLI ghi nó đã được thay bằng Antigravity CLI từ 18/6/2026 cho người dùng miễn phí; cần kiểm lại lúc làm xem nên hỗ
trợ Gemini CLI, Antigravity hay cả hai. OpenCode đã có API plugin V2 khác V1; tên sự kiện ở trên mới kiểm cho V1.

### A3. Thành phần của hub

Một tiến trình Node, không package ngoài. Module (tên file đề xuất, phát triển từ `hub/` hiện có):

| Module | Việc | Từ đâu |
|---|---|---|
| `http.js`, `csp.js`, `limits.js` | Router, header bảo mật, giới hạn tốc độ | có sẵn, sửa |
| `auth.js`, `jwt.js` | Google OIDC, phiên, CSRF | có sẵn, bỏ refresh token |
| `accounts.js` | Tạo tài khoản + đảo, danh sách chờ, xoá tài khoản | có sẵn, mở rộng |
| `names.js` | Kho tên, kiểm định dạng, kiểm trùng, giữ tên cũ 7 ngày | mới |
| `pairing.js` | Ghép máy bằng mã | có sẵn, sửa |
| `ingest.js` | `POST /api/v1/agents`: xác thực token, kiểm gói, đưa vào World | tách từ `publish.js` |
| `world.js` | Trạng thái sống trong RAM: đảo → máy → agent; gộp nhiều máy; nhãn khu | có sẵn, viết lại phần phát |
| `streams.js` | Luồng SSE, đăng ký theo đảo, van phát | tách từ `publish.js`, viết lại |
| `layouts.js` + worker | Lưu, nháp, khoá tab, kiểm layout ngoài vòng sự kiện | chuyển từ `lib/layout-store.js`, `lib/layout-check.js` |
| `admin.js`, `reports.js`, `notices.js` | Quản trị, báo cáo, thông báo cho chủ đảo | mới |
| `reaper.js` | Việc định kỳ: gỡ đảo 60 ngày, hết hạn token, dọn phiên, cấp đảo cho người chờ, dọn nhật ký | mới |
| `data.js` | **Nơi duy nhất** chạm SQLite; các module khác gọi hàm của nó | từ `db.js` |
| `health.js` | `/healthz`, `/metrics` | có sẵn, thêm số đo |

#### A3.1 World trong RAM

```
World
  islands: Map<islandId, {
    id, name, hidden, private, layoutRev,
    devices: Map<deviceId, { lastAt, instance, seq, agents[] }>,
    rooms:   Map<room, letter>,          // nhãn khu A–Z; tối đa 26, đầy thì thu lại nhãn lâu không dùng nhất
    view:    { online, private, busy, agents[] },   // đã gộp, sẵn để gửi
    frame:   string | null               // chuỗi JSON của khung island đã dựng, dùng chung cho mọi người xem
  }>
```

- Khi hub khởi động, World nạp từ SQLite danh sách đảo (id, tên, ẩn, rev). Agent chỉ có sau khi máy gửi lại
  (đảo hiện "đang chờ máy" tối đa 90 giây như hôm nay).
- Gộp nhiều máy: hợp các agent của những máy còn online; bỏ khoá trùng; cắt ở 32 agent (FR-S4).
- `busy` = số agent ở trạng thái đang nghĩ / dùng tool / nói chuyện.
- Người xem nhận `letter` của khu, không nhận `room` (SEC-6). Bảng `rooms` có trần 26 mục mỗi đảo, nên một máy cố
  tình gửi mật danh ngẫu nhiên không làm phình bộ nhớ.
- **Riêng tư là cờ của cả đảo, lưu bền** (`islands.private_at`): bật từ bất kỳ máy nào hoặc từ trang `/me` thì agent
  của **mọi** máy đều ẩn cho tới khi tắt (FR-S6).

#### A3.2 Phát cho người xem

Mỗi tab giữ **một** luồng SSE. Hub giữ hai tập đăng ký: mọi luồng (cho khung danh sách) và
`watchers: Map<islandId, Set<stream>>` (cho khung đảo).

| Khung | Khi nào | Nội dung | Cỡ |
|---|---|---|---|
| `hello` | vừa kết nối | `{sid, now, retryMs, you:{islandId, role, waitlist?}}` | nhỏ |
| `world` | vừa kết nối, và khi quay lại danh sách | toàn bộ danh sách, chuỗi dựng sẵn dùng chung | 50–80 KB cho 1000 đảo |
| `world.patch` | gộp mỗi 5 giây, chỉ khi có đổi, **chỉ gửi cho luồng đang ở danh sách** (không `watch`) | `{up:[…đảo đổi…], rm:[id…]}`; quá 200 dòng thì gửi lại `world` | thường < 1 KB, tối đa ~6 KB |
| `island` | khi bắt đầu xem, và mỗi khi đảo đó đổi, tối đa 1 lần/giây | ảnh chụp đầy đủ của đảo | 2–4 KB khi đủ 32 agent |
| `notice` | có thông báo cho chính người này | `{kind, …}` | nhỏ |
| `ping` | mỗi 25 giây | `{t}` | nhỏ |
| `restarting` | hub sắp tắt | kèm `retry:` rải 5–20 giây | nhỏ |

- **Ảnh chụp đầy đủ thay cho phần thay đổi (đổi):** khung `island` luôn là toàn bộ đảo, dựng chuỗi một lần rồi ghi
  cho mọi người xem đảo đó. Đơn giản và tự lành khi rớt khung. Băng thông xấu nhất (2000 người cùng xem đảo bận):
  2000 × 3 KB × 1/giây ≈ 48 Mbit/s; thực tế thấp hơn nhiều vì người xem rải trên nhiều đảo và phần lớn đảo không đổi
  mỗi giây. Tên khung `island.patch` để dành nếu sau này cần tối ưu.
- **Chậm thì cắt:** luồng dồn quá 256 KB chưa gửi được thì hub đóng; trình duyệt nối lại và nhận ảnh chụp mới.
- **Không có số người xem** trong khung nào (hôm nay nó khiến mỗi lần có người vào ra là phát cho tất cả). Dòng của
  danh sách cũng không mang mốc "hoạt động lần cuối" (nó đổi theo từng nhịp tim của mọi đảo).
- **Luồng không sống lâu hơn quyền:** ở mỗi nhịp ping (25 giây) hub kiểm lại phiên còn hiệu lực, tài khoản không bị
  khoá, và với luồng chỉ-xem thì máy chưa bị thu hồi; sai thì đóng luồng. Đăng xuất, khoá, xoá tài khoản đóng luồng
  ngay. Đảo bị ẩn hoặc xoá: người đang xem nhận `island` với `state: "unavailable"` rồi bị gỡ khỏi `watchers`.

#### A3.3 Layout

- Lưu = so-và-ghi theo `rev`. Trước khi ghi: giới hạn cỡ (256 KB) → `LayoutMigrate.up` → `LayoutSchema.clean` →
  **dựng lại theo danh sách trường cho phép** (bỏ khoá lạ, bỏ `zones[].project`) → luật (`layout-rules.js`) trong
  worker.
- Worker: một worker thread, `resourceLimits` 64 MB, hạn 5 giây mỗi layout, hàng đợi tối đa 50; đầy thì 503. Mỗi tài
  khoản 30 lần lưu mỗi giờ, 1 lần đang chờ.
- Layout `null` = theo mặc định; đảo mới không tạo dòng nào trong bảng layout.
- Sau khi worker trả lời, hub **kiểm lại `rev` và tab giữ nháp ngay trong giao dịch ghi** (một lần lưu khác có thể đã
  xong trong lúc chờ worker).
- Khoá nháp theo tab được gia hạn bởi mỗi lần tự lưu nháp và bởi nhịp `touch` mỗi 20 giây khi editor đang mở.
- Biển tên và mọi chữ trong layout qua cùng bộ lọc từ cấm như tên đảo.
- Lưu xong: tăng `rev`, cập nhật World, đảo đó phát `island` mới (có `rev`), người đang xem tải layout mới (FR-E6).

#### A3.4 Việc định kỳ (reaper)

Chạy mỗi giờ, mỗi lượt giới hạn 200 dòng để không chặn vòng sự kiện:

| Việc | Luật |
|---|---|
| Gỡ đảo không hoạt động | `islands.last_active_at` (lần cuối có máy gửi) và `users.last_seen_at` (lần cuối chủ gọi hub khi đã đăng nhập, không phải lần đăng nhập) đều cũ hơn 60 ngày → `removeAccount()` (B3): xoá đảo và cả tài khoản; ghi nhật ký không kèm email (FR-A9) |
| Gỡ đảo chưa từng dùng | Đảo chưa từng nối máy, layout vẫn mặc định, chủ không ghé 14 ngày → `removeAccount()` (chống giữ chỗ, mục F) |
| Cảnh báo trước khi gỡ | Còn ≤ 7 ngày → tạo thông báo cho chủ (FR-A10) |
| Cấp đảo cho người chờ | Có chỗ trống → người chờ lâu nhất được cấp (`granted_at`), kèm thông báo. Đảo tạo ở lần họ ghé hub kế tiếp. Suất được cấp tính vào trần; 14 ngày không ghé thì mất suất và ra khỏi danh sách chờ (FR-A5) |
| Hết hạn token máy | `COALESCE(last_used_at, created_at)` cũ hơn 60 ngày → thu hồi (FR-C13) |
| Dọn | Phiên hết hạn, mã ghép hết hạn, tên giữ quá 7 ngày, máy đã thu hồi quá 30 ngày, dấu "đã xoá" quá hạn, nhật ký quá 180 ngày, báo cáo đã xử lý quá 180 ngày |

### A4. Trình duyệt

| Màn hình | Đường dẫn | Ghi chú |
|---|---|---|
| Chào + đăng nhập | `/` khi chưa đăng nhập | Không có dữ liệu đảo |
| Danh sách đảo | `/` | Tìm và lọc ngay trên trình duyệt từ khung `world`; không dựng `Built` nào |
| Xem đảo | `/i/<islandId>` | Tải layout theo `(id, rev)`, dựng một `Built`, vẽ bằng `withBuilt`; agent giả lập ở trình duyệt từ khung `island` |
| Xây đảo | `/i/<của mình>` + nút Xây dựng | Module `edit-*` dùng chung với bản local; khác lớp gọi API |
| Tài khoản | `/me` | Tên đảo, máy đã nối, thông báo, xoá tài khoản |
| Duyệt ghép máy | `/device` | Người dùng tự gõ mã |
| Quản trị | `/admin` | Chỉ admin |
| Chính sách, điều khoản | `/privacy`, `/terms` | |

Thay đổi trong `web/` (chi tiết ở bản nháp kiến trúc mục 8): bỏ bầu trời 8 chỗ và mọi giả định 8 đảo; thay `hubPin`
bằng `withBuilt` theo đảo; chỉ đảo đang mở chạy giả lập; sửa các bộ nhớ dùng chung giữa các cảnh; mọi chữ người dùng
nhập đi qua `textContent` hoặc canvas; thư viện ngoài (React…) phục vụ từ chính hub, không từ cdnjs.

### A5. Các luồng chính

**Đăng nhập lần đầu (US-01)**

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant H as Hub
  participant G as Google
  B->>H: GET /auth/login
  H->>B: chuyển tới Google (state, nonce, PKCE)
  B->>G: chọn tài khoản
  G->>B: chuyển về /auth/callback?code
  B->>H: GET /auth/callback
  H->>G: đổi code lấy ID token
  H->>H: kiểm token; kiểm không bị khoá / đang trong hạn chờ sau khi xoá; tạo user; gọi "đảm bảo có đảo" (B3)
  H->>B: cookie phiên __Host-, chuyển về /
```

**Nối máy (US-09)**

```mermaid
sequenceDiagram
  participant C as CLI trên máy
  participant H as Hub
  participant B as Trình duyệt (đã đăng nhập)
  C->>H: POST /api/v1/device/start {name, os, connector}
  H->>C: device_code, user_code, verification_uri
  C->>C: hiện URL hub và mã; mở trình duyệt tới /device (không kèm mã)
  B->>H: gõ mã ở /device
  H->>B: trang duyệt: tên máy, hệ điều hành, nơi gửi, tuổi yêu cầu
  B->>H: POST /device/approve (phiên + CSRF)
  C->>H: POST /api/v1/device/token (hỏi lại mỗi 5 giây)
  H->>C: token máy, token chỉ-xem, accountSecret, tên đảo
  C->>C: in "Đã nối vào đảo <tên đảo>" để người dùng tự đối chiếu
  H->>B: thông báo "có máy mới"
```

**Từ agent tới người xem (US-06, US-10)**

```mermaid
sequenceDiagram
  participant A as Agent
  participant K as terrarium-hook
  participant D as Daemon
  participant H as Hub
  participant V as Người xem đảo X
  A->>K: PreToolUse (stdin)
  K->>D: {ev, sid, aid, tool, cwd}
  Note over K: không in gì, exit 0
  D->>D: dịch, băm khoá, gộp (≤ 2 lần/giây)
  D->>H: POST /api/v1/agents (ảnh chụp của máy)
  H->>H: kiểm gói, gộp các máy, dựng khung island một lần
  H->>V: SSE island (≤ 1 lần/giây)
```

**Lưu layout (US-08):** editor `PUT /api/v1/me/layout {baseRev, layout}` → hub kiểm quyền, hạn mức, cỡ → worker kiểm
luật → ghi SQLite trong một giao dịch (bản hiện tại thành bản trước) → World cập nhật `rev` → người xem nhận
`island` có `rev` mới và tải `GET /api/v1/islands/X/layout?rev=N`.

---

## B. Database

SQLite qua `node:sqlite`, một file, chế độ WAL. Mọi truy cập qua `hub/data.js`. Schema tạo mới hoàn toàn (Q9), phiên
bản schema lưu ở `PRAGMA user_version`.

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
PRAGMA synchronous = FULL;        -- ghi ít, ưu tiên bền; các lần "chạm" được gom theo lô (B3)
```

### B1. Sơ đồ quan hệ

```mermaid
erDiagram
  users ||--o| islands : "có một"
  islands ||--o{ devices : "nối"
  users ||--o{ sessions : "đăng nhập"
  users ||--o| waitlist : "chờ"
  users ||--o{ notices : "nhận"
  islands ||--o| layouts : "layout"
  islands ||--o| layout_drafts : "nháp"
  islands ||--o{ reports : "bị báo cáo"
  name_pool }o--o| islands : "tên mặc định"
```

### B2. Bảng

```sql
-- Người dùng. Vai trò admin KHÔNG lưu ở đây: tính từ HUB_OWNER_EMAILS ở mỗi request.
CREATE TABLE users (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,   -- không dùng lại id (nhật ký, AAD)
  google_sub         TEXT    NOT NULL UNIQUE,
  email              TEXT    NOT NULL,          -- chỉ hub và admin thấy
  account_secret_enc BLOB    NOT NULL,          -- AES-256-GCM bằng HUB_SECRET_KEY, AAD = 'acct:' || id
  signup_ip          TEXT,                      -- xoá sau 30 ngày
  created_at         INTEGER NOT NULL,
  last_seen_at       INTEGER NOT NULL           -- lần cuối gọi hub khi đã đăng nhập (ghi theo lô)
) STRICT;

-- Dấu theo tài khoản Google, tồn tại cả khi dòng users đã bị xoá. Khoá là HMAC(HUB_SECRET_KEY, google_sub),
-- nên không lưu lại danh tính của người đã xoá tài khoản.
CREATE TABLE sub_marks (
  sub_hash TEXT    PRIMARY KEY,
  kind     TEXT    NOT NULL CHECK (kind IN ('banned','deleted')),
  reason   TEXT,
  at       INTEGER NOT NULL,
  until    INTEGER                              -- 'deleted': hết hạn chờ đăng ký lại; 'banned': NULL = tới khi mở khoá
) STRICT;

-- Đảo: mỗi người tối đa một.
CREATE TABLE islands (
  id             TEXT    PRIMARY KEY,           -- 16 ký tự base32 ngẫu nhiên, dùng trong link /i/<id>
  user_id        INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name           TEXT    NOT NULL,
  name_key       TEXT    NOT NULL UNIQUE,       -- tên đã chuẩn hoá để so trùng
  color          TEXT    NOT NULL,
  hidden_at      INTEGER,                       -- admin ẩn
  hidden_reason  TEXT,
  private_at     INTEGER,                       -- chủ bật "riêng tư lúc này" (cả đảo)
  paired_once    INTEGER NOT NULL DEFAULT 0,    -- đã từng nối máy
  created_at     INTEGER NOT NULL,
  last_active_at INTEGER NOT NULL,              -- lần cuối có máy gửi (ghi theo lô)
  rename_day     INTEGER NOT NULL DEFAULT 0,    -- ngày (UTC) của bộ đếm đổi tên
  rename_count   INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE INDEX islands_last_active ON islands(last_active_at);

-- Kho tên sinh sẵn (nạp một lần từ file trong repo; nhiều hơn trần đảo để luôn còn tên trống).
CREATE TABLE name_pool (
  name_key TEXT PRIMARY KEY,
  name     TEXT NOT NULL
) STRICT;

-- Tên vừa bị bỏ: không ai lấy được cho tới khi hết hạn (chống mạo danh).
CREATE TABLE name_holds (
  name_key TEXT    PRIMARY KEY,
  until    INTEGER NOT NULL
) STRICT;

-- Layout đã áp dụng. Không có dòng = đảo theo layout mặc định.
CREATE TABLE layouts (
  island_id TEXT    PRIMARY KEY REFERENCES islands(id) ON DELETE CASCADE,
  rev       INTEGER NOT NULL,
  doc       TEXT,                               -- JSON; NULL = về mặc định
  prev_rev  INTEGER,
  prev_doc  TEXT,                               -- bản trước lần Xong gần nhất
  saved_at  INTEGER NOT NULL
) STRICT;

-- Nháp của editor, tách riêng để dòng layout không phình khi tự lưu.
CREATE TABLE layout_drafts (
  island_id TEXT    PRIMARY KEY REFERENCES islands(id) ON DELETE CASCADE,
  base_rev  INTEGER NOT NULL,
  doc       TEXT    NOT NULL,
  tab       TEXT    NOT NULL,                   -- tab đang giữ khoá
  at        INTEGER NOT NULL                    -- khoá hết hiệu lực sau 60 giây không tự lưu
) STRICT;

-- Máy đã ghép, thuộc về đảo: đảo bị xoá (chủ xoá tài khoản, admin xoá, reaper gỡ) thì máy và token đi theo.
CREATE TABLE devices (
  id              TEXT    PRIMARY KEY,
  island_id       TEXT    NOT NULL REFERENCES islands(id) ON DELETE CASCADE,
  name            TEXT    NOT NULL,
  os              TEXT    NOT NULL CHECK (os IN ('macos','windows','linux','other')),
  connector_ver   TEXT    NOT NULL,
  vendors         TEXT    NOT NULL DEFAULT '',  -- hãng đã thấy, chỉ để hỗ trợ
  token_hash      TEXT    NOT NULL UNIQUE,      -- SHA-256 của token gửi trạng thái
  view_token_hash TEXT    UNIQUE,               -- SHA-256 của token chỉ-xem
  created_at      INTEGER NOT NULL,
  last_used_at    INTEGER,
  revoked_at      INTEGER
) STRICT;
CREATE INDEX devices_island ON devices(island_id);

-- Mã ghép máy đang chờ duyệt (sống 10 phút).
CREATE TABLE device_codes (
  code_hash        TEXT    PRIMARY KEY,
  user_code        TEXT    NOT NULL UNIQUE,
  name             TEXT    NOT NULL,
  os               TEXT    NOT NULL,
  connector_ver    TEXT    NOT NULL,
  ip               TEXT,
  created_at       INTEGER NOT NULL,
  expires_at       INTEGER NOT NULL,
  approved_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  denied           INTEGER NOT NULL DEFAULT 0,
  last_poll_at     INTEGER
) STRICT;

-- Phiên đăng nhập trên trình duyệt. Chỉ lưu băm của cookie.
CREATE TABLE sessions (
  token_hash   TEXT    PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf         TEXT    NOT NULL,
  created_at   INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL                 -- last_seen_at + 30 ngày, và không quá 180 ngày từ created_at (FR-A7)
) STRICT;
CREATE INDEX sessions_user ON sessions(user_id);

-- Trạng thái tạm của bước đăng nhập Google (sống 10 phút).
CREATE TABLE login_states (
  state      TEXT    PRIMARY KEY,
  nonce      TEXT    NOT NULL,
  verifier   TEXT    NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

-- Danh sách chờ khi hub đủ đảo.
CREATE TABLE waitlist (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  joined_at  INTEGER NOT NULL,
  granted_at INTEGER                            -- đã có suất; đảo tạo ở lần ghé kế tiếp; mất suất sau 14 ngày
) STRICT;
CREATE INDEX waitlist_joined ON waitlist(joined_at);

-- Báo cáo đảo.
CREATE TABLE reports (
  id          INTEGER PRIMARY KEY,
  island_id   TEXT    NOT NULL REFERENCES islands(id) ON DELETE CASCADE,
  reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason      TEXT    NOT NULL CHECK (reason IN ('name','sign','abuse','other')),
  note        TEXT,                             -- tối đa 280 ký tự
  day         INTEGER NOT NULL,
  created_at  INTEGER NOT NULL,
  resolved_at INTEGER,
  resolved_by INTEGER,
  UNIQUE (island_id, reporter_id, day)
) STRICT;
CREATE INDEX reports_open ON reports(resolved_at, created_at);

-- Thông báo cho một người: máy mới, đảo sắp bị gỡ, đảo bị ẩn.
CREATE TABLE notices (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT    NOT NULL CHECK (kind IN ('device_added','removal_soon','island_hidden','island_unhidden',
                                          'island_renamed','island_deleted','island_granted')),
  data       TEXT,                              -- JSON nhỏ, không có dữ liệu nhạy cảm
  created_at INTEGER NOT NULL,
  read_at    INTEGER
) STRICT;
CREATE INDEX notices_user ON notices(user_id, read_at);

-- Nhật ký: không có khoá ngoại để còn lại sau khi tài khoản bị xoá; không chứa token hay mã.
CREATE TABLE audit (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  at       INTEGER NOT NULL,
  actor_id INTEGER,                             -- NULL = hệ thống
  action   TEXT    NOT NULL,
  target   TEXT,
  ip       TEXT,                                -- xoá sau 30 ngày, dòng giữ 180 ngày
  detail   TEXT
) STRICT;
CREATE INDEX audit_at ON audit(at);
```

### B3. Luật dữ liệu

- **Chuẩn hoá tên (`name_key`):** NFKC → chữ thường → bỏ dấu (NFD rồi bỏ dấu kết hợp, `đ` → `d`) → gộp khoảng trắng
  → bỏ khoảng trắng đầu cuối. Hai tên có cùng `name_key` là trùng (FR-N3).
- **Lấy tên mặc định:** chọn ngẫu nhiên trong `name_pool` một `name_key` chưa có trong `islands` và `name_holds`. Kho
  có ít nhất 4000 tên (ghép tính từ + danh từ từ hai danh sách đã duyệt), nên luôn còn tên trống với trần 1000 đảo.
- **Đổi tên:** trong một giao dịch: kiểm định dạng → kiểm từ cấm → kiểm bộ đếm ngày → kiểm `name_holds` → cập nhật
  (ràng buộc UNIQUE bắt trường hợp đua) → đưa tên cũ vào `name_holds` 7 ngày.
- **"Đảm bảo có đảo"** chạy trong một giao dịch ở mỗi lần gọi `GET /api/v1/me` (không chỉ lúc đăng nhập, vì phiên
  sống 30 ngày): đã có đảo → xong; có suất còn hạn → tạo đảo, xoá khỏi danh sách chờ; chưa có gì → nếu
  `số đảo + số suất còn hạn < HUB_MAX_ISLANDS` **và** không ai đang chờ chưa có suất thì tạo đảo, không thì vào cuối
  danh sách chờ. Nhờ vậy người mới không chen trước người đang chờ, và suất đã cấp không bị người khác lấy.
- **`removeIsland(id, lý do)`** là hàm duy nhất xoá đảo, dùng cho cả ba đường (chủ xoá tài khoản, admin xoá, reaper):
  trong một giao dịch nó đưa `name_key` vào `name_holds` 7 ngày, xoá dòng `islands` (layout, nháp, máy, báo cáo đi
  theo `ON DELETE CASCADE`), xoá mã ghép đang chờ của chủ, ghi `audit`; sau giao dịch nó gỡ đảo khỏi World, đẩy `rm`,
  đóng luồng chỉ-xem của các máy đó. Sau khi admin xoá đảo, chủ nhận đảo mặc định mới ở lần ghé kế tiếp
  qua "đảm bảo có đảo" (kèm thông báo `island_deleted`).
- **Khoá tài khoản** ghi vào `sub_marks` (`banned`), không ghi vào `users`, nên xoá tài khoản không xoá được án khoá.
  Người đang bị khoá không tự xoá tài khoản được. **Tự xoá tài khoản** để lại dấu `deleted` 7 ngày: trong thời gian
  đó tài khoản Google ấy không đăng ký lại được (chống xoá rồi tạo lại để lấy lại lượt đổi tên hay né báo cáo).
- **Chạm theo lô:** `devices.last_used_at`, `islands.last_active_at`, `sessions.last_seen_at` không ghi ở mỗi request.
  Hub giữ giá trị mới trong RAM và ghi một giao dịch mỗi 60 giây, mỗi dòng tối đa một lần mỗi 10 phút. Mất tối đa 10
  phút của các mốc này khi hub sập, chấp nhận được với các hạn 30 và 60 ngày.
- **`removeAccount(userId, lý do)`:** `removeIsland()` rồi `DELETE FROM users` (phiên, thông báo, danh sách chờ đi
  theo). Dùng cho hai đường: người dùng tự xoá (ghi dấu `deleted`, chờ 7 ngày mới đăng ký lại được) và reaper gỡ đảo
  không hoạt động (**không** ghi dấu: người đó quay lại là có ngay tài khoản và đảo mặc định mới). Nhờ vậy hub không
  giữ email của người đã bỏ đi. Sau khi xoá: đóng mọi luồng của người đó. Ngay sau mỗi lần xoá tài khoản, thu hồi máy hoặc khoá tài khoản, hub kích
  một lần sao lưu (gộp tối đa mỗi phút một lần), để bản sao lưu mới nhất không "hồi sinh" thứ vừa bị xoá (D5).
- **Cỡ:** layout trung bình ~14 KB × (hiện tại + trước + nháp) ≈ 42 KB mỗi đảo đã xây; 1000 đảo tối đa ~42 MB thông
  thường, trần lý thuyết 768 MB. Các bảng khác dưới 5 MB.
- **Chuyển schema:** mỗi bước là một hàm trong `data.js`, chạy trong giao dịch, tăng `user_version`; luôn sao lưu
  trước khi triển khai bản có bước mới.

---

## C. API

### C1. Quy ước chung

- Tiền tố `/api/v1`. JSON UTF-8. Thời gian là mili giây kể từ epoch.
- **Ba loại danh tính, không trộn:**

  | Loại | Mang bằng | Dùng cho |
  |---|---|---|
  | Phiên | cookie `__Host-tr_sess` (`HttpOnly; Secure; SameSite=Lax`) | Trình duyệt. Mọi request ghi cần thêm header `X-CSRF-Token` và `Origin` đúng origin của hub |
  | Token máy | `Authorization: Bearer trd_…` | Chỉ `POST /api/v1/agents` và tự thu hồi |
  | Token chỉ-xem | `Authorization: Bearer trv_…` | Chỉ hai endpoint `/api/v1/view/*`, chỉ đảo của chính chủ |

  Endpoint của máy không bao giờ đọc cookie; endpoint của trình duyệt không bao giờ nhận Bearer.
- **Lỗi:** `{ "error": { "code": "name_taken", "message": "…" } }`. Mã chung: `unauthenticated` 401, `forbidden` 403,
  `not_found` 404, `conflict` 409, `invalid` 422, `rate_limited` 429 (kèm `Retry-After`), `overloaded` 503.
- **Tương thích:** hub **bỏ qua** trường lạ trong thân request của máy (không từ chối), để connector mới chạy được với
  hub cũ và ngược lại. Trường thiếu thì dùng mặc định. Thay đổi phá vỡ thì lên `/api/v2`.
- **Giới hạn cỡ thân:** 16 KB cho mọi endpoint trừ lưu layout và nháp (256 KB).
- **Bộ nhớ đệm:** mọi câu trả lời của `/api` và `/auth` mang `Cache-Control: no-store`, trừ layout (C4) dùng
  `private, no-cache` + ETag: trình duyệt phải hỏi lại hub mỗi lần, nên layout không còn đọc được từ bộ nhớ đệm sau
  khi đăng xuất, bị khoá, hay đảo bị ẩn hoặc xoá.
- **Quay lại sau đăng nhập:** đường dẫn quay lại chỉ được là `/` hoặc `/i/<id đúng dạng>`; mọi giá trị khác bị bỏ.

### C2. Xác thực và trang

| Phương thức | Đường dẫn | Ai | Việc |
|---|---|---|---|
| GET | `/auth/login` | khách | Bắt đầu đăng nhập Google (state, nonce, PKCE). Không xin `access_type=offline` |
| GET | `/auth/callback` | khách | Hoàn tất; từ chối tài khoản đang bị khoá hoặc trong hạn chờ sau khi xoá; tạo tài khoản; đặt cookie phiên. Hub tự dựng có `HUB_ALLOWED_DOMAINS` khác `*` vẫn giới hạn theo tên miền và giữ cơ chế kiểm Workspace hôm nay (US-21) |
| POST | `/auth/logout` | phiên | Xoá phiên |
| GET | `/`, `/i/:id`, `/me`, `/device`, `/admin`, `/privacy`, `/terms` | | Trang HTML; `/i/:id` khi chưa đăng nhập thì qua đăng nhập rồi quay lại đúng đảo |
| GET | `/web/<file>` | | Script, stylesheet và thư viện của trang, `Cache-Control: no-cache` + ETag |

### C3. Tài khoản, tên, máy

| Phương thức | Đường dẫn | Việc | Trả về |
|---|---|---|---|
| GET | `/api/v1/me` | Thông tin của tôi; chạy "đảm bảo có đảo" (B3) | `{csrf, role, island:{id,name,color,rev,hidden,removalAt?} \| null, waitlist:{position} \| null, devices:[{id,name,os,connectorVer,createdAt,lastUsedAt}], notices:[…], limits:{renamesLeft, devicesLeft}}` |
| PATCH | `/api/v1/me/island` | Đổi tên và/hoặc màu `{name?, color?}` | `{island}`; lỗi `name_invalid` (kèm `reason`), `name_taken`, `name_held`, `rate_limited` |
| POST | `/api/v1/names/check` | Kiểm tên khi đang gõ `{name}` | `{ok:true}` hoặc `{ok:false, reason}` |
| POST | `/api/v1/me/notices/read` | Đánh dấu đã đọc `{ids}` | 204 |
| POST | `/api/v1/me/devices/:id/revoke` | Thu hồi một máy | 204; máy đó nhận 401 ở lần gửi kế tiếp, agent của nó biến mất |
| POST | `/api/v1/me/private` | Bật / tắt riêng tư cho cả đảo `{on}` | 204 |
| PATCH | `/api/v1/me/devices/:id` | Đổi tên máy `{name}` | 204 |
| POST | `/api/v1/me/delete` | Xoá tài khoản `{confirm:"<tên đảo>"}` | 204; xoá cookie. 403 nếu đang bị khoá |

`reason` của tên: `too_short`, `too_long`, `bad_chars`, `banned_word`, `taken`, `held`.

### C4. Đảo, layout, luồng

| Phương thức | Đường dẫn | Việc |
|---|---|---|
| GET | `/api/v1/stream?watch=<id>` | Luồng SSE duy nhất của tab (A3.2). `watch` tuỳ chọn. Từ chối khi vượt hạn mức luồng |
| POST | `/api/v1/watch` | `{sid, island \| null}`: đổi đảo đang xem của luồng `sid` (phải là luồng của chính phiên này). `null` = về danh sách, hub gửi lại khung `world`. Đảo bị ẩn hoặc không tồn tại: 404 |
| GET | `/api/v1/islands/:id/layout` | `{rev, layout \| null}` của bản hiện tại, `ETag: "<rev>"`, `Cache-Control: private, no-cache`; trình duyệt gửi `If-None-Match` và nhận 304 khi chưa đổi. Đảo bị ẩn: 404 trừ chủ và admin |
| GET | `/api/v1/me/layout` | `{rev, layout \| null, draft?:{baseRev, layout, tab, at}}` cho editor |
| PUT | `/api/v1/me/layout` | `{baseRev, tab, layout \| null}` → `{rev, issues?}`. 409 `conflict` (kèm `rev`, hoặc tab khác đang giữ nháp), 422 `invalid` (kèm `issues`), 429, 503 (hàng đợi kiểm đầy) |
| PUT | `/api/v1/me/layout/draft` | `{baseRev, tab, layout, takeover?}` → 204; 409 nếu tab khác đang giữ và không `takeover` |
| POST | `/api/v1/me/layout/draft/touch` | `{tab}` → 204: giữ khoá khi editor mở mà chưa có thay đổi (mỗi 20 giây) |
| DELETE | `/api/v1/me/layout/draft?tab=<tab>` | Bỏ nháp (Huỷ); 409 nếu tab khác đang giữ |
| POST | `/api/v1/islands/:id/report` | `{reason, note?}` → 204; một lần mỗi đảo mỗi ngày |

Khung `world` (mỗi đảo là một mảng để gọn): `{"islands":[[id, name, online, busy, color], …]}` (`color`: màu đảo chủ chọn, một trong 8 màu của bảng, không thì `null`; QA H-22).
Khung `island`:

```json
{
  "id": "k3m9…", "rev": 12, "state": "online",
  "agents": [
    { "key": "9f2c41aa0b7d3e55", "parent": null, "state": "tool", "toolKind": "edit", "zone": "A" },
    { "key": "1b77c0de5a90f312", "parent": "9f2c41aa0b7d3e55", "state": "waiting", "waitReason": "permission", "zone": "A" }
  ]
}
```

`state` của đảo: `online`, `offline`, `private`, `waking`, `unavailable` (bị ẩn hoặc đã xoá). Không có trường nào về hãng, model, máy hay mật danh.

### C5. Máy (connector)

**Ghép máy**

| Phương thức | Đường dẫn | Thân | Trả về |
|---|---|---|---|
| POST | `/api/v1/device/start` | `{name, os, connector}` | `{device_code, user_code, verification_uri, interval, expires_in}` |
| POST | `/api/v1/device/token` | `{device_code}` | `{status:"pending"}`, `{status:"denied"}`, hoặc `{token, viewToken, deviceId, islandId, islandName, accountSecret}` (đúng một lần) |
| POST | `/device/lookup` | form + CSRF `{user_code}` | Trang duyệt với tên máy, hệ điều hành, nơi gửi, tuổi yêu cầu. Sai mã 5 lần trong một giờ thì tài khoản bị chặn nhập mã một giờ |
| POST | `/device/approve`, `/device/deny` | form + CSRF, từ trang duyệt | chuyển về `/me` |
| POST | `/api/v1/device/private` | (Bearer token máy) `{on}` | 204; bật / tắt riêng tư cho cả đảo (lệnh `terrarium private on/off`) |
| POST | `/api/v1/device/revoke` | (Bearer token máy) | 204; dùng khi `disconnect` |

`verification_uri` luôn là `<origin của hub>/device`, không kèm mã; connector kiểm nó cùng origin với hub đã nhập
trước khi mở trình duyệt. Trang `/device` không nhận mã từ query string (SEC-11). Người chưa có đảo (đang chờ) không
ghép máy được. Sau khi nhận token, CLI in tên đảo vừa nối để người dùng đối chiếu; sai thì `disconnect`.

Token máy có đúng ba quyền: gửi trạng thái, bật tắt riêng tư, tự thu hồi. Token chỉ-xem chỉ đọc đảo của chính chủ,
bị thu hồi và hết hạn cùng lúc với token máy của máy đó.

**Gửi trạng thái**

```
POST /api/v1/agents
Authorization: Bearer trd_…
X-Terrarium-Instance: <16 hex, ngẫu nhiên mỗi lần daemon khởi động>
X-Terrarium-Connector: 1.4.0

{
  "v": 1,
  "seq": 4182,
  "vendors": ["claude", "codex"],
  "agents": [
    { "key": "9f2c41aa0b7d3e55", "parent": null,
      "state": "tool", "toolKind": "edit", "room": "5d0e9c3311aa42f0", "source": "hook" },
    { "key": "1b77c0de5a90f312", "parent": "9f2c41aa0b7d3e55",
      "state": "waiting_human", "waitReason": "permission", "room": "5d0e9c3311aa42f0", "source": "hook" }
  ]
}
```

| Trường | Kiểu | Luật |
|---|---|---|
| `v` | 1 | bắt buộc |
| `seq` | số nguyên ≥ 0 | tăng dần trong một `Instance`; 0 = daemon vừa khởi động |
| `vendors` | mảng enum | chỉ lưu vào `devices.vendors` |
| `agents` | mảng ≤ 32 | quá 32 thì hub cắt, không từ chối |
| `key`, `parent`, `room` | 16 ký tự hex | `parent` phải là một `key` trong cùng gói, không thì bỏ |
| `state` | `starting` `thinking` `tool` `talking` `waiting_human` `idle` `done` `error` | giá trị lạ → `idle` |
| `toolKind` | `read` `edit` `shell` `search` `web` `mcp` `subagent` `other` | chỉ khi `state = tool`; lạ → `other` |
| `waitReason` | `permission` `question` `input` | chỉ khi `waiting_human` |
| `source` | `hook` `transcript` | chỉ để thống kê |

Trả về: `200 {accepted:true, minConnector?:"1.2.0"}`; `200 {accepted:false, reason:"stale_seq", seq}`;
`200 {accepted:false, reason:"other_instance"}`; `401` (token sai, bị thu hồi, hết hạn, tài khoản bị khoá); `429`.
Khi đảo đang bật riêng tư, hub vẫn nhận gói (để biết máy còn online) nhưng bỏ `agents`.
Hub dựng lại từng agent từ các trường trên; mọi trường khác bị bỏ qua (SEC-8).

**Chỉ-xem cho hình nền** (Bearer `trv_…`): `GET /api/v1/view/stream` (SSE chỉ có `island` của chính chủ và `ping`),
`GET /api/v1/view/layout` (`{rev, layout}`).

### C6. Quản trị (phiên + là admin; mọi thao tác ghi `audit`)

| Phương thức | Đường dẫn | Việc |
|---|---|---|
| GET | `/api/v1/admin/islands?q=&cursor=` | Tìm đảo; có email chủ, số máy, ngày tạo, trạng thái |
| POST | `/api/v1/admin/islands/:id/hide` | `{reason}`; đảo biến khỏi danh sách; chủ nhận thông báo |
| POST | `/api/v1/admin/islands/:id/unhide` | |
| POST | `/api/v1/admin/islands/:id/rename` | Đặt lại tên bằng một tên từ kho; chủ nhận thông báo |
| POST | `/api/v1/admin/islands/:id/delete` | Xoá đảo (tài khoản còn) |
| GET | `/api/v1/admin/users?q=&cursor=` | Tìm người dùng theo email, kể cả người đang chờ hoặc không có đảo |
| POST | `/api/v1/admin/users/:id/ban`, `/unban` | `{reason}`; khoá thì cắt phiên, luồng và máy, ẩn đảo; ghi `sub_marks` |
| GET | `/api/v1/admin/reports?open=1&cursor=` | Danh sách báo cáo |
| POST | `/api/v1/admin/reports/:id/resolve` | |
| GET | `/api/v1/admin/audit?cursor=` | 200 dòng mỗi trang |

Admin không khoá hay xoá được admin khác.

### C7. Vận hành

| Đường dẫn | Ai | Việc |
|---|---|---|
| `GET /healthz` | công khai | `{ok:true}` khi vòng sự kiện và SQLite trả lời; không lộ số liệu |
| `GET /metrics` | Bearer `HUB_METRICS_TOKEN` | Số đảo, số chờ, số luồng, số người xem theo đảo (tổng), tốc độ nhận tin, khung đã ghi, 4xx/5xx/429, độ trễ vòng sự kiện p50/p99, RSS, số file đang mở, độ dài hàng đợi kiểm layout, tuổi bản sao lưu gần nhất |

### C8. Giới hạn tốc độ

Mọi giới hạn có hai khoá, theo tài khoản (hoặc máy) và theo IP (`CF-Connecting-IP`), và không bao giờ bị xoá toàn bộ
khi đầy bộ nhớ: bộ giới hạn bỏ các khoá ít dùng gần đây nhất (SEC-16).

| Việc | Giới hạn |
|---|---|
| Đăng nhập | 60 mỗi giờ mỗi IP |
| Tạo tài khoản mới | 5 mỗi ngày mỗi IP |
| Bắt đầu ghép máy | 30 mỗi giờ mỗi IP |
| Hỏi token ghép máy | 1 mỗi 5 giây mỗi mã |
| Gửi trạng thái | 4 mỗi giây mỗi máy (dồn tối đa 8); 8 mỗi giây mỗi tài khoản; toàn hub 1500 mỗi giây, vượt thì trả 429 cho phần vượt (NFR-R3) |
| Luồng SSE | 3 mỗi tài khoản, 20 mỗi IP (văn phòng và mạng di động dùng chung IP), 5000 toàn hub |
| Lưu layout | 30 mỗi giờ mỗi tài khoản; nháp 1 mỗi 2 giây |
| Kiểm tên | 2 mỗi giây mỗi tài khoản |
| Đổi tên | 3 mỗi ngày mỗi tài khoản |
| Báo cáo | 10 mỗi ngày mỗi tài khoản |
| Mọi thứ còn lại | 120 mỗi phút mỗi tài khoản hoặc IP |

---

## D. Hạ tầng

### D1. Sơ đồ triển khai

```mermaid
flowchart TB
  U["Người dùng · Connector"] -- HTTPS --> CFE["Cloudflare (miễn phí)<br/>TLS · chống DDoS · 1 luật rate-limit"]
  CFE -- "tunnel (4 kết nối ra)" --> CFD
  subgraph VPS["Một VPS Ubuntu 24.04 · 2 vCPU / 4 GB · không mở cổng vào"]
    CFD["cloudflared (ghim phiên bản)"] --> HUB["hub.service<br/>Node 24 · 127.0.0.1:4318"]
    HUB --- DBF[("/var/lib/terrarium/hub.sqlite")]
    STG["hub-staging.service · 127.0.0.1:4319<br/>DB, OAuth client, khoá riêng"]
    BK["backup.timer (hằng giờ)<br/>backup() → kiểm → zstd → age → rclone"]
    DBF -.-> BK
  end
  BK --> R2[("Cloudflare R2<br/>hourly/ 3 ngày · daily/ 30 ngày")]
  MON["Kiểm uptime bên ngoài<br/>+ kiểm 'sao lưu còn chạy'"] -.-> CFE
  BK -.-> MON
  ADM["Người vận hành"] -- "SSH qua Tailscale" --> VPS
```

### D2. Lựa chọn và lý do

| Hạng mục | Chọn | Vì sao |
|---|---|---|
| Biên | Cloudflare Tunnel, gói miễn phí | Máy chủ không mở cổng nào ra Internet; không phải lo chứng chỉ; hub đã hỗ trợ `HUB_TRUST_PROXY=cloudflare` |
| cloudflared | Ghim phiên bản ≥ 2026.10.7, tắt tự cập nhật | Bản 2026.10.3 từng giới hạn 250 luồng mỗi kết nối tunnel (khoảng 1000 tổng), dưới mức 2000 người xem của ta. Thử tải 2500 luồng trước mỗi lần nâng |
| Máy chủ | Vultr hoặc DigitalOcean, Singapore, 2 vCPU / 4 GB, khoảng 24 USD/tháng | Gần người dùng ở Việt Nam và châu Á; gồm 4–5 TB băng thông. Nếu lưu lượng thật lên quá 6 TB/tháng thì chuyển Hetzner Helsinki (20 TB, khoảng 17 EUR): người xem kết thúc ở biên Cloudflare nên trễ tới máy chủ ít ảnh hưởng SSE |
| Hệ điều hành | Ubuntu 24.04 LTS, `unattended-upgrades` | |
| Node | Node 24, tarball chính thức, kiểm SHA, ghim đúng bản | Node 22 hết hỗ trợ 30/4/2027. `node:sqlite` còn ở mức "đang phát triển": chạy toàn bộ test trước mỗi lần nâng Node. Hub cần ≥ 22.16 vì dùng `backup()` |
| Chạy tiến trình | systemd, không Docker | Hub không có package ngoài; hộp cát của systemd đủ |
| Sao lưu | Một script Node chạy **tiến trình riêng** (`tools/hub-backup.mjs`): `backup()` của `node:sqlite` ra file tạm → `PRAGMA integrity_check` trên bản sao → `zstd` → `age` (khoá công khai) → `rclone` lên R2. Hằng giờ, và ngay sau các thao tác xoá / thu hồi / khoá | Mã hoá ngay trên máy chủ; khoá riêng giữ ngoài máy chủ. Khoá R2 trên máy chủ **chỉ có quyền ghi**, việc xoá do luật vòng đời của R2 làm, nên máy chủ bị chiếm không đọc và không xoá được bản sao lưu cũ. Litestream bản 0.5 đã bỏ mã hoá phía khách nên chưa dùng |
| Bí mật | `/etc/terrarium/hub.env`, chủ root, quyền 0600, nạp bằng `EnvironmentFile=` | Không nằm trong repo, không nằm trong bản sao lưu |
| Staging | Dịch vụ thứ hai trên cùng máy, người dùng hệ thống riêng, `MemoryMax=512M`, cổng 4319, DB, OAuth client, khoá và tên miền riêng, đặt sau Cloudflare Access | Rẻ nhất mà vẫn tách dữ liệu. Staging không bao giờ chứa dữ liệu thật hay khoá thật. Thử tải và diễn tập khôi phục chạy trên VPS thuê theo giờ |
| Truy cập quản trị | SSH chỉ bằng khoá, không root, chỉ qua Tailscale | Không có cổng SSH công khai nên không cần fail2ban |

**Chi phí ước tính:** khoảng 25–30 USD mỗi tháng (VPS 24, tên miền, R2 0–3). Trường hợp xấu nhất về băng thông (7 TB)
khoảng 45–55 USD ở Singapore.

### D3. Dịch vụ systemd của hub

```ini
[Unit]
Description=Terrarium hub
After=network-online.target
Wants=network-online.target

[Service]
User=terrarium
Group=terrarium
WorkingDirectory=/opt/terrarium/current
ExecStart=/opt/node/bin/node hub/server.js
EnvironmentFile=/etc/terrarium/hub.env
StateDirectory=terrarium
Restart=always
RestartSec=2
StartLimitIntervalSec=0
UMask=0077
TimeoutStopSec=30
LimitNOFILE=65536

NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
RestrictNamespaces=yes
LockPersonality=yes
SystemCallFilter=@system-service
CapabilityBoundingSet=
# Không bật MemoryDenyWriteExecute: nó làm hỏng JIT của V8.

[Install]
WantedBy=multi-user.target
```

Cấu hình trong hub cần đổi cho hạ tầng này: `keepAliveTimeout` 120 giây (mặc định 5 giây của Node ngắn hơn thời gian
giữ kết nối của cloudflared, dễ sinh 502 lẻ tẻ; cần kiểm khi thử tải), `headersTimeout` 20 giây, `requestTimeout` 30
giây (không áp cho luồng SSE), hub chỉ nghe `127.0.0.1`. Hệ điều hành: `net.core.somaxconn=4096`; cloudflared chạy
với `LimitNOFILE=70000`.

Biến môi trường mới: `HUB_MAX_ISLANDS` (mặc định 1000), `HUB_STREAMS_TOTAL` (5000), `HUB_SESSION_DAYS` (30),
`HUB_DEVICE_IDLE_DAYS` (60), `HUB_ISLAND_IDLE_DAYS` (60). `HUB_SECRET_KEY` có thêm mã khoá (key id) để đổi khoá mà
không mất dữ liệu đã mã hoá: hub giải mã được bằng khoá cũ và mã hoá lại bằng khoá mới.

### D4. Cấu hình Cloudflare

- Tắt Rocket Loader, Email Obfuscation, Bot Fight Mode (chúng chèn script hoặc thách đố connector).
- Luật bộ nhớ đệm: chỉ `/web/*` được đệm; mọi đường dẫn khác (kể cả `/` và `/i/*`) bỏ qua bộ nhớ đệm.
- Một luật rate-limit miễn phí (theo IP) đặt cho `/auth/*` và `/api/v1/device/*`.
- Ping 25 giây của hub nằm dưới hạn đọc 125 giây của Cloudflare. Luồng SSE trả `Content-Type: text/event-stream`,
  `Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no` để tunnel không dồn đệm.
- Không để mã hay token trong URL: log của Cloudflare giữ cả query string (SEC-15).

### D5. Triển khai, lùi bản, khôi phục

| Việc | Các bước |
|---|---|
| Triển khai | Chạy sao lưu ngay → lấy tag vào `/opt/terrarium/releases/<bản>` → chạy test → đổi symlink `current` → `systemctl restart hub` (hub báo `restarting` cho các luồng) → kiểm `/healthz`, số luồng hồi lại, số lỗi |
| Lùi bản | Đổi symlink về bản trước → restart. Nếu bản mới đã chạy bước chuyển schema: khôi phục bản sao lưu trước triển khai |
| Khôi phục | VPS mới → cài Node, cloudflared, dịch vụ → lấy `hub.env` từ nơi cất giữ → tải bản sao lưu mới nhất, giải mã bằng khoá riêng, `PRAGMA integrity_check` → đặt file DB → **xoá toàn bộ bảng `sessions`** (mọi người đăng nhập lại) → trỏ tunnel sang máy mới → kiểm đăng nhập. Mục tiêu 2 giờ (NFR-R2) |
| Diễn tập khôi phục | Hằng quý, trên một VPS thuê theo giờ rồi huỷ: làm đúng các bước khôi phục, đăng nhập thử, ghi lại thời gian |
| Cất giữ bí mật | `hub.env` (gồm `HUB_SECRET_KEY`, bí mật OAuth) và khoá riêng `age` được cất ở trình quản lý mật khẩu của người vận hành, ngoài máy chủ. Mất `HUB_SECRET_KEY` là mất mọi chìa khoá mật danh, nên đây là bước bắt buộc trước khi mở công khai |
| Đổi bí mật | Sửa `hub.env` → restart → kiểm đăng nhập. `HUB_SECRET_KEY` đổi theo quy trình hai khoá |
| Sự cố | Bật "Under Attack" hoặc chặn ở biên → đọc journal và bảng `audit` → thu hồi token, đổi bí mật nếu nghi lộ → viết lại diễn biến |

Mất dữ liệu tối đa: 1 giờ với sao lưu hằng giờ (tốt hơn mức 24 giờ của NFR-R2). Việc xoá, thu hồi, khoá được sao lưu
gần như ngay, nên khôi phục không làm sống lại tài khoản đã xoá hay token đã thu hồi quá vài phút trước sự cố.

`CF-Connecting-IP` chỉ đáng tin vì hub chỉ nghe ở loopback và máy chủ không chạy phần mềm của ai khác; staging chạy
bằng người dùng hệ thống riêng và không có quyền gọi cổng của bản thật (luật tường lửa nội bộ theo người dùng).

### D6. Giám sát

| Tín hiệu | Nguồn | Báo khi |
|---|---|---|
| Hub còn sống | Kiểm `/healthz` từ ngoài, mỗi 3–5 phút | Hỏng 2 lần liền |
| Sao lưu còn chạy | Việc sao lưu gọi một URL "còn sống" sau mỗi lần xong | Quá 2 giờ không gọi |
| Vòng sự kiện | `/metrics` | p99 trên 200 ms trong 5 phút |
| Luồng xem | `/metrics` | Tụt quá 50% trong 1 phút, hoặc trên 90% hạn mức |
| Lỗi | `/metrics` | 5xx trên 1% trong 5 phút |
| Đĩa | Hệ điều hành | Trên 80% |

Log: journald, tối đa 500 MB, giữ 30 ngày; không có token, cookie, mã hay query string.

### D7. Phát hành connector

- Gói npm có scope, không phụ thuộc, không script cài đặt.
- Phát hành từ GitHub Actions bằng **trusted publishing** (OIDC, không có token lâu dài), kèm provenance; mỗi bản cần
  một người bảo trì duyệt bằng 2FA. Tài khoản npm bật "bắt buộc 2FA, không cho token".
- Người dùng kiểm bằng `npm audit signatures`. Tài liệu cài luôn ghi số phiên bản cụ thể.
- File chạy độc lập (Node SEA) và ký số cho macOS (Developer ID, notarize) để sau: SEA còn ở mức "đang phát triển".

### D8. Năng lực và điểm nghẽn

| Hạng mục | Giả định | Ước tính |
|---|---|---|
| RAM luồng SSE | 2000 luồng × ~28 KB (đo trên loopback) | ~60 MB |
| RAM World | 1000 đảo, tới 32 000 agent | ~10 MB |
| RAM tiến trình hub | | < 300 MB |
| RAM cloudflared | | 100–200 MB |
| CPU nhận tin | 400–600 POST mỗi giây | 10–15% một nhân |
| CPU phát tin | ~2000 lần ghi mỗi giây | vài % một nhân |
| Băng thông | thường 2–5 Mbit/s; xấu nhất ~50 Mbit/s (mọi người cùng xem đảo bận) | |

Điểm nghẽn đầu tiên dự đoán: vòng sự kiện bị chặn (bão kết nối lại sau restart, ghi SQLite đồng bộ một layout lớn,
parse JSON lớn) và cloudflared, không phải RAM. **Điều kiện trước khi mở công khai:** một bài thử tải 1000 đảo giả +
2500 luồng xem, chạy **xuyên qua tunnel**, đạt p99 vòng sự kiện dưới 100 ms.

---

## E. Đối chiếu yêu cầu bảo mật

| Yêu cầu | Cơ chế trong thiết kế | Cách kiểm |
|---|---|---|
| SEC-1 | Daemon không có đoạn code nào mở file đăng nhập hay gọi keychain của agent | Test tĩnh: danh sách đường dẫn cấm không xuất hiện trong mã; test chạy với thư mục giả |
| SEC-2 | Không có endpoint nào hub gọi xuống; phản hồi của hub chỉ có trường dữ liệu cố định; daemon bỏ qua trường lạ | Test: phản hồi chứa trường lạ, URL, lệnh → hành vi daemon không đổi |
| SEC-3 | Hook không in gì (Gemini: `{}`), exit 0, không đọc IPC, hạn 150 ms | Test: chạy hook với mọi loại sự kiện, daemon bật / tắt / treo; so stdout, mã thoát, thời gian |
| SEC-4, SEC-5 | Hook tự lọc; daemon dựng gói từ danh sách trường | **Test bí mật mồi:** payload chứa chuỗi đánh dấu ở mọi trường → chuỗi không có trên IPC (trừ `cwd`, `tool`), không có trên mạng, không có trên đĩa |
| SEC-6 | Khung `island` dựng từ danh sách trường, đổi `room` thành chữ cái | Test: khung không chứa `room`, `vendors`, `deviceId`, `source` |
| SEC-7 | Mọi route khai báo loại danh tính và kiểm chủ sở hữu trong handler | Test cho từng route: chưa đăng nhập, người khác, admin |
| SEC-8 | `ingest.js` và `layouts.js` dựng lại dữ liệu; có trần | Test gói quá cỡ, 1000 agent, kiểu sai, khoá lạ |
| SEC-9 | CSP `script-src 'self'` + Trusted Types; chữ người dùng qua `textContent` / canvas; thư viện tự phục vụ | Test tên đảo chứa thẻ HTML; kiểm header CSP |
| SEC-10 | Ba loại token tách quyền (token chỉ-xem sống và chết cùng token máy); băm ở hub; file 0600 ở máy; reaper thu hồi sau 60 ngày | Test token máy gọi API trình duyệt → 401; token chỉ-xem của máy đã thu hồi → 401 |
| SEC-11 | `/device` không nhận mã từ URL; trang duyệt hiện nơi gửi và tuổi; thông báo `device_added` | Test `/device?code=…` không điền mã |
| SEC-12 | Quyền cho mọi request tới cổng điều khiển (header của CLI hoặc cookie phiên web riêng); cổng chỉ-xem ở tên host khác | Test gọi `/snapshot` không có bí mật → 401, ở cả hai chế độ |
| SEC-13 | D7; không có mã tự cập nhật | Kiểm `package.json` không có `dependencies`, không có script `install` |
| SEC-14 | Không xin `access_type=offline`; khoá ở `hub.env`; sao lưu mã hoá bằng `age`, vòng đời 30 ngày | Kiểm tham số đăng nhập; diễn tập khôi phục |
| SEC-15 | Dòng log chỉ có phương thức, đường dẫn không query, mã trả về, thời gian | Test gửi request có token ở mọi chỗ, quét log |
| SEC-16 | C8; bộ giới hạn bỏ khoá ít dùng thay vì xoá hết | Test 100 000 khoá khác nhau không làm mất giới hạn của khoá đang bị chặn |
| SEC-17 | `removeIsland()` + `ON DELETE CASCADE`; sao lưu ngay sau khi xoá; vòng đời R2 30 ngày | Test xoá tài khoản, admin xoá đảo, reaper gỡ: đếm dòng ở mọi bảng, token cũ → 401 |
| SEC-18 | Điều kiện của bước mở công khai | |

## F. Điểm còn mở

1. **Thứ tự hãng và Gemini:** Gemini CLI đã được thay bằng Antigravity CLI cho người dùng miễn phí từ 18/6/2026. Đề
   xuất: Claude → Codex → OpenCode → Gemini / Antigravity (kiểm lại lúc làm). **Anh PO duyệt 23/11.**
2. **"Gỡ đảo" là xoá hết**, gồm đảo, layout và cả tài khoản (FR-A9). **Anh PO duyệt 24/11.**
3. **Đưa layout local lên hub (FR-C10):** token máy chỉ có quyền gửi trạng thái, nên việc này làm qua trình duyệt:
   `connect` xuất layout ra một file, mở trang hub có nút "Nhập layout" để người dùng chọn file đó. Hub kiểm như
   một lần lưu bình thường.
4. **OpenCode:** chọn API plugin V1 hay V2 lúc làm; tên sự kiện mới kiểm cho V1.
5. **Windows:** cách chạy lệnh hook khác nhau theo hãng (Git Bash, PowerShell, `commandWindows`); cần một lượt thiết
   kế riêng khi tới bước Windows.
6. **Nhãn khu sau khi hub khởi động lại:** chữ cái cấp theo thứ tự thấy lần đầu trong RAM, nên có thể đổi sau
   restart. Chấp nhận, hoặc lưu bảng nhãn vào SQLite nếu thấy khó chịu.
7. **Kho tên:** hai danh sách từ (tính từ, danh từ) cần được duyệt tay trước khi sinh 4000 tên.
8. **Điều khoản và chính sách riêng tư:** cần người chịu trách nhiệm pháp lý của bên vận hành duyệt.
9. **Các con số là đề xuất:** 5 máy mỗi tài khoản, 3 luồng mỗi tài khoản, 30 lần lưu mỗi giờ, định dạng tên.

**Quyết định người viết chọn khi sửa sau review. Anh PO đã duyệt cả tám điểm ngày 23/11:**

10. **Riêng tư ẩn cả đảo trên mọi máy và giữ tới khi tắt** (trước đây là theo từng máy).
11. **Admin xoá đảo:** chủ nhận đảo mặc định mới ở lần ghé kế tiếp (reaper thì xoá cả tài khoản, xem điểm 2). Muốn chặn hẳn thì admin khoá
    tài khoản.
12. **Tự xoá tài khoản rồi đăng ký lại:** phải chờ 7 ngày. Tài khoản đang bị khoá không tự xoá được và không đăng
    ký lại được cho tới khi admin mở khoá.
13. **Chống giữ chỗ:** mỗi IP tạo tối đa 5 tài khoản mới mỗi ngày; đảo chưa từng nối máy, chưa từng sửa và chủ không
    ghé 14 ngày thì bị gỡ (sớm hơn mức 60 ngày).
14. **Suất từ danh sách chờ** hết hạn sau 14 ngày không ghé.
15. **Biển tên trong layout** qua cùng bộ lọc từ cấm như tên đảo.
16. **Phiên đăng nhập** ngoài luật 30 ngày không dùng còn có trần 180 ngày kể từ lúc đăng nhập.
17. **`accountSecret` không đổi khi thu hồi một máy.** Máy bị mất vẫn giữ chìa khoá mật danh; riêng nó không dùng
    được vào việc gì vì người xem không bao giờ nhận mật danh, nhưng cần ghi trong chính sách.
