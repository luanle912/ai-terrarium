# Hub GĐ6-0: hook đa hãng cho chế độ Local — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Server local thấy được agent của Codex, OpenCode và Gemini bên cạnh Claude Code, qua một hook im lặng tự
lọc dữ liệu, và mọi request tới API trên máy đều phải có quyền.

**Architecture:** Agent gọi `terrarium-hook.js <hãng>` ở mỗi sự kiện. Hook rút vài trường, ghi một dòng JSON vào Unix
socket riêng của người dùng rồi thoát, không in gì. Server local nghe socket, dịch dòng thành sự kiện chung, giữ một
bảng agent trong RAM và trộn vào `snapshot()` cạnh các session Claude đọc từ transcript. Không có gì rời máy ở bước
này.

**Tech Stack:** Node.js ≥ 18, chỉ module có sẵn (`node:net`, `node:fs`, `node:crypto`, `node:test`). Không package
ngoài.

**Spec:** `docs/specs/2026-11-23-hub-gd6-requirements.md` (FR-C1, C5–C8, C15; NFR-P4; SEC-1, 3, 4, 5, 12, 13) và
`docs/specs/2026-11-23-hub-gd6-system-design.md` mục A2 (trên nhánh `claude/hub-phase-6-architecture-05ef60`).

**Nhánh gốc:** nhánh đang chứa GĐ5 của Xây Đảo (`claude/island-builder-gd5` ngày 01/12, hoặc `main` nếu GĐ5 đã
merge). `server.js` ở đó dài 374 dòng và đã có các route `/api/layout`. Các dòng code dẫn trong plan này là của nhánh
đó trừ khi ghi khác.

**Quy trình:** `docs/workflow.md`. Cỡ L, chia ba đợt. Trong task: `tools/test.sh fast <file test>`, rồi
`tools/test.sh`. Cuối mỗi đợt người điều phối chạy cổng: `tools/test.sh all`, `tools/test.sh perf`. Bước này không
đổi hình vẽ nên golden chỉ chạy `base-m` ở cổng cuối cùng. Không push; xong thì báo anh PO.

## Global Constraints

- Node ≥ 18 cho server local và cho hook (README dòng 15, 282). Hook không dùng API mới hơn Node 18.
- Không package ngoài; không có `package.json` ở gốc repo trong bước này.
- `lib/` và `hook/`: `'use strict'`, CommonJS, không dấu chấm phẩy (theo `lib/publisher.js`). Test: `node:test` +
  `node:assert/strict`, file `tests/*.test.mjs`, tên test là câu tiếng Anh thường.
- Không đụng cổng 4317, `~/.claude-terrarium`, `~/.claude`, `~/.codex`, `~/.gemini`, `~/.config/opencode` thật khi
  test: mọi test dùng `HOME` tạm và cổng trống.
- Hook với Claude và Codex không in gì ra stdout; với Gemini in đúng `{}`. Không in gì ra stderr. Luôn thoát mã 0.
- Hook không `require` file nào ngoài module lõi của Node, không mở kết nối mạng, không đọc lại từ socket.
- Hạn ghi IPC của hook: 150 ms. Dòng IPC tối đa 2048 byte.
- Dòng IPC chỉ có các khoá: `v, vendor, ev, sid, aid, atype, parent, tool, ntype, cwd, ts`.
- Thư mục cấu hình giữ nguyên `~/.claude-terrarium` (`configDir()` trong `lib/terrarium-config.js`), không tạo
  `~/.terrarium` như bản thiết kế viết: tránh phải chuyển cấu hình của người dùng hiện có. Thư mục con mới: `bin/`
  và `run/`, đều quyền 0700.
- Không đọc file đăng nhập của agent: không đoạn code nào được mở `.credentials.json`, `auth.json`,
  `oauth_creds.json` hay gọi lệnh `security`.
- Tiêu đề commit ≤ 72 ký tự, kết thúc commit theo `docs/workflow.md` §6.
- Mọi chữ mới trên trang qua `tr()` đủ 7 ngôn ngữ (`tests/i18n.test.mjs`). Chữ của CLI bằng tiếng Anh như các lệnh
  hiện có trong `runCommand`. Anh PO đã chốt ngày 02/12: lệnh chỉ bằng tiếng Anh (ngoại lệ so với
  FR-L1); mọi plan GĐ6 đều theo.

## Review Focus

1. **Payload của hãng đổi dạng** (thiếu `session_id`, `tool_name` là object, JSON hỏng, stdin rỗng): hook vẫn thoát
   0, không in gì, không ghi dòng nào. Test ở Task 2.
2. **Server local không chạy hoặc treo** (socket không có; có nhưng không ai đọc): hook thoát trong hạn, agent không
   bị chặn. Test ở Task 2.
3. **File cấu hình của agent không như mong đợi** (không tồn tại, JSON có chú thích hoặc hỏng, là symlink, đã có
   hook của người dùng): cài đặt không làm mất gì, từ chối an toàn khi không chắc. Test ở Task 6 và 7.
4. **Hai phiên dùng chung id giữa hai hãng, hoặc sự kiện tới sai thứ tự** (`tool_end` trước `tool_start`, `end` rồi
   lại có sự kiện): bảng agent không sinh session ma, không ném lỗi. Test ở Task 5.
5. **Trình duyệt đã mở trang từ trước khi có bí mật lần cài** (người dùng đang dùng nâng cấp lên): trang cũ nhận 401
   có hướng dẫn, không trắng màn hình và không lặp vô hạn. Test ở Task 9.

---

## Sơ đồ file

