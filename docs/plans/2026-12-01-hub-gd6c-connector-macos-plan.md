# Hub GĐ6c: connector chế độ Hub trên macOS — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Một lệnh nối máy Mac vào hub: chương trình tự chạy nền, gửi trạng thái agent của mọi hãng lên đảo của
người dùng, hình nền hiện đảo trên hub, và một lệnh đưa máy về chế độ Local sạch sẽ.

**Architecture:** Cùng một chương trình (`server.js` và `lib/`) chạy ở hai chế độ ghi trong `config.json`. `connect`
chép chương trình vào một thư mục cố định, ghép máy với hub, cài hook (plan 6-0) và đăng ký một LaunchAgent. Ở chế
độ Hub, tiến trình nền gửi gói v1 (plan 6a Task 8b), tắt trang và editor local, và mở thêm một cổng chỉ-xem phát lại
đảo của mình từ hub cho app hình nền.

**Tech Stack:** Node ≥ 18 trên máy người dùng, `launchctl`, gói npm không phụ thuộc.

**Spec:** `docs/specs/2026-11-23-hub-gd6-requirements.md` (FR-C1–C4, C9–C15, FR-S6; NFR-P5; SEC-2, 10, 12, 13, 19) và
`docs/specs/2026-11-23-hub-gd6-system-design.md` (A2.3–A2.5, C5, D7).

**Cần trước:** GĐ6-0 (hook, bảng agent, quyền cho API trên máy) và GĐ6a (hub v1; `lib/publisher.js` gửi gói v1; lệnh
`join`, `private`, `leave` đã nói chuyện với hub v1) đã qua cổng. Phần nhập layout cần GĐ6b.

**Quy trình:** `docs/workflow.md`, cỡ L, hai đợt.

## Global Constraints

- Mọi ràng buộc chung của plan 6-0 vẫn áp dụng (Node ≥ 18, không phụ thuộc, hook im lặng, không đụng thư mục thật khi
  test, không đọc file đăng nhập của agent).
- Gói npm: có scope, `"dependencies"` rỗng, **không** có script `preinstall`, `install`, `postinstall`, `prepare`.
  Tên gói do anh PO chốt trước Task 1 (plan dùng tạm `@ai-terrarium/cli`; cần sở hữu scope trên npm).
- Không tự cập nhật: không đoạn code nào tải hay chạy mã từ mạng. Cập nhật là người dùng chạy lại `connect`.
- Hub không điều khiển được máy: tiến trình nền chỉ đọc các trường đã biết trong phản hồi của hub; `Retry-After`
  kẹp 300 giây; layout nhận về ≤ 262144 byte; khung SSE ≤ 65536 byte; quá cỡ thì bỏ.
- Token máy, token chỉ-xem, `deviceSecret`, `accountSecret`: chỉ nằm trong `config.json` quyền 0600 trong thư mục
  0700; không bao giờ vào log, vào URL, vào trình duyệt.
- Ở chế độ Hub, file layout local (`island-layout.json`) không bị đọc để vẽ và không bị ghi.
- Tiến trình nền khi rảnh: dưới 1% CPU, dưới 80 MB RAM (NFR-P5).
- Chữ của CLI bằng tiếng Anh. Chữ trên trang qua `tr()` đủ 7 ngôn ngữ.
- `launchctl` thật không bao giờ được gọi trong test: mọi lời gọi đi qua một hàm `run(argv)` tiêm được.

## Review Focus

1. **`connect` chạy lại, chạy dở, chạy trên máy đã có bản cũ** (đã nối rồi; mất mạng giữa lúc ghép; người dùng từ
   chối cài hook; LaunchAgent cũ còn đó; Node đã đổi đường dẫn): mỗi lần chạy đưa máy về một trạng thái nhất quán,
   không sinh hai tiến trình nền, không để lại token mồ côi trên hub. Test ở Task 2, 3.
2. **Hub không tới được hoặc từ chối** (mất mạng hàng giờ; 401 vì token bị thu hồi hoặc hết hạn; 429): tiến trình
   nền không ngốn CPU, không ghi log dồn dập, tự nối lại; 401 thì dừng gửi và báo rõ trong `status`. Test ở Task 4.
3. **Hai tiến trình nền trên một máy** (plugin Claude Code bật một cái, LaunchAgent bật một cái): chỉ một cái giữ
   cổng và socket; cái kia chờ và tiếp quản khi cái đầu thoát. Test ở Task 3.
