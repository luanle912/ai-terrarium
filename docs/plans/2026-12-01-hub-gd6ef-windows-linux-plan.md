# Hub GĐ6e và 6f: connector trên Windows và Linux — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Connector chạy được ở cả hai chế độ trên Windows 10/11 và trên Linux có systemd, với cùng các lệnh và cùng
mức bảo mật như trên macOS.

**Architecture:** Giữ nguyên toàn bộ phần lõi của 6-0 và 6c. Mỗi hệ điều hành chỉ khác ở bốn chỗ: kênh từ hook tới
tiến trình nền, cách agent gọi lệnh hook, cách chạy nền, và quyền truy cập file. Bốn chỗ đó đi qua một lớp
`lib/platform/<hệ>.js` có cùng giao diện.

**Tech Stack:** Node ≥ 18. Windows: Task Scheduler (`schtasks`), `icacls`. Linux: `systemctl --user`.

**Spec:** `docs/specs/2026-11-23-hub-gd6-requirements.md` (FR-C9; SEC-3, 4, 5, 10, 12) và
`docs/specs/2026-11-23-hub-gd6-system-design.md` (A2.2, F5).

**Cần trước:** GĐ6c đã qua cổng. Thứ tự đã chốt: Windows (6e) rồi Linux (6f).

**Quy trình:** `docs/workflow.md`. 6e cỡ L (hai đợt), 6f cỡ M (một đợt).

## Global Constraints

- Mọi ràng buộc chung của plan 6-0 và 6c vẫn áp dụng (`docs/history.md`: "Luật chung còn hiệu lực", `#gd6-0`,
  `#gd6c`).
- Không đổi hành vi trên macOS: toàn bộ test của 6-0 và 6c phải xanh nguyên, và macOS phải đi qua
  `lib/platform/darwin.js` mà không đổi một byte đầu ra nào của hook hay plist.
- Windows: không dùng named pipe (Node không đặt được quyền truy cập cho pipe và tên pipe liệt kê được). Kênh hook
  là thư mục hàng chờ `spool\` trong thư mục cấu hình.
- Thư mục cấu hình trên Windows vẫn là `%USERPROFILE%\.claude-terrarium` (cùng `configDir()` như hai hệ kia; đã chốt
  giữ thư mục này để không bỏ rơi cấu hình và layout đang có). Thư mục trong hồ sơ người dùng có thể kế thừa quyền
  rộng hơn mong muốn, nên `secure()` phải chạy lúc cài và được `doctor` kiểm.
- Hook trên mọi hệ: không in gì (Gemini in `{}`), thoát 0, không mở cửa sổ, không để lại tiến trình con.
- Test chạy trên macOS và Linux bằng cách tiêm `platform`, `env` và `run`; các đường riêng của Windows có thêm một
  lượt thử tay trên Windows thật ở cổng.

## Review Focus

1. **Đường dẫn Windows** (có khoảng trắng, có dấu `&` hoặc `%`, tên người dùng không phải ASCII, ổ đĩa khác `C:`):
   lệnh hook vẫn chạy đúng dưới Git Bash, PowerShell và `cmd`. Test ở Task 2.
2. **Thư mục hàng chờ đầy hoặc không có ai đọc** (tiến trình nền tắt nhiều giờ): hook vẫn nhanh, hàng chờ có trần,
   không ăn đĩa. Test ở Task 1.
3. **Máy dùng chung nhiều tài khoản người dùng:** người dùng khác trên máy không đọc và không ghi được vào hàng chờ,
   file cấu hình, token. Test ở Task 1 và thử tay.
4. **Máy không có phiên systemd của người dùng** (WSL cũ, container, máy chủ không `lingering`): `connect` báo rõ và
   đưa cách chạy tay, không giả vờ đã cài. Test ở Task 5.
5. **Nâng cấp Node hoặc Git for Windows làm đổi đường dẫn:** `doctor` phát hiện, `connect` chạy lại sửa được. Test ở
   Task 3.

---

## Sơ đồ file

| File | Trách nhiệm |
|---|---|
| `lib/platform/index.js` | Chọn lớp theo `process.platform`; giao diện chung |
| `lib/platform/darwin.js` | Gói lại `lib/hooks/ipc.js` (socket) và `lib/launchd.js` |
| `lib/platform/win32.js` | Hàng chờ file, lệnh hook cho Windows, Task Scheduler, quyền file |
| `lib/platform/linux.js` | Socket như macOS, `systemctl --user`, quyền file |
| `hook/terrarium-hook.js` | Thêm nhánh ghi file hàng chờ khi chạy trên Windows |
| `lib/hooks/vendors.js` | Dạng lệnh hook theo hệ điều hành |

Giao diện chung:

```js
// lib/platform/<hệ>.js
{ id: 'darwin' | 'win32' | 'linux',
  dirs(env, home) → { config, logs },                 // thư mục cấu hình và log
  secure(path, kind: 'dir' | 'file') → void,          // chỉ chủ đọc ghi được
  ipc: { listen(dir, onLine, {log}) → Promise<{close, path}> },
  hookCommand({node, hook, vendor, shell}) → string | { command, args },
  service: { install(opts) → Promise<void>, remove(opts) → Promise<void>, state(opts) → Promise<string> } }