| File | Trách nhiệm | Đợt |
|---|---|---|
| `hook/terrarium-hook.js` (mới) | Chương trình hook: đọc stdin, rút trường, ghi IPC, thoát. Tự đứng một mình | 1 |
| `lib/hooks/ipc.js` (mới) | Phía server của kênh IPC: tạo thư mục `run/`, nghe socket, trả từng dòng hợp lệ | 1 |
| `lib/hooks/translate.js` (mới) | `translate(line) → HookEvent \| null` cho mọi hãng; bảng tên sự kiện và nhóm tool | 1, 3 |
| `lib/hooks/table.js` (mới) | Bảng agent trong RAM từ `HookEvent`; xuất session cùng dạng với `buildSessions` | 1 |
| `lib/hooks/install.js` (mới) | Lập kế hoạch sửa, áp dụng, gỡ cho từng file cấu hình của agent | 2 |
| `lib/hooks/vendors.js` (mới) | Mô tả từng hãng: file cấu hình, danh sách sự kiện, cách dựng mục hook | 2, 3 |
| `lib/local-auth.js` (mới) | Bí mật lần cài, token phiên web, kiểm quyền cho mọi request | 2 |
| `server.js` (sửa) | Bật IPC, trộn session, gắn kiểm quyền, thêm lệnh con | 1, 2 |
| `lib/terrarium-config.js` (sửa) | Thêm lệnh `hooks …`, `doctor`, `open` vào `runCommand` | 2 |
| `wallpaper/Sources/LiveWallpaper/*.swift` (sửa) | Gửi bí mật ở request đầu | 2 |
| `hook/opencode-plugin.js` (mới) | Plugin OpenCode gọi cùng giao thức IPC | 3 |
| `tests/fixtures/hooks/<hãng>/*.json` (mới) | Payload thật đã xoá nội dung nhạy cảm | 1, 3 |

Dạng dữ liệu dùng chung giữa các task:

```js
// Dòng IPC (hook → server), một dòng JSON kết thúc bằng \n
{ v: 1, vendor: 'claude'|'codex'|'gemini'|'opencode', ev: string, sid: string,
  aid?: string, atype?: string, parent?: string, tool?: string, ntype?: string, cwd?: string, ts: number }

// HookEvent (translate → table)
{ vendor, sid, aid: string|null, parent: string|null, cwd: string|null, ts: number,
  kind: 'start'|'prompt'|'tool_start'|'tool_end'|'wait'|'idle'|'error'|'sub_start'|'sub_end'|'end',
  tool?: 'Bash'|'Edit'|'Read'|'Grep'|'WebFetch'|'Task'|'mcp__hook'|'Other',   // tên chuẩn; kindOf() hiểu được cả bảy
  waitReason?: 'permission'|'question'|'input' }
```

---

## Đợt 1: hook, kênh IPC, bảng agent (Claude và Codex)

### Task 1: Thu payload thật làm fixture

**Files:**
- Create: `tools/hook-capture.mjs`, `tests/fixtures/hooks/claude/*.json`, `tests/fixtures/hooks/codex/*.json`,
  `tests/fixtures/hooks/README.md`

**Interfaces:**
- Produces: mỗi fixture là đúng payload hãng gửi vào stdin của hook, tên file `<TênSựKiện>.json`. Các task sau test
  trên các file này.

- [ ] **Step 1:** Viết `tools/hook-capture.mjs`: đọc stdin, ghi nguyên vào `$TERRARIUM_CAPTURE_DIR/<hook_event_name
  hoặc "unknown">-<n>.json`, không in gì, thoát 0. Chỉ là công cụ thu mẫu, không nằm trong sản phẩm.
- [ ] **Step 2:** Trong một thư mục thử (không phải repo này), đăng ký công cụ đó làm hook cho mọi sự kiện của Claude
  Code (file `.claude/settings.local.json` của thư mục thử) và của Codex (`.codex/hooks.json` của thư mục thử, rồi
  duyệt bằng `/hooks`). Chạy mỗi agent một phiên ngắn có: một prompt, một lần đọc file, một lần ghi file cần xin
  quyền, một agent con, rồi thoát.
- [ ] **Step 3:** Chép mỗi loại sự kiện một file vào `tests/fixtures/hooks/<hãng>/`. Thay mọi giá trị chuỗi dài hơn
  40 ký tự và mọi đường dẫn thật bằng giá trị giả cùng kiểu; giữ nguyên tên khoá và cấu trúc.
  Cần có ít nhất: Claude `SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, PermissionRequest, Notification,
  SubagentStart, SubagentStop, Stop, SessionEnd`; Codex `SessionStart, UserPromptSubmit, PreToolUse, PostToolUse,
  PermissionRequest, SubagentStart, SubagentStop, Stop, SessionEnd`.
- [ ] **Step 4:** Ghi vào `tests/fixtures/hooks/README.md`: phiên bản từng agent đã thu, ngày thu, và **bảng tên khoá
  thật** cho: id phiên, id agent con, loại agent, tên tool, loại thông báo, thư mục. Nếu tên khoá khác bảng dưới đây
  thì sửa bảng `FIELDS` ở Task 2 theo fixture, không theo plan.

  | Ý nghĩa | Claude (dự kiến) | Codex (dự kiến) |
  |---|---|---|
  | tên sự kiện | `hook_event_name` | `hook_event_name` |
  | id phiên | `session_id` | `session_id` |
  | id agent con | `agent_id` | `agent_id` |
  | loại agent | `agent_type` | `agent_type` |
  | tên tool | `tool_name` | `tool_name` |
  | loại thông báo | `notification_type` | không có |
  | thư mục | `cwd` | `cwd` |

- [ ] **Step 5: Commit** `test: hook payload fixtures for Claude Code and Codex`

### Task 2: Chương trình hook

**Files:**
- Create: `hook/terrarium-hook.js`
- Test: `tests/hook-program.test.mjs`

**Interfaces:**
- Produces: lệnh `node hook/terrarium-hook.js <vendor>`; đọc biến môi trường `TERRARIUM_DIR` (mặc định
  `~/.claude-terrarium`); ghi một dòng IPC vào `<TERRARIUM_DIR>/run/hook.sock`.
- Hằng số trong file, test đọc lại bằng cách so với `lib/hooks/ipc.js` ở Task 3: `IPC_VERSION = 1`,
  `MAX_LINE = 2048`, `SEND_TIMEOUT_MS = 150`, `SOCK = 'run/hook.sock'`.

- [ ] **Step 1: Viết test đỏ** trong `tests/hook-program.test.mjs`. Helper `runHook(vendor, stdin, {dir})` chạy
  `spawn(process.execPath, ['hook/terrarium-hook.js', vendor], {env: {PATH, TERRARIUM_DIR: dir}})` và trả
  `{code, stdout, stderr, ms}`; helper `listenLines(dir)` mở socket ở `dir/run/hook.sock` và gom các dòng nhận được.