4. **`disconnect` khi hub không tới được:** máy vẫn về Local, token bị xoá khỏi máy, người dùng được nhắc thu hồi
   trên hub. Test ở Task 2.
5. **Trang chỉ-xem nhận dữ liệu xấu từ hub** (tên có thẻ HTML, layout hỏng, khung quá cỡ): hình nền giữ cảnh cuối,
   không chạy script, không gọi được API điều khiển. Test ở Task 5.

---

## Sơ đồ file

| File | Trách nhiệm | Trạng thái |
|---|---|---|
| `package.json` (gốc repo) | Gói npm: tên, `bin`, `files`, `engines` | mới |
| `bin/terrarium.js` | Điểm vào của lệnh `terrarium` | mới |
| `lib/app-install.js` | Chép chương trình vào `~/.claude-terrarium/app/`, ghi phiên bản và đường dẫn Node | mới |
| `lib/launchd.js` | Dựng, nạp, gỡ LaunchAgent | mới |
| `lib/mode.js` | Đọc và đổi chế độ `local` / `hub`; các bước `connect`, `disconnect` | mới |
| `lib/terrarium-config.js` | Lệnh `connect`, `disconnect`, `uninstall`; `status`, `doctor` mở rộng | sửa |
| `lib/view-relay.js` | Cổng chỉ-xem: phát lại luồng và layout của đảo mình từ hub | mới |
| `web/view-boot.js` | Khởi động trang ở chế độ chỉ-xem | mới |
| `server.js` | Rẽ nhánh theo chế độ; bật cổng chỉ-xem; khoá một tiến trình | sửa |
| `wallpaper/Sources/LiveWallpaper/*.swift` | Chọn URL theo chế độ | sửa |
| `.github/workflows/publish.yml` | Phát hành npm bằng trusted publishing | mới |

`config.json` sau plan này:

```js
{ mode: 'local' | 'hub',
  // chỉ khi mode === 'hub':
  hub, token, viewToken, deviceId, islandId, islandName, accountSecret, deviceSecret,
  viewPort: number,          // cổng chỉ-xem, chọn ngẫu nhiên lúc connect
  app: { version, node, dir } }
```

---

## Đợt 1: gói, cài đặt, hai chế độ, chạy nền

### Task 1: Gói npm và lệnh `terrarium`

**Files:**
- Create: `package.json`, `bin/terrarium.js`, `.npmignore` không cần (dùng `files`)
- Test: `tests/package.test.mjs`

**Interfaces:**
- `package.json`: `name` (do anh PO chốt), `version` bằng `.claude-plugin/plugin.json`, `license: "MIT"`,
  `engines: {node: ">=18"}`, `bin: {terrarium: "bin/terrarium.js"}`, `files: ["bin", "hook", "lib", "web", "wallpaper/Package.swift", "wallpaper/Sources", "wallpaper/build.sh",
  "server.js", "claude-office.html", "claude-assets.html", ".claude-plugin/plugin.json", "LICENSE", "README.md"]`
  (mã nguồn app hình nền đi cùng để `terrarium wallpaper build` chạy được từ bản cài npm, FR-C11; trước khi viết,
  liệt kê `wallpaper/` và sửa ba đường dẫn này cho đúng tên file thật; thư mục build của Swift không được đóng gói),
  không có `dependencies`, `devDependencies`, `scripts`.
- `bin/terrarium.js`: `#!/usr/bin/env node`, gọi `require('../server.js').cli(process.argv.slice(2))`. `server.js`
  xuất `cli(argv) → Promise<number>` (tách từ phần xử lý lệnh con của `main()`); không có lệnh con thì chạy server
  như hôm nay.

- [ ] **Step 1: Test đỏ:**