```

---

## 6e: Windows

### Đợt 1

#### Task 1: Lớp nền tảng và kênh hàng chờ

**Files:**
- Create: `lib/platform/index.js`, `lib/platform/darwin.js`, `lib/platform/win32.js`
- Modify: `hook/terrarium-hook.js`, `lib/hooks/ipc.js`, `server.js`, `lib/terrarium-config.js` (`configDir`)
- Test: `tests/platform.test.mjs`, `tests/spool.test.mjs`

**Interfaces:**
- Windows: `dirs` → `config = %USERPROFILE%\.claude-terrarium`, `logs = <config>\logs`. `secure(path)` chạy
  `icacls <path> /inheritance:r /grant:r "<người dùng>:(OI)(CI)F"` rồi kiểm lại bằng `icacls <path>` rằng không còn
  mục nào cho `Everyone`, `Users` hay `Authenticated Users`; còn thì báo lỗi và `connect` dừng.
- Hàng chờ: hook ghi `<config>\spool\<ts>-<6 byte ngẫu nhiên hex>.tmp` rồi `rename` thành `.json`; nội dung là một
  dòng IPC. `ipc.listen` trên Windows: `fs.watch` thư mục cộng một lượt quét mỗi 500 ms; mỗi file `.json`: đọc tối đa
  2048 byte, `cleanLine`, xoá file, gọi `onLine`; file `.tmp` cũ hơn 60 giây bị xoá.
- Trần hàng chờ: hook đếm số mục trong thư mục; từ 500 mục trở lên thì không ghi nữa (tiến trình nền đang tắt). Tiến
  trình nền lúc khởi động xoá mọi file cũ hơn 15 phút rồi mới xử lý phần còn lại theo thứ tự tên.
- `darwin.js`: gọi thẳng các hàm hiện có; test khẳng định đầu ra không đổi.

- [ ] **Step 1: Test đỏ:**

```js
test('darwin: the platform layer returns exactly what ipc.js and launchd.js returned before', ...)
test('win32 config dir is %USERPROFILE%\\.claude-terrarium, the same configDir() as elsewhere', ...)
test('an existing config and layout in that dir are found after the platform layer is added', ...)
test('the hook on win32 writes one .json via a .tmp rename and exits 0 with no output', ...)
test('the spool reader delivers lines in name order and deletes each file', ...)
test('a .tmp older than 60 s and a .json older than 15 min at start are removed, not delivered', ...)
test('with 500 entries waiting the hook writes nothing and still exits within 400 ms', ...)
test('a file over 2048 bytes, a non-JSON file and a directory named x.json are skipped and removed', ...)
test('secure() removes inheritance, grants only the current user, and fails loudly if a wide entry remains', ...)
test('the canary secret never reaches a spool file', ...)        // lặp lại test bí mật mồi trên nhánh win32
```

- [ ] **Step 2–4:** đỏ → viết → xanh; toàn bộ test 6-0 và 6c xanh.
- [ ] **Step 5: Commit** `feat: a platform layer; the hook queues files on Windows`

#### Task 2: Lệnh hook cho từng hãng trên Windows

**Files:**
- Modify: `lib/platform/win32.js`, `lib/hooks/vendors.js`, `lib/hooks/install.js`
- Test: `tests/hooks-win32.test.mjs`

**Interfaces:**
- Claude Code trên Windows chạy lệnh hook dạng chuỗi qua Git Bash (hoặc PowerShell khi không có Git Bash), và có
  dạng `args` chạy thẳng một file thực thi không qua shell. Dùng dạng `args`: `command` là đường dẫn tuyệt đối tới
  `node.exe`, `args` là `[<hook.js>, 'claude']`. Không dùng shim `.cmd`.
- Codex: dùng khoá `commandWindows` cho Windows, giữ `command` cho hệ khác.
- Gemini và OpenCode: theo tài liệu của hãng lúc làm.
- `isOurs` nhận ra mục của ta ở cả dạng chuỗi và dạng `args` (so phần cuối đường dẫn `terrarium-hook.js`, không phân
  biệt `/` và `\`).

- [ ] **Step 1:** Mở tài liệu hook hiện hành của từng hãng, phần Windows; ghi vào `tests/fixtures/hooks/README.md`:
  shell mỗi hãng dùng, có dạng `args` không, cách viết đường dẫn. Nếu khác các dòng trên thì theo tài liệu.
- [ ] **Step 2: Test đỏ:** mục sinh ra cho Claude có `command` kết thúc bằng `node.exe` và `args` hai phần tử; đường
  dẫn có khoảng trắng, `&`, `%`, chữ có dấu không bị đổi và không cần nháy; Codex có `commandWindows`; cài hai lần
  không nhân đôi; gỡ nhận ra cả hai dạng; cài trên macOS vẫn sinh đúng chuỗi cũ từng byte.
- [ ] **Step 3–4:** viết → xanh. **Step 5: Commit** `feat: hook entries that run on Windows without a shell`

#### Cổng đợt 1 (trên Windows thật)

- [ ] Chạy `node --test "tests/*.test.mjs"` trên Windows: các test không phụ thuộc Unix xanh; test nào bỏ qua trên
  Windows phải có lý do ghi trong test.
- [ ] `hooks install --yes` rồi chạy Claude Code và Codex: agent hiện trên trang local; không có cửa sổ nháy lên mỗi
  lần gọi tool; trung vị thời gian hook dưới 50 ms (đo bằng `Measure-Command`, 20 lần).
- [ ] Đăng nhập bằng một tài khoản Windows thứ hai trên cùng máy: không đọc được `spool`, `config.json`,
  `local-secret` của tài khoản thứ nhất.

### Đợt 2

#### Task 3: Chạy nền trên Windows

**Files:**
- Modify: `lib/platform/win32.js`, `lib/mode.js`, `lib/terrarium-config.js` (`doctor`)
- Test: `tests/service-win32.test.mjs`

**Interfaces:**
- Tác vụ `Terrarium` trong Task Scheduler của người dùng hiện tại: kích hoạt lúc đăng nhập, chạy
  `node.exe <config>\app\server.js` ẩn cửa sổ (qua `wscript.exe` với một file `.vbs` nhỏ trong `app\`, hoặc
  `conhost --headless` nếu có), khởi động lại khi thoát lỗi, không cần quyền quản trị.
- `service.install` dùng `schtasks /Create /XML <file>` với XML sinh từ `taskXml({node, script})`;
  `service.remove` dùng `schtasks /Delete /F`; `service.state` dùng `schtasks /Query`.
- Khoá một tiến trình (file pid) như 6c Task 3; trên Windows kiểm tiến trình sống bằng `process.kill(pid, 0)`.

- [ ] **Step 1: Test đỏ:** XML có đúng người dùng, không có mật khẩu, không có bí mật; đường dẫn được thoát XML;
  `schtasks` chỉ được gọi qua `run()`; `install` hai lần không tạo hai tác vụ; `doctor` báo khi `node.exe` trong tác
  vụ không còn tồn tại và khi `app\server.js` khác bản trong gói.
- [ ] **Step 2–4:** viết → xanh. **Step 5: Commit** `feat: a per-user scheduled task keeps the server running on Windows`

#### Task 4: Chế độ Hub và hình nền trên Windows

**Files:**
- Modify: `lib/mode.js`, `lib/view-relay.js`, `README.md`, `CHANGELOG.md`
- Test: `tests/mode.test.mjs` (thêm ca `platform: 'win32'`)

- [ ] `connect` và `disconnect` chạy qua lớp nền tảng; bước xuất layout dùng thư mục `Downloads` của người dùng
  (`%USERPROFILE%\Downloads`).
- [ ] Hình nền: app hình nền hiện chỉ có cho macOS. Trên Windows, cổng chỉ-xem vẫn chạy và `status` in URL của nó để
  người dùng mở bằng trình duyệt; ghi rõ trong README rằng chưa có app hình nền cho Windows.
- [ ] **Commit** `feat: connect and disconnect on Windows`

#### Cổng của 6e (trên Windows thật)

- [ ] `terrarium connect --hub <hub staging>`: ghép máy, cài hook, tác vụ chạy; khởi động lại máy, tác vụ tự chạy,
  không có cửa sổ; Claude Code và Codex hiện trên đảo ở hub.
- [ ] Thu hồi máy trên hub: trong 5 giây `status` báo `unauthorized`.
- [ ] `disconnect` rồi `uninstall`: không còn tác vụ, file cấu hình của các agent về đúng byte ban đầu, không còn
  thư mục `app`, `bin`, `spool`.
- [ ] Đo tiến trình nền rảnh 10 phút: CPU dưới 1%, bộ nhớ dưới 80 MB.
- [ ] Review toàn bộ nhánh; task dọn; báo anh PO.

---

## 6f: Linux

### Task 5: Lớp nền tảng Linux và dịch vụ người dùng

**Files:**
- Create: `lib/platform/linux.js`
- Modify: `lib/mode.js`, `README.md`, `CHANGELOG.md`
- Test: `tests/platform-linux.test.mjs`

**Interfaces:**
- `dirs`: `config = ~/.claude-terrarium` (như macOS), `logs` do journal của người dùng giữ.
- `ipc`: socket Unix như macOS (dùng lại `lib/hooks/ipc.js`).
- `service`: file `~/.config/systemd/user/terrarium.service` (`ExecStart=<node> <app>/server.js`,
  `Restart=on-failure`, `RestartSec=10`); `systemctl --user daemon-reload`, `enable --now terrarium`;
  `remove`: `disable --now`, xoá file, `daemon-reload`.
- Không có phiên systemd của người dùng (`systemctl --user is-system-running` lỗi): `service.install` ném lỗi có
  `code: 'no_user_systemd'`; `connect` in `Could not set up a background service. Start it yourself with:
  <node> <app>/server.js` và vẫn hoàn tất các bước khác với mã thoát 0.
- Token: file 0600 (không dùng Secret Service).

- [ ] **Step 1: Test đỏ:** file unit có đường dẫn tuyệt đối, không có bí mật; `systemctl` chỉ gọi qua `run()`;
  không có systemd của người dùng thì `connect` kết thúc với thông báo và mã 0; `remove` khi chưa cài không lỗi;
  quyền thư mục 0700 và file 0600 được đặt và được `doctor` kiểm.
- [ ] **Step 2–4:** viết → xanh.
- [ ] **Step 5: Thử tay trên Linux thật** (Ubuntu 24.04 có giao diện, và một máy chủ qua SSH không `lingering`):
  `connect`, khởi động lại, dịch vụ tự chạy khi đăng nhập; trên máy chủ không `lingering`, README hướng dẫn
  `loginctl enable-linger`.
- [ ] **Step 6: Commit** `feat: the connector on Linux with a systemd user service`

### Cổng của 6f

- [ ] Toàn bộ test xanh trên Linux (`tools/test.sh all`).
- [ ] Trên Linux thật: Claude Code và Codex hiện trên đảo ở hub staging; `disconnect`, `uninstall` sạch.
- [ ] Người dùng thứ hai trên máy không đọc được socket, cấu hình, token.
- [ ] Review; báo anh PO.

## Ngoài phạm vi của plan này

App hình nền cho Windows và Linux. Dịch vụ hệ thống cần quyền quản trị. Gói `.msi`, `.deb`, `.rpm`. File chạy độc
lập không cần Node.