```js
test('a Claude PreToolUse becomes one filtered line', async () => {
  const dir = tmp(), got = await listenLines(dir)
  const r = await runHook('claude', fixture('claude/PreToolUse.json'), { dir })
  assert.deepEqual([r.code, r.stdout, r.stderr], [0, '', ''])
  const line = JSON.parse((await got.next()))
  assert.deepEqual(Object.keys(line).sort(), ['cwd', 'ev', 'sid', 'tool', 'ts', 'v', 'vendor'])
  assert.equal(line.ev, 'PreToolUse')
})
test('nothing secret leaves the hook process', async () => {
  const CANARY = 'CANARY_7f3a9c1e5b'
  const p = JSON.parse(fixture('claude/PreToolUse.json'))
  p.tool_input = { command: CANARY, file_path: '/x/' + CANARY, content: CANARY }
  p.prompt = CANARY; p.transcript_path = '/t/' + CANARY; p.tool_response = { out: CANARY }
  const dir = tmp(), got = await listenLines(dir)
  const r = await runHook('claude', JSON.stringify(p), { dir })
  assert.ok(!(await got.next()).includes(CANARY)); assert.equal(r.stdout + r.stderr, '')
})
test('gemini gets exactly {} on stdout', ...)            // stdout === '{}', code 0
test('no socket: exits 0 within 400 ms, prints nothing', ...)
test('a listener that never reads: exits 0 within 400 ms', ...)   // server accept() rồi không đọc
test('bad JSON, empty stdin, unknown vendor: exit 0, no line', ...)
test('a 1 MB tool_input still yields a line under 2048 bytes', ...)
test('long ids are cut: sid and aid to 128, tool to 64, cwd to 1024', ...)
```

- [ ] **Step 2:** `tools/test.sh fast tests/hook-program.test.mjs` → đỏ (file hook chưa có).
- [ ] **Step 3: Viết `hook/terrarium-hook.js`.** Cấu trúc bắt buộc:
  - `FIELDS[vendor]` là bảng tên khoá theo README của fixture (Task 1 Step 4).
  - `pick(vendor, payload) → line | null`: chỉ chép các trường trong `FIELDS`, chỉ nhận kiểu chuỗi, cắt độ dài,
    thêm `v`, `vendor`, `ts: Date.now()`. Thiếu `ev` hoặc `sid` thì trả `null`.
  - Đọc hết stdin (kể cả khi không dùng), `JSON.parse` trong `try`.
  - Ghi: `net.connect(sockPath)`, `end(JSON.stringify(line) + '\n')`, hẹn giờ 150 ms thì `destroy()`.
  - In đầu ra **trước** khi ghi IPC: với `gemini` là `process.stdout.write('{}')`, hãng khác không in.
  - Mọi lỗi đều nuốt; `process.exitCode = 0`; không có `console.*` nào trong file.
- [ ] **Step 4:** chạy lại → xanh. Chạy thêm `node --check hook/terrarium-hook.js` bằng Node 18 nếu máy có.
- [ ] **Step 5: Commit** `feat: the hook program: filter, one IPC line, silent, exit 0`

### Task 3: Phía server của kênh IPC

**Files:**
- Create: `lib/hooks/ipc.js`
- Test: `tests/hooks-ipc.test.mjs`

**Interfaces:**
- Produces: `listen(dir, onLine, {log}) → Promise<{ close(): Promise<void>, path: string }>`; `onLine(line)` nhận
  object đã qua `cleanLine`. `cleanLine(text) → line | null`. Hằng số xuất ra: `IPC_VERSION, MAX_LINE, SOCK`.

- [ ] **Step 1: Test đỏ:**