```js
test('package.json has no dependencies and no install-time scripts', () => {
  const p = JSON.parse(fs.readFileSync('package.json', 'utf8'))
  for (const k of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies', 'scripts'])
    assert.ok(!p[k] || Object.keys(p[k]).length === 0, k)
})
test('the package version equals the plugin version', ...)
test('npm pack --dry-run --json lists only the whitelisted paths and no test, tool, doc or hub file', ...)
test('no packed file requires a module outside node: and the package itself', ...)   // quét require/import
test('terrarium status runs through bin/terrarium.js with a temp HOME', ...)
test('node server.js <cmd> still works exactly as before', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh (`npm` có sẵn cùng Node; test bỏ qua có ghi chú nếu máy không có `npm`).
- [ ] **Step 5: Commit** `feat: an npm package with a terrarium command and no dependencies`

### Task 2: `connect` và `disconnect`

**Files:**
- Create: `lib/app-install.js`, `lib/mode.js`
- Modify: `lib/terrarium-config.js`, `server.js`
- Test: `tests/app-install.test.mjs`, `tests/mode.test.mjs`

**Interfaces:**
- `app-install.js`: `installApp(dir, {from, version, execPath}) → {dir, version, node}`: chép các đường dẫn trong
  `files` của `package.json` từ `from` vào `<dir>/app.new/`, kiểm đủ file, rồi `rename` thành `<dir>/app/` (bản cũ
  chuyển sang `<dir>/app.old/` rồi xoá). `appState(dir, {from}) → 'missing' | 'current' | 'older' | 'newer' |
  'broken'`.
- `mode.js`:
  - `connect(deps, {hub, yes, vendors}) → Promise<number>` (mã thoát)
  - `disconnect(deps, {removeHooks}) → Promise<number>`
  - `uninstall(deps) → Promise<number>`
  - `deps = {dir, home, repoRoot, execPath, fetch, log, ask, openBrowser, run, now}`.
- Lệnh: `terrarium connect [--hub <url>] [--yes] [--no-hooks] [--no-start]`,
  `terrarium disconnect [--remove-hooks]`, `terrarium uninstall`. Lệnh cũ `join <hub>` thành tên khác của
  `connect --hub <hub>`. Nút "Nối hub" trên trang local (qua `/api/join`) chạy đúng các bước của `connect` trừ bước
  hỏi trên TTY (trang đã hỏi) và bước cài hook (trang hiện câu "chạy `terrarium hooks install` để thấy agent của
  hãng khác"); nó có đăng ký chạy nền.
- Cấu hình cũ có `token` mà không có `mode` (máy đã ghép từ thời 6a) được đọc như `mode: 'hub'`.

Các bước của `connect`, theo thứ tự; mỗi bước xong mới sang bước sau; lỗi ở bước nào thì in bước đó và dừng, các
bước trước giữ nguyên (chạy lại `connect` sẽ làm tiếp):
1. In `Hub: <url>` (mặc định `DEFAULT_HUB`), kiểm `validHubUrl`. Không `--yes` thì hỏi xác nhận.
2. `installApp`.
3. Đã có `token` trong cấu hình và `GET <hub>/api/v1/device/me` trả 200 → bỏ qua ghép máy (không dò bằng một gói
   rỗng: gói `seq` 0 từ một tiến trình mới sẽ xoá agent đang hiện và đẩy tiến trình nền đang chạy vào chờ). Ngược lại: `join` (plan 6a
   Task 8b), in `Connected to island "<tên>"`.
4. Sinh `deviceSecret` nếu chưa có; chọn `viewPort` trống nếu chưa có; ghi `mode: 'hub'`.
5. Trừ khi `--no-hooks`: `hooks install` (plan 6-0 Task 8) cho các hãng dò thấy, với đúng màn hình liệt kê file và
   câu hỏi đồng ý. Người dùng từ chối thì ghi một dòng "agents are shown from transcripts only" và đi tiếp.
6. Có file layout local khác mặc định → chép ra `~/Downloads/terrarium-layout.json` (không ghi đè: thêm số), in
   `Your local layout was saved to <path>. Import it at <hub>/build`.
7. Trừ khi `--no-start`: `launchd.install` (Task 3).
8. In `status`.

Các bước của `disconnect`: (1) `launchd.remove`; (2) gọi `POST /api/v1/device/revoke`: lỗi mạng thì in `Could not
reach the hub. Revoke this machine at <hub>/me`; (3) xoá khỏi cấu hình: `hub, token, viewToken, deviceId, islandId,
islandName, accountSecret, viewPort`, đặt `mode: 'local'`, giữ `deviceSecret`; (4) hook được giữ nguyên vì chế độ Local vẫn dùng chúng; chỉ khi có
`--remove-hooks` mới gọi `hooks uninstall`; (5) in `This machine is in local mode`.

`uninstall`: `disconnect`, rồi `hooks uninstall` mọi hãng, rồi xoá `<dir>/app`, `<dir>/bin`, `<dir>/run`. Không xoá
`config.json`, `island-layout.json` và các file layout.

- [ ] **Step 1: Test đỏ:**

```js
test('installApp swaps the app dir atomically and a crash mid-copy leaves the old app in place', ...)
test('appState tells missing, current, older, newer and broken (a file missing)', ...)
test('connect prints the hub URL before anything is written and stops on No', ...)
test('connect on a machine that is already paired does not pair again', ...)
test('connect interrupted after pairing resumes at the next step when run again', ...)
test('declining hooks still ends in hub mode with a note', ...)
test('a local layout is exported once, not overwritten, and only when it is not the default', ...)
test('disconnect with the hub unreachable still clears every hub secret and says where to revoke', ...)
test('disconnect keeps deviceSecret and the hooks; the config has mode local and no token', ...)
test('uninstall restores every agent config file and leaves config.json and the layout files', ...)
test('no secret appears in anything connect, disconnect or status prints', ...)   // quét toàn bộ đầu ra
test('connect --hub with http on a non-loopback host is refused', ...)
test('connect on a paired machine checks the token with device/me and sends no packet', ...)
test('join <hub> behaves as connect --hub <hub>', ...)
test('a config with a token and no mode is treated as hub mode', ...)
test('disconnect --remove-hooks also restores the agents’ config files', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh. **Step 5: Commit** `feat: connect and disconnect switch a machine between modes`

### Task 3: Chạy nền bằng LaunchAgent, một tiến trình duy nhất

**Files:**
- Create: `lib/launchd.js`
- Modify: `server.js`, `hooks/register.ts`, `wallpaper/Sources/LiveWallpaper/ServerSupervisor.swift`
- Test: `tests/launchd.test.mjs`, `tests/server-single.test.mjs`

**Interfaces:**
- `launchd.js`: `LABEL = 'click.openlabs.terrarium'`; `plist({node, script, logDir}) → string`;
  `install({home, node, script, run}) → Promise<void>`; `remove({home, run}) → Promise<void>`;
  `state({home, run}) → 'loaded' | 'not_loaded' | 'no_plist'`.
- Plist: `ProgramArguments = [node, script]`, `RunAtLoad`, `KeepAlive = true`,
  `ThrottleInterval = 10`, `ProcessType = Background`, `StandardOutPath` và `StandardErrorPath` trong
  `~/Library/Logs/Terrarium/`, `EnvironmentVariables = {PORT: '4317'}`. File ở
  `~/Library/LaunchAgents/click.openlabs.terrarium.plist`, quyền 0644.
- Lệnh: `launchctl bootout gui/<uid>/<LABEL>` (bỏ qua lỗi "không có") rồi `launchctl bootstrap gui/<uid> <plist>`.
- `script` là `<dir>/app/server.js`; `node` là `config.app.node`.
- **Không dùng file pid.** Cổng điều khiển là khoá, như hôm nay: tiến trình không giành được cổng thì **chờ và thử
  lại mỗi 10 giây** (`listenWithRetry`, `server.js:308-322`), và tự tiếp quản khi tiến trình đang giữ cổng thoát. Chỉ
  tiến trình giữ cổng mới nghe socket hook, chạy publisher và mở cổng chỉ-xem (theo plan 6-0 Task 5). File pid bị
  loại vì sau khi máy khởi động lại, số pid cũ có thể thuộc về một tiến trình khác đang sống, và vì tiến trình thua
  mà thoát thì không ai tiếp quản khi tiến trình thắng chết.
- Plist dùng `KeepAlive = true`: launchd luôn giữ một bản sống; bản đó chờ cổng nếu plugin hay app hình nền đã bật
  một bản khác.
- `hooks/register.ts`: nếu file `~/Library/LaunchAgents/click.openlabs.terrarium.plist` tồn tại thì **không** bật
  `server.js` nữa (LaunchAgent lo); không có thì bật như hôm nay.
- `ServerSupervisor` của app hình nền: có plist đó thì không tự bật server, chỉ dò.

- [ ] **Step 1: Test đỏ:**

```js
test('the plist names the absolute node and script, logs under Library/Logs, and has no secret', ...)
test('a path with a space, an ampersand or a quote is XML-escaped', ...)
test('install boots out an old job before bootstrapping, and tolerates "not loaded"', ...)
test('remove deletes the plist and boots the job out', ...)
test('launchctl is only ever reached through run()', ...)          // run giả ghi lại argv
test('a second server waits, holds no hook socket, and takes over within 10 s of the first one exiting', ...)
test('the plugin does not spawn a server when the LaunchAgent plist exists', ...)
test('no pid file is written anywhere', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh.
- [ ] **Step 5: Thử tay trên Mac thật:** `connect --hub <hub dev>`; `launchctl print gui/$UID/click.openlabs.terrarium`
  thấy đang chạy; `kill` tiến trình, sau 10 giây nó sống lại; đăng xuất và đăng nhập lại macOS, nó tự chạy; mở một
  phiên Claude Code có plugin, không có tiến trình thứ hai.
- [ ] **Step 6: Commit** `feat: a LaunchAgent keeps one terrarium server running`

### Task 4: Tiến trình nền ở chế độ Hub

**Files:**
- Modify: `server.js`, `lib/publisher.js`, `lib/terrarium-config.js` (`status`, `doctor`)
- Test: `tests/server-hub-mode.test.mjs`, `tests/publisher.test.mjs`

**Interfaces:**
- `server.js` đọc `mode` lúc khởi động và mỗi 2 giây (như `startPublisher` đang đọc lại cấu hình).
- Ở chế độ `hub`, trên cổng điều khiển:
  - `GET /` và `GET /index.html` (đã có quyền): một trang nhỏ qua `tr()`: "Đảo của bạn ở trên hub" + link
    `<hub>/i/<islandId>`. Không nạp cảnh.
  - Mọi route `/api/layout*`: 409 `{error: 'hub_mode'}`.
  - `/snapshot`, `/events`: vẫn hoạt động (cho `doctor` và gỡ lỗi), vẫn cần quyền.
  - Kho layout local không được mở.
- Trạng thái gửi (`publisher.state()`): `'sending' | 'idle' | 'backoff' | 'slow_down' | 'unauthorized' |
  'standby' | 'off'`. Gặp 401: chuyển `unauthorized`, **dừng gửi** (không thử lại theo vòng), kiểm lại mỗi 10 phút
  bằng `GET /api/v1/device/me`.
- `terrarium status` in: chế độ; hub; tên đảo; trạng thái gửi và lần gửi thành công cuối; số agent theo hãng; hook
  từng hãng (`installed`, `partial`, `not installed`); LaunchAgent (`loaded`…); phiên bản chương trình và
  `minConnector` hub báo. `unauthorized` in thêm `Run: terrarium connect`.
- `terrarium doctor` thêm: `appState`; LaunchAgent trỏ đúng `app/server.js` và Node còn chạy được; hub tới được
  (`GET <hub>/healthz`); đồng hồ máy lệch hub quá 5 phút (so header `Date`).

- [ ] **Step 1: Test đỏ:**

```js
test('in hub mode the control port serves the pointer page and refuses layout routes with 409', ...)
test('switching the config to local mode brings the local page back within 3 s without a restart', ...)
test('a Codex hook line becomes an agent in the packet sent to the hub', async () => {
  // hub giả ghi lại gói; ghi một dòng IPC codex PreToolUse; chờ gói có agent state 'tool'
})
test('agents of two vendors with the same native session id get different keys', ...)
test('401 stops sending; the next attempt is 10 minutes later; status says unauthorized', ...)
test('an hour of network errors sends at most one request per 15 s and logs at most one line a minute', ...)
test('idle for 5 minutes the server makes one request per 30 s and no disk writes besides the log', ...)
test('status and doctor print no token, secret or account secret', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh.
- [ ] **Step 5: Đo trên Mac thật:** tiến trình nền rảnh 10 phút: CPU trung bình dưới 1%, RSS dưới 80 MB (`ps -o
  %cpu,rss`). Ghi vào `tools/README.md`.
- [ ] **Step 6: Commit** `feat: hub mode: send every vendor's agents, stop on 401, report in status`

### Cổng đợt 1

- [ ] `tools/test.sh all`, `tools/test.sh perf`.
- [ ] Trên Mac thật với hub dev: `npx <gói đã pack local> connect --hub http://localhost:<cổng>`; chạy Claude Code
  và Codex cùng một repo; trên hub thấy hai agent ngồi cùng khu; `terrarium private on` → đảo hiện riêng tư;
  `disconnect` → trang local chạy lại, `launchctl print` không còn job.
- [ ] Báo; danh sách dọn.

---

## Đợt 2: hình nền, phát hành, tài liệu

### Task 5: Cổng chỉ-xem

**Files:**
- Create: `lib/view-relay.js`, `web/view-boot.js`
- Modify: `server.js`, `web/world-local.js`
- Test: `tests/view-relay.test.mjs`, `tests/view-boot.test.mjs`

**Interfaces:**
- `createViewRelay({config, fetch, log, now}) → {handler(req, res), start(), stop(), state()}`; `server.js` mở một
  `http.Server` thứ hai ở `127.0.0.1:<viewPort>` khi `mode === 'hub'`.
- Chỉ nhận `Host: 127.0.0.1:<viewPort>` (không nhận `localhost`), chỉ `GET` và `HEAD`. Route:
  - `/` → `claude-office.html` với CSP `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
    img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'`.
  - `/web/*` → file tĩnh.
  - `/api/config` → `{mode: 'view'}`.
  - `/view/events` → SSE: phát lại các khung `island` của hub (đã kiểm cỡ và dạng), kèm `ping`.
  - `/view/layout` → `{rev, layout}` từ `GET <hub>/api/v1/view/layout` (có `If-None-Match`), giữ bản cuối khi hub lỗi.
  - Không có route nào khác; không đọc cookie; không trả cookie.
- Relay nối hub bằng **một** kết nối `GET <hub>/api/v1/view/stream` (Bearer `viewToken`), chỉ khi có ít nhất một
  trình duyệt đang nghe `/view/events`; ngắt sau 60 giây không còn ai nghe. Lùi nhịp 2–60 giây khi lỗi; 401 thì dừng
  và `state() = 'unauthorized'`.
- `view-boot.js`: `startView(host)`: `host.wallpaper`-tương thích; `localBoot = true`, không có nút Xây dựng
  (dùng `LayoutSync` với transport chỉ đọc `{url: '/view/layout', readOnly: true}`; `canBuild()` sai nhờ điều kiện
  `!layoutSync.readOnly` của plan 6b Task 8); trạng thái agent từ `/view/events` qua `ownSessions` (plan 6b Task 9); mất kết nối thì giữ cảnh
  cuối.
- `web/world-local.js`: `cfg.mode === 'view'` → `startView`.

- [ ] **Step 1: Test đỏ:**

```js
test('the view port refuses Host localhost:<port> and any method but GET and HEAD', ...)
test('no control route exists on the view port: /snapshot, /api/layout, /api/join, /open are 404', ...)
test('a request to the view port never gets Set-Cookie and a control cookie sent to it is ignored', ...)
test('the relay opens the hub stream only while a browser listens and closes it 60 s after the last one', ...)
test('a hub frame over 64 KB, a non-JSON frame and an unknown event are dropped', ...)
test('a layout over 262144 bytes from the hub is dropped and the last good one is served', ...)
test('the view token never appears in any response body or header of the view port', ...)
test('hub 401 stops the relay; the page keeps its last scene', ...)
test('an island name containing <script> reaches the page as text only', ...)
test('view mode offers no Build button and makes no write request', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh. **Step 5: Commit** `feat: a view-only port replays your island from the hub`

### Task 6: Hình nền ở chế độ Hub

**Files:**
- Modify: `wallpaper/Sources/LiveWallpaper/AppDelegate.swift`, `WallpaperController.swift`,
  `ServerSupervisor.swift`, `server.js` (ghi file `view-url`)
- Test: `tests/wallpaper-cmd.test.mjs`; thử tay

**Interfaces:**
- Tiến trình nền ghi `<dir>/view-url`: ở chế độ `hub` là `http://127.0.0.1:<viewPort>/?wallpaper=1`; ở chế độ
  `local` thì xoá file.
- App hình nền: nếu `defaults` không đặt `url`, đọc `~/.claude-terrarium/view-url` mỗi lần dò (10 giây); có file →
  dùng URL đó (không gửi bí mật: cổng chỉ-xem không cần quyền vì chỉ đọc đảo của chính mình và chỉ nghe loopback);
  không có → URL local như hôm nay kèm bí mật (plan 6-0 Task 10). Đổi URL thì nạp lại trang.
- `ServerSupervisor`: ở chế độ `hub` không tự bật `server.js` (LaunchAgent lo); chỉ dò.

- [ ] **Step 1:** Test phần Node (file `view-url` được ghi, xoá đúng theo chế độ). **Step 2–3:** viết → xanh.
- [ ] **Step 4: Thử tay trên Mac thật:** ở chế độ Hub hình nền hiện đảo trên hub; sửa đảo ở `<hub>/build` và bấm
  Xong, hình nền đổi trong 10 giây (US-16 AC1); tắt Wi-Fi, hình nền giữ cảnh cuối (AC2); `disconnect`, hình nền về
  đảo local trong 20 giây.
- [ ] **Step 5: Commit** `feat: the wallpaper shows your hub island in hub mode`

### Task 7: Phát hành gói

**Files:**
- Create: `.github/workflows/publish.yml`, `docs/release.md`
- Test: `tests/package.test.mjs` (thêm)

**Interfaces:**
- Workflow chạy khi đẩy tag `v*`: `permissions: {contents: read, id-token: write}`, runner của GitHub, Node 24,
  `npm >= 11.5.1`; các bước: checkout → kiểm `package.json.version` bằng tag → `node --test "tests/*.test.mjs"` →
  `npm publish --access public` (trusted publishing, có provenance). Không có token npm trong secrets.
- `docs/release.md`: cấu hình một lần trên npm (trusted publisher trỏ tới repo và workflow này; bật "Require
  two-factor authentication and disallow tokens"; mỗi bản cần người bảo trì duyệt bằng 2FA nếu npm yêu cầu); cách
  người dùng kiểm (`npm audit signatures`); quy tắc: tài liệu cài luôn ghi phiên bản cụ thể.

- [ ] **Step 1: Test đỏ:** workflow không chứa `NPM_TOKEN` hay `NODE_AUTH_TOKEN`; có `id-token: write`; có bước so
  phiên bản với tag; có bước chạy test trước `npm publish`.
- [ ] **Step 2–3:** viết → xanh.
- [ ] **Step 4:** Chỉ khi anh PO đồng ý: phát hành một bản thử `0.0.x` dưới thẻ `next` để kiểm cả đường; `npm view
  <gói>@next dist.attestations` có provenance. Không thì dừng ở workflow và tài liệu.
- [ ] **Step 5: Commit** `ci: publish the connector to npm with provenance, no token`

### Task 8: Tài liệu

**Files:**
- Modify: `README.md`, `CHANGELOG.md`, `docs/hub-setup.md` (mục "Người dùng nối máy"), `tools/README.md`

- [ ] `README.md`: hai chế độ và bảng so sánh; ba lệnh `connect`, `disconnect`, `status`; mục riêng tư: đúng danh
  sách trường rời máy (lấy từ bảng gói v1), những gì không bao giờ rời máy, và giới hạn của mật danh project (hub
  giữ chìa khoá; ai lấy được database của hub có thể đoán repo công khai); cách thu hồi máy trên hub.
- [ ] `CHANGELOG.md` `[Unreleased]`.
- [ ] **Commit** `docs: the two modes, connect and what leaves the machine`

### Cổng đợt 2 (cổng của cả bước 6c)

- [ ] `tools/test.sh all`, `tools/test.sh perf`, golden `base-m`.
- [ ] Đối chiếu trên Mac thật với hub dev:
  - US-09 mọi AC (kể cả AC2: liệt kê từng file trước khi sửa; AC5: từ chối hook vẫn chạy).
  - US-10 mọi AC; US-11 AC1 với hai thư mục `HOME` giả lập hai máy cùng tài khoản.
  - US-12 AC2: thu hồi trên hub, trong 5 giây máy nhận 401 và `status` báo `unauthorized`.
  - US-13, US-14, US-16 mọi AC.
  - SEC-2: phản hồi hub chứa trường lạ, URL, đoạn script → hành vi tiến trình nền không đổi (test ở Task 4, 5).
  - SEC-13: test ở Task 1.
  - NFR-P5: số đo ở Task 4.
- [ ] Một review toàn bộ nhánh; một task dọn; báo anh PO và hỏi có push và có phát hành bản thử không.

## Ngoài phạm vi của plan này

Windows (6e) và Linux (6f). File chạy độc lập và ký số cho macOS. Keychain. Hub gửi lệnh xuống máy.