```js
test('listen creates run/ with mode 0700 and a socket inside', ...)
test('a stale socket file from a dead server is replaced', ...)        // tạo file thường ở path, listen vẫn chạy
test('a live socket of another server is not stolen', ...)             // listen lần hai reject, lần một vẫn nhận
test('cleanLine keeps only the eleven known keys, strings and ts number', ...)
test('cleanLine drops v != 1, unknown vendor, missing ev or sid, lines over 2048 bytes', ...)
test('two lines in one connection, and a line split across chunks, are both delivered', ...)
test('the hook file and ipc.js agree on version, size and path', () => {
  const src = fs.readFileSync('hook/terrarium-hook.js', 'utf8')
  for (const [k, v] of [['IPC_VERSION', 1], ['MAX_LINE', 2048], ['SOCK', 'run/hook.sock']])
    assert.match(src, new RegExp(`${k} = ${JSON.stringify(v).replace(/"/g, "'")}`))
})
```

- [ ] **Step 2:** chạy → đỏ.
- [ ] **Step 3: Viết `lib/hooks/ipc.js`.** `listen`: `mkdirSync(run, {recursive: true, mode: 0o700})` rồi `chmod`
  0700; nếu path đã có thì thử `net.connect` 200 ms: nối được nghĩa là server khác đang sống → reject
  `Error('hook socket in use')`; không nối được → `unlink` rồi nghe. Mỗi kết nối: gom tối đa `MAX_LINE * 4` byte, cắt
  theo `\n`, gọi `cleanLine`; quá cỡ thì `destroy()`. Server **không bao giờ ghi gì** vào kết nối. Trên Windows
  (`process.platform === 'win32'`) `listen` trả `{close, path: null}` và ghi một dòng log; kênh Windows làm ở GĐ6e.
- [ ] **Step 4:** chạy → xanh.
- [ ] **Step 5: Commit** `feat: the hook socket: private dir, clean lines, never writes back`

### Task 4: Dịch sự kiện của Claude và Codex

**Files:**
- Create: `lib/hooks/translate.js`
- Test: `tests/hooks-translate.test.mjs`

**Interfaces:**
- Consumes: dòng IPC (dạng ở "Sơ đồ file").
- Produces: `translate(line) → HookEvent | null`; `TOOL_NAMES` (tập tên chuẩn); `EVENTS[vendor]` (bảng tên sự kiện →
  `kind`).

Bảng dịch phải cài đúng như sau:

| `kind` | Claude `ev` | Codex `ev` |
|---|---|---|
| `start` | `SessionStart` | `SessionStart` |
| `prompt` | `UserPromptSubmit` | `UserPromptSubmit` |
| `tool_start` | `PreToolUse` | `PreToolUse` |
| `tool_end` | `PostToolUse`, `PostToolUseFailure` | `PostToolUse` |
| `wait` + `permission` | `PermissionRequest`; `Notification` với `ntype` `permission_prompt` | `PermissionRequest` |
| `wait` + `question` | `Notification` với `ntype` `elicitation_dialog` hoặc `agent_needs_input` | không có |
| `idle` | `Stop`; `Notification` với `ntype` `idle_prompt` | `Stop`, `Interrupt` |
| `error` | `StopFailure` | không có |
| `sub_start` | `SubagentStart` | `SubagentStart` |
| `sub_end` | `SubagentStop` | `SubagentStop` |
| `end` | `SessionEnd` | `SessionEnd` |

Nhóm tool (tên thô → tên chuẩn; không khớp thì `Other`; tên bắt đầu bằng `mcp__` thì `mcp__hook`, để `kindOf`
trong `lib/public-view.js` vẫn xếp nó vào nhóm `mcp`):

| Tên chuẩn | Claude | Codex |
|---|---|---|
| `Bash` | `Bash` | `shell`, `local_shell`, `exec_command` |
| `Edit` | `Edit`, `Write`, `MultiEdit`, `NotebookEdit` | `apply_patch` |
| `Read` | `Read` | `read_file`, `view_image` |
| `Grep` | `Grep`, `Glob` | không có |
| `WebFetch` | `WebFetch`, `WebSearch` | `web_search` |
| `Task` | `Task`, `Agent` | không có |

- [ ] **Step 1: Test đỏ.** Một test cho mỗi dòng của hai bảng trên, chạy trên fixture thật qua `pick` của hook (để
  test cả chuỗi hook → translate), cộng:

```js
test('Claude SubagentStop with an empty agent type is dropped', ...)     // agent nội bộ: trả null
test('an event with aid set and kind tool_start belongs to the sub-agent', ...) // aid giữ nguyên, parent = sid
test('unknown ev returns null; unknown tool becomes Other; mcp__x__y becomes mcp__hook', ...)
test('the raw tool name never appears in the HookEvent', ...)
test('kindOf gives shell, edit, read, web, agent, mcp for the standard names and other for Other', ...)
```

- [ ] **Step 2:** chạy → đỏ. **Step 3:** viết `translate.js` theo hai bảng. Tên tool của Codex trong bảng là dự kiến:
  nếu fixture ở Task 1 cho tên khác thì theo fixture và ghi lại trong README của fixture. **Step 4:** xanh.
- [ ] **Step 5: Commit** `feat: translate Claude and Codex hook lines into one event shape`

### Task 5: Bảng agent và trộn vào snapshot

**Files:**
- Create: `lib/hooks/table.js`
- Modify: `server.js` (hàm `snapshot()` và `main()`; trên nhánh GĐ5 quanh dòng 87 và 248 của bản `main`)
- Test: `tests/hooks-table.test.mjs`, thêm vào `tests/server-local.test.mjs`

**Interfaces:**
- Consumes: `HookEvent` (Task 4), `listen` (Task 3), `projectOf` trong `lib/status.js`.
- Produces: `createHookTable({now}) → { apply(ev), sessions(now) → Session[], hints(now) → Map<string, Hint>,
  size() }`. `Session` có đúng các khoá mà `buildSessions` trả về (`id, parentId, name, project, cwd, model, tokens,
  status, tool, detail, talkingTo, recent, updatedAt`) cộng `vendor`. `Hint = {status: 'permission', at}` với khoá là
  id phiên Claude.
- Hằng số: `DONE_MS = 60_000`, `ERROR_MS = 30_000`, `STALE_MS = 15 * 60_000`, `MAX_AGENTS = 64`.

Luật của bảng (mỗi luật một test):

| Sự kiện | Kết quả |
|---|---|
| `start` | Tạo agent `idle`. Id là `<vendor>:<sid>`; agent con là `<vendor>:<sid>/<aid>` với `parentId` là id của cha |
| `prompt` | `thinking` |
| `tool_start` | `working`, `tool` = tên chuẩn |
| `tool_end` | `thinking`, bỏ `tool` |
| `wait` | `permission` (cả ba `waitReason`) |
| `idle` | `done` trong 60 giây, sau đó `idle` |
| `error` | `error` trong 30 giây, sau đó `idle` |
| `sub_start` / `sub_end` | Tạo / xoá agent con; `sub_end` không có `sub_start` trước thì bỏ qua |
| `end` | Xoá agent và mọi agent con của nó |
| Sự kiện bất kỳ cho id chưa có | Tạo agent (coi như đã lỡ `start`), rồi áp sự kiện |
| Không có sự kiện 15 phút | Xoá agent |
| Quá 64 agent | Xoá agent cũ nhất theo `updatedAt` |

Riêng `vendor === 'claude'`: bảng **không** tạo session (session Claude vẫn đến từ transcript); nó chỉ ghi `hints`:
`wait` → `{status: 'permission', at}` cho `sid`; `tool_end`, `idle`, `prompt`, `end` → xoá hint. Hint hết hạn sau 15
phút.

- [ ] **Step 1: Test đỏ** cho từng dòng bảng trên, cộng:

```js
test('same sid from two vendors gives two agents', ...)
test('tool_end before tool_start does not throw and leaves thinking', ...)
test('events after end start a fresh agent, not a ghost with old state', ...)
test('project comes from projectOf(cwd), name is the project name', ...)
test('a Claude permission hint overrides the transcript status until the tool ends', () => {
  const merged = mergeSessions(claudeSessions, table.sessions(now), table.hints(now))
  assert.equal(merged.find((s) => s.id === SID).status, 'permission')
})
test('snapshot() lists Codex agents after Claude ones and keeps every old key', ...)  // server-local
test('a server still waiting for the port does not hold the hook socket', ...)
```

- [ ] **Step 2:** chạy → đỏ.
- [ ] **Step 3:** Viết `table.js` và `mergeSessions(claude, hook, hints) → Session[]` (xuất từ `table.js`): áp hint
  lên session Claude có `id` trùng (chỉ khi trạng thái hiện tại là `working` hoặc `thinking`), rồi nối thêm session
  hook. Trong `server.js`: gọi `listen(configDir(), (line) => { const ev = translate(line); if (ev) table.apply(ev) })`
  **sau khi `listenWithRetry` đã giành được cổng**, ở đúng chỗ `startPublisher` đang được gọi: tiến trình thua cổng
  (đang chờ thử lại) không được giữ socket, để tiến trình thắng cổng luôn là tiến trình nghe hook. Lỗi `listen` thì
  ghi log và thử lại mỗi 10 giây; server vẫn chạy; `snapshot()` trả
  `sessions: mergeSessions(buildSessions(...), table.sessions(now), table.hints(now))`.
- [ ] **Step 4:** `tools/test.sh fast tests/hooks-table.test.mjs tests/server-local.test.mjs` → xanh; `tools/test.sh`
  → xanh (trang vẫn vẽ được session có `model: null`, `tokens: 0`; nếu một test web đỏ vì khoá `vendor` thì sửa
  module đọc nó, không bỏ khoá).
- [ ] **Step 5: Commit** `feat: agents seen through hooks join the local snapshot`

### Cổng đợt 1

- [ ] `tools/test.sh all`, `tools/test.sh perf`.
- [ ] Thử tay: `node server.js` với `HOME` tạm và cổng riêng; chạy `echo '<fixture PreToolUse của codex>' | node
  hook/terrarium-hook.js codex`; `curl /snapshot` thấy một session `codex:…` trạng thái `working`.
- [ ] Đo độ trễ hook: `for i in $(seq 20); do /usr/bin/time -p node hook/terrarium-hook.js claude < fixture; done`.
  Trung vị phải dưới 50 ms (NFR-P4). Ghi kết quả vào `tools/README.md`.
- [ ] Báo anh PO 3–5 dòng; ghi danh sách dọn.

---

## Đợt 2: cài hook an toàn, lệnh CLI, quyền cho API trên máy

### Task 6: Lõi cài và gỡ

**Files:**
- Create: `lib/hooks/install.js`
- Test: `tests/hooks-install.test.mjs`

**Interfaces:**
- Produces:
  - `binDir(dir) → string` (`<dir>/bin`); `installBin(dir, {repoRoot, execPath}) → {hook: string, node: string}`
    chép `hook/terrarium-hook.js` vào `bin/` (0700, file 0600), ghi `bin/node-path` chứa `execPath`.
  - `hookCommand({node, hook, vendor}) → string`: `"<node>" "<hook>" <vendor>` (đường dẫn trong nháy kép; từ chối
    đường dẫn có nháy kép hoặc xuống dòng).
  - `isOurs(command) → boolean`: lệnh có chứa `/bin/terrarium-hook.js"`.
  - `planJson(file, mutate) → {file, exists, before: string|null, after: string, changed: boolean, refuse?: string}`
    đọc file JSON, áp `mutate(obj) → obj`, không ghi gì.
  - `applyPlan(plan) → void`: sao lưu một lần vào `<file>.terrarium.bak` (không ghi đè bản sao lưu đã có), ghi
    nguyên tử (file tạm cùng thư mục rồi `rename`), giữ quyền file cũ, file mới tạo thì 0600.
  - `restore(file, removeOurs) → 'restored' | 'edited' | 'untouched'`.

- [ ] **Step 1: Test đỏ:**

```js
test('planJson on a missing file plans to create it and applyPlan makes parent dirs', ...)
test('planJson refuses a symlink, invalid JSON, and JSON with comments', ...)   // refuse có lý do, after không dùng
test('applyPlan backs up once and never overwrites an existing backup', ...)
test('applyPlan keeps the file mode and writes atomically', ...)     // không còn file tạm sau khi xong
test('running the same plan twice changes nothing the second time', ...)   // changed === false
test('restore gives the original bytes back when only our entries were added', ...)   // 'restored'
test('restore removes only our entries when the user edited the file since', ...)     // 'edited'
test('hookCommand quotes paths with spaces and refuses a quote or newline in a path', ...)
test('installBin copies the hook with mode 0600 in a 0700 dir and records the node path', ...)
```

- [ ] **Step 2–4:** đỏ → viết → xanh. Mọi ghi file đi qua `applyPlan`; không có `writeFileSync` nào khác trong
  `install.js` ngoài `installBin`.
- [ ] **Step 5: Commit** `feat: plan, apply and undo edits of an agent's config file`

### Task 7: Mục hook cho Claude Code và Codex

**Files:**
- Create: `lib/hooks/vendors.js`
- Test: `tests/hooks-vendors.test.mjs`

**Interfaces:**
- Consumes: `planJson`, `hookCommand`, `isOurs` (Task 6).
- Produces: `VENDORS = { claude, codex }`, mỗi hãng `{ id, label, detect(home) → boolean, configFile(home) → string,
  events: string[], syncOnly: string[], add(obj, command) → obj, remove(obj) → obj, note?: string }`.
  `detect`: thư mục cấu hình của hãng tồn tại (`~/.claude`, `~/.codex`).

Dạng mục phải sinh ra:

```json
{ "hooks": { "PreToolUse": [ { "matcher": "*", "hooks": [
  { "type": "command", "command": "\"/abs/node\" \"/home/u/.claude-terrarium/bin/terrarium-hook.js\" claude",
    "async": true } ] } ] } }
```

- Claude, file `~/.claude/settings.json`. Sự kiện: `SessionStart, UserPromptSubmit, PreToolUse, PostToolUse,
  PostToolUseFailure, PermissionRequest, Notification, SubagentStart, SubagentStop, Stop, StopFailure, SessionEnd`.
  `matcher: "*"` chỉ cho ba sự kiện tool; các sự kiện khác không có khoá `matcher`. `async: true` cho mọi sự kiện
  trừ `SessionEnd` (`syncOnly`).
- Codex, file `~/.codex/hooks.json`. Sự kiện: `SessionStart, UserPromptSubmit, PreToolUse, PostToolUse,
  PermissionRequest, SubagentStart, SubagentStop, Stop, Interrupt, SessionEnd`. `async: true` trừ `SessionEnd` và
  `Interrupt`. `note`: "Run /hooks in Codex and approve the Terrarium entries."

- [ ] **Step 1:** Mở tài liệu hook hiện hành của Codex và xác nhận file `hooks.json` dùng đúng dạng lồng
  `hooks → <Sự kiện> → [{matcher?, hooks: [{type, command, async}]}]`. Nếu khác, sửa `add`/`remove` của `codex` theo
  tài liệu và ghi dạng thật vào `tests/fixtures/hooks/README.md`.
- [ ] **Step 2: Test đỏ:**

```js
test('add puts one entry per event and keeps every existing user hook untouched', ...)
test('add twice leaves exactly one of our entries per event', ...)
test('add after the node path changed replaces our entry instead of adding a second', ...)
test('remove deletes only entries where isOurs(command), and drops arrays and keys it emptied', ...)
test('SessionEnd has no async flag; tool events carry matcher "*"; others have no matcher', ...)
test('a settings file with other top-level keys keeps them byte-for-byte in order', ...)
```

- [ ] **Step 3–4:** viết → xanh. **Step 5: Commit** `feat: hook entries for Claude Code and Codex`

### Task 8: Lệnh `hooks`, `doctor`

**Files:**
- Modify: `lib/terrarium-config.js` (`runCommand`), `server.js` (`main()` chuyển lệnh)
- Test: `tests/hooks-cli.test.mjs`

**Interfaces:**
- Consumes: Task 6, 7.
- Produces: `node server.js hooks status | install [--vendor <id>]… [--yes] | uninstall [--vendor <id>]…`,
  `node server.js doctor`. Mã thoát 0 khi xong, 1 khi có hãng bị từ chối, 2 khi sai cú pháp.

Hành vi `hooks install`:
1. `installBin`. 2. Với mỗi hãng `detect` được (hoặc nêu bằng `--vendor`): lập plan. 3. In cho từng file: đường dẫn,
"will create" hoặc "will edit", số mục sẽ thêm, và đường dẫn bản sao lưu. 4. Không có `--yes` thì hỏi `Proceed?
[y/N]` trên TTY; không phải TTY và không có `--yes` thì không ghi gì, thoát 1. 5. Áp dụng; hãng có `refuse` thì bỏ
qua và in lý do. 6. In `note` của hãng.

`doctor` in từng dòng `ok` / `problem`: Node ở `bin/node-path` còn chạy được; file hook trong `bin/` giống file trong
repo; socket có server đang nghe; với mỗi hãng: số mục của ta trong file cấu hình so với số sự kiện.

- [ ] **Step 1: Test đỏ** (chạy `runCommand` với `home` tạm, `stdin`/`stdout` giả):

```js
test('install without --yes on a non-TTY writes nothing and exits 1', ...)
test('install --yes --vendor claude creates settings.json, a backup rule and bin/', ...)
test('install prints every file it will touch before asking', ...)
test('uninstall brings settings.json back to its original bytes', ...)
test('status reports installed, partial and not installed', ...)
test('doctor flags a missing node, a changed hook file, a dead socket', ...)
test('no command reads a credentials file', () => {      // SEC-1, kiểm tĩnh
  for (const f of walk(['lib', 'hook', 'server.js']))
    assert.doesNotMatch(read(f), /\.credentials\.json|auth\.json|oauth_creds|security find-/)
})
```

- [ ] **Step 2–4:** đỏ → viết → xanh. **Step 5: Commit** `feat: hooks install, uninstall, status and doctor`

### Task 9: Quyền cho mọi request tới API trên máy

**Files:**
- Create: `lib/local-auth.js`
- Modify: `server.js` (`createHandler`: gắn kiểm quyền ngay sau `hostAllowed`), `lib/terrarium-config.js` (lệnh
  `open`), `tools/golden.mjs`, `tools/perf-frame.mjs`, `tools/shot.mjs`, `tools/capture-scene.mjs` (xin cookie trước
  khi mở trang), `web/office.js` (bỏ `?server=`), `docs/hub-setup.md` (bỏ mục `ALLOWED_ORIGIN`)
- Test: `tests/local-auth.test.mjs`, thêm vào `tests/server-local.test.mjs`

`createHandler({…, auth = null})`: `auth` là `null` thì không kiểm quyền (để sáu file test đang gọi `createHandler`
trực tiếp không phải đổi); `main()` **luôn** truyền `createLocalAuth` thật, và có một test khẳng định điều đó. Các
công cụ trong `tools/` tự bật `server.js` bằng `HOME` tạm: sau khi server lên, chúng đọc `local-secret` trong `HOME`
tạm đó và gọi `/open` kèm header bí mật để lấy cookie cho trình duyệt điều khiển.

**Interfaces:**
- Produces: `createLocalAuth({dir, now, random}) → { secret(): string, check(req) → boolean,
  openTicket() → string, handleOpen(req, res) → boolean }`.
  - Bí mật lần cài: 32 byte ngẫu nhiên dạng hex, file `<dir>/local-secret` quyền 0600, tạo khi chưa có.
  - `check`: đúng khi header `x-terrarium-secret` bằng bí mật (so bằng `timingSafeEqual`), hoặc cookie `tr_local`
    là một token phiên web còn hạn. Token phiên web là giá trị ngẫu nhiên riêng, giữ trong RAM và trong file
    `<dir>/web-sessions.json` (0600), hạn 30 ngày; **cookie không bao giờ chứa bí mật lần cài**.
  - `openTicket()`: vé dùng một lần, hạn 60 giây, giữ trong RAM.
  - `handleOpen`: xử lý `GET /open?t=<vé>`: vé đúng → `Set-Cookie: tr_local=<token>; HttpOnly; SameSite=Strict;
    Path=/; Max-Age=2592000` rồi 302 về `/`. Request có header bí mật đúng tới `/open` (không cần vé) cũng được cấp
    cookie: đường này cho app hình nền.
- Lệnh `node server.js open`: gọi server đang chạy bằng header bí mật để lấy vé (`POST /api/open-ticket`), in và mở
  `http://localhost:<port>/open?t=<vé>`.

Tên host: cổng điều khiển chỉ nhận `Host: localhost:<cổng>` (và các mục `ALLOWED_HOSTS`); `127.0.0.1:<cổng>` và
`[::1]:<cổng>` trả 403 kèm một dòng "use http://localhost:<port>". Lý do: cookie gắn theo tên host, và GĐ6c dùng
`127.0.0.1` cho cổng chỉ-xem; tách tên host thì cookie của cổng điều khiển không bao giờ được gửi sang đó.
`ALLOWED_ORIGIN` và tham số `?server=` (xem trang từ origin khác) bị bỏ: chúng không đi cùng được với luật (3) dưới
đây. Anh PO đã đồng ý bỏ ngày 02/12.

Luật trong `createHandler`, theo thứ tự: (1) `hostAllowed` với luật tên host ở trên; (2) `/open` và `/web/*` (file tĩnh) không cần
quyền; (3) request có header `sec-fetch-site` khác `same-origin` và khác `none` → 403; (4) mọi đường dẫn khác cần
`auth.check(req)`: thiếu thì `GET /` và `GET /index.html` trả 401 kèm một trang HTML ngắn hướng dẫn chạy
`node server.js open`, các đường dẫn khác trả 401 JSON `{"error": "unauthorized"}`.

- [ ] **Step 1: Test đỏ:**

```js
test('GET /snapshot, /events, /api/log, /api/layout without credentials are 401', ...)
test('the same requests pass with the secret header, and with a cookie from /open', ...)
test('an open ticket works once and expires after 60 s', ...)
test('the cookie value is not the install secret and not derived from it', ...)
test('a wrong secret of the same length is refused in constant time path', ...)   // dùng timingSafeEqual
test('Sec-Fetch-Site: cross-site is refused even with a valid cookie', ...)
test('GET / without credentials is a 401 page that names the open command, not a redirect', ...)
test('the page already open before the upgrade gets 401 on /events and shows the hint once', ...)
test('web sessions survive a server restart and die after 30 days', ...)
test('local-secret is created with mode 0600 and is never logged', ...)
test('Host 127.0.0.1:<port> and [::1]:<port> are refused on the control port', ...)
test('main() always builds the handler with a real auth', ...)
test('createHandler without auth behaves exactly as before', ...)            // sáu file test cũ không đổi
test('golden, perf-frame and shot open the page with a cookie from /open', ...)   // chạy mỗi công cụ một khung
```

- [ ] **Step 2–4:** đỏ → viết → xanh. Trang (`web/`): khi `/events` hoặc `/snapshot` trả 401, hiện một dòng qua
  `tr('…')` hướng dẫn chạy lệnh `open`, và ngừng thử lại. Thêm khoá i18n cho 7 ngôn ngữ.
- [ ] **Step 5: Commit** `feat: every local API request needs the install secret or a web session`

### Task 10: Hình nền và plugin sau khi có quyền

**Files:**
- Modify: `wallpaper/Sources/LiveWallpaper/WallpaperController.swift`, `ServerSupervisor.swift`,
  `hooks/register.ts`, `README.md`
- Test: `tests/wallpaper-cmd.test.mjs` (phần lệnh), thử tay cho app

**Interfaces:**
- Consumes: `/open` nhận header bí mật (Task 9).

- [ ] **Step 0:** URL mặc định của app giữ `http://localhost:4317/?wallpaper=1` (đã là `localhost`); nếu người dùng
  đã đặt `defaults … url` thành `127.0.0.1` thì app đổi sang `localhost` và ghi một dòng log.
- [ ] **Step 1:** `ServerSupervisor`: phép dò `HEAD` gửi kèm header `X-Terrarium-Secret` đọc từ
  `~/.claude-terrarium/local-secret`; coi 401 là "server sống nhưng chưa có quyền", không khởi động thêm server.
- [ ] **Step 2:** `WallpaperController`: trước khi nạp trang, gọi `GET /open` kèm header bí mật bằng chính
  `WKWebView` (qua `URLRequest` có header) để nhận cookie, rồi nạp URL hình nền. File bí mật chưa có thì chờ lần dò
  kế tiếp.
- [ ] **Step 3:** `hooks/register.ts`: sau khi server lên, toast thêm dòng "run `node <root>/server.js open` to view".
- [ ] **Step 4:** `README.md`: mục chạy tay và mục hình nền nêu lệnh `open`; mục mới "Agents from other tools" nêu
  `hooks install`.
- [ ] **Step 5:** Thử tay trên máy thật: build app hình nền (`node server.js wallpaper build`), bật, thấy đảo; tắt
  server, app tự bật lại và vẫn thấy đảo.
- [ ] **Step 6: Commit** `feat: the wallpaper app and the plugin open the page with the secret`

### Cổng đợt 2

- [ ] `tools/test.sh all`, `tools/test.sh perf`.
- [ ] Thử tay với `HOME` tạm: `hooks install --yes`, xem `settings.json` và `hooks.json`; `hooks uninstall`, so byte
  với bản gốc.
- [ ] Thử tay trên máy thật của người làm (có đồng ý): cài hook cho Codex, duyệt bằng `/hooks`, chạy một phiên Codex,
  thấy agent trên trang local; tắt server giữa chừng, Codex không chậm thấy được.
- [ ] Báo anh PO; ghi danh sách dọn.

---

## Đợt 3: OpenCode, Gemini, transcript của Codex, tài liệu

### Task 11: OpenCode

**Files:**
- Create: `hook/opencode-plugin.js`
- Modify: `lib/hooks/translate.js`, `lib/hooks/vendors.js`, `lib/hooks/install.js` (cài kiểu "chép file")
- Test: `tests/hooks-opencode.test.mjs`, `tests/fixtures/hooks/opencode/*.json`

**Interfaces:**
- Produces: `VENDORS.opencode` với `configFile(home)` = `~/.config/opencode/plugins/terrarium.js` và
  `kind: 'file'` (cài bằng cách chép `hook/opencode-plugin.js`, gỡ bằng cách xoá file nếu nội dung còn là của ta).
  Plugin ghi dòng IPC với `vendor: 'opencode'`, cùng giao thức và cùng hạn 150 ms như hook.

- [ ] **Step 1:** Mở tài liệu plugin hiện hành của OpenCode. Xác định API đang là V1 (`event: async ({event})`) hay
  V2 (`ctx.event.subscribe`), và tên sự kiện thật cho: tạo phiên, phiên con (có `parentID`), trước và sau tool, hỏi
  quyền, rảnh, lỗi, xoá phiên. Ghi vào `tests/fixtures/hooks/README.md` kèm phiên bản OpenCode.
- [ ] **Step 2:** Thu fixture bằng một plugin thử ghi mọi sự kiện ra file (như Task 1).
- [ ] **Step 3: Test đỏ:** plugin chỉ ghi các khoá cho phép; không trả giá trị nào làm đổi hành vi OpenCode (mọi
  handler trả `undefined`); lỗi IPC không ném ra ngoài; bảng dịch `session.created → start`, phiên có cha →
  `sub_start`, `tool.execute.before/after → tool_start/tool_end`, `permission.asked → wait`, `session.idle → idle`,
  `session.error → error`, `session.deleted → end`.
- [ ] **Step 4–5:** viết → xanh.
- [ ] **Step 6: Commit** `feat: OpenCode agents through a passive plugin`

### Task 12: Gemini CLI và Antigravity

**Files:**
- Modify: `lib/hooks/translate.js`, `lib/hooks/vendors.js`
- Test: `tests/hooks-gemini.test.mjs`, `tests/fixtures/hooks/gemini/*.json`

- [ ] **Step 1:** Xác định sản phẩm đang được hỗ trợ: trang tài liệu Gemini CLI ghi nó đã được thay bằng Antigravity
  CLI cho người dùng miễn phí từ 18/6/2026. Kiểm tra Antigravity CLI có hệ hook không và có dùng lại
  `~/.gemini/settings.json` không. Ghi kết luận vào README của fixture. **Nếu cả hai đều có hook cùng dạng:** một mục
  `VENDORS.gemini` phục vụ cả hai. **Nếu Antigravity không có hook:** chỉ hỗ trợ Gemini CLI và ghi rõ trong README
  của repo; không tự đọc file của Antigravity.
- [ ] **Step 2:** Thu fixture (như Task 1).
- [ ] **Step 3: Test đỏ:** bảng dịch `SessionStart → start`, `BeforeAgent → prompt`, `BeforeTool → tool_start`,
  `AfterTool → tool_end`, `Notification` loại `ToolPermission` → `wait`, `AfterAgent → idle`, `SessionEnd → end`;
  nhóm tool `run_shell_command → Bash`, `write_file`/`replace` → `Edit`, `read_file`/`read_many_files` → `Read`,
  `search_file_content`/`glob` → `Grep`, `web_fetch`/`google_web_search` → `WebFetch`; mục hook không có `async`;
  hook in đúng `{}` cho mọi sự kiện của fixture (đã có ở Task 2, chạy lại trên fixture thật).
- [ ] **Step 4–5:** viết → xanh. Đo: mỗi lần gọi hook đồng bộ dưới 50 ms trung vị.
- [ ] **Step 6: Commit** `feat: Gemini CLI agents through hooks`

### Task 13: Transcript của Codex khi chưa có hook

**Files:**
- Create: `lib/codex-rollout.js`
- Modify: `server.js` (`scan()`), `lib/hooks/table.js` (nhận sự kiện có `source: 'transcript'`)
- Test: `tests/codex-rollout.test.mjs`, `tests/fixtures/transcripts/codex/*.jsonl`

**Interfaces:**
- Produces: `rolloutEvents(entry, file) → HookEvent[]` (cùng dạng `HookEvent`, thêm `source: 'transcript'`);
  `ROLLOUT_RE` khớp `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl`.
- Luật trộn trong bảng: agent đã nhận một sự kiện `source` khác `'transcript'` trong 15 phút gần nhất thì bỏ qua sự
  kiện transcript của nó (hook thắng).

- [ ] **Step 1:** Thu hai file rollout thật (một phiên có tool, một phiên bị ngắt), xoá nội dung nhạy cảm, ghi lại
  các loại dòng thấy được vào README của fixture.
- [ ] **Step 2: Cổng quyết định.** Nếu rollout không có dấu phân biệt được "bắt đầu tool", "xong tool" và "hết lượt"
  thì dừng task này: ghi phát hiện vào `tools/README.md`, báo anh PO rằng Codex chỉ hiện khi đã duyệt hook, và
  chuyển sang Task 14. Nếu có thì làm tiếp.
- [ ] **Step 3: Test đỏ:** từng loại dòng → sự kiện đúng; dòng lạ → mảng rỗng, không ném lỗi; không trường văn bản
  nào của rollout xuất hiện trong sự kiện; file quá 64 MB chỉ đọc phần đuôi (dùng lại `readAppended`); agent có hook
  không bị transcript ghi đè.
- [ ] **Step 4–5:** viết → xanh. `scan()` chỉ quét `~/.codex/sessions` khi thư mục tồn tại và chỉ file sửa trong
  `ACTIVE_MS`.
- [ ] **Step 6: Commit** `feat: Codex agents from rollout files until hooks are approved`

### Task 14: Tài liệu và ghi nhận

**Files:**
- Modify: `README.md`, `CHANGELOG.md`, `tools/README.md`
- Test: `tests/local-no-network.test.mjs`

- [ ] Test (US-15 AC1): bật `server.js` ở chế độ chưa nối hub với `HOME` tạm, `fetch` và `net.connect`/`https.request`
  được bọc để ghi lại đích; chạy 3 giây với một phiên Claude mẫu và một dòng hook Codex; khẳng định không có kết
  nối nào tới host khác `localhost`/`127.0.0.1`/đường dẫn socket.
- [ ] `CHANGELOG.md` mục `[Unreleased]`: **Added** agent của Codex, OpenCode, Gemini trên trang local; lệnh
  `hooks install/uninstall/status`, `doctor`, `open`. **Changed** trang local và mọi API trên máy cần mở bằng lệnh
  `open` một lần mỗi trình duyệt.
- [ ] `README.md`: bảng "hãng nào thấy được gì" lấy từ bảng độ tin cậy trong bản thiết kế (mục A2.1); mục riêng tư:
  hook chỉ đọc tên sự kiện, id phiên, tên tool, thư mục; không đọc prompt, tham số tool hay file đăng nhập.
- [ ] `tools/README.md`: số đo độ trễ hook của từng hãng.
- [ ] **Commit** `docs: agents from other tools, the hook commands, the local secret`

### Cổng đợt 3 (cổng của cả bước 6-0)

- [ ] `tools/test.sh all`, `tools/test.sh perf`, `tools/golden-check.sh <DIR> base-m`.
- [ ] Đối chiếu điều kiện xong:
  - Agent Codex hiện trên trang local với trạng thái đúng (US-10 AC1, AC2 ở chế độ Local).
  - Test bí mật mồi xanh (`tests/hook-program.test.mjs`).
  - Tắt server thì agent không chậm thấy được; trung vị hook dưới 50 ms (NFR-P4).
  - `/snapshot` không có bí mật → 401 (SEC-12, US-15 AC4).
  - `hooks uninstall` trả file cấu hình về đúng byte ban đầu (FR-C6).
- [ ] Một review toàn bộ nhánh (theo `docs/workflow.md` §1 cỡ L), rồi một task dọn cho danh sách dọn của ba đợt.
- [ ] Báo anh PO và hỏi có push không.

## Ngoài phạm vi của plan này

Gửi gì lên hub (GĐ6a, 6c); gói npm và chạy nền bằng launchd (GĐ6c); Windows (GĐ6e: kênh IPC bằng thư mục hàng chờ);
Cursor; phân biệt hãng trên hình (C3: không làm).
