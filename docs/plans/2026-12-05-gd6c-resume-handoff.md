# Bàn giao GĐ6 (Hub): làm tiếp 6c từ Task 5

Ngày viết: 05/12/2026. Người viết: session điều phối GĐ6 (Claude).

Người đọc là session Claude Code sẽ làm tiếp bước 6c. Hãy đọc hết file này trước khi làm bất cứ việc gì. Mọi con số,
nhánh và đường dẫn dưới đây đã được kiểm lại với `git` vào ngày viết.

---

## 0. Việc của anh, tóm trong 5 dòng

1. Dự án `ai-terrarium` (repo `luanle912/ai-terrarium`) là một plugin Claude Code. Nó vẽ các session AI thành người
   pixel trên một hòn đảo isometric. GĐ6 thêm **Hub**: một server chứa tới 1000 đảo và là nguồn sự thật của chúng.
2. Bước **6c** ("connector macOS") nối một máy Mac vào hub. **Đợt 1 (Task 1–4) đã xong và đã qua cổng.**
3. Việc của anh là làm **đợt 2**:
   - Task 5, 6, 7, 8;
   - task dọn của đợt 2;
   - review toàn nhánh và **một** đợt sửa;
   - cổng cuối;
   - báo cáo cho anh Kiet.
4. Làm việc trong worktree **có sẵn** `/Users/kham/Documents/ai-terrarium/.claude/worktrees/hub-gd6c-connector-53a4a8`,
   nhánh `claude/hub-gd6c-connector-53a4a8`, HEAD `5fb8e85`. **Không tạo nhánh mới. Không tạo worktree mới.**
5. **Không push. Không hỏi chuyện push.** Anh Kiet tự nói khi nào push.

---

## 1. Người và cách làm việc

- **Anh Kiet là PO.** Báo cáo cho anh ấy bằng **tiếng Việt**, ngắn gọn. Có bảng thì dùng bảng. Trả lời thẳng vào câu
  hỏi. Không kể lể quy trình.
- Thứ tự ưu tiên: lời anh Kiet nói trực tiếp, rồi tới file này, rồi spec, rồi plan.
  - Spec là `docs/specs/2026-11-23-hub-gd6-system-design.md`. **Spec thắng plan khi hai bên mâu thuẫn**, trừ những chỗ
    ledger đã có Ruling khác (xem mục 4).
- Quy trình được ghi trong `docs/workflow.md`. Đây là quy trình gọn anh Kiet yêu cầu ngày 01/12:
  - Chọn cỡ việc trước (S/M/L). 6c là cỡ L, chia hai đợt.
  - Mỗi task: một agent implementer, rồi **một** lượt review.
    - Chỉ lỗi **Critical** hoặc **Important** mới mở vòng sửa.
    - Lỗi Minor gom vào **một** task dọn cho mỗi đợt.
  - Bản sửa dưới khoảng 50 dòng và không đổi logic thì controller tự đọc diff, không cần review lại.
  - Khi đang làm, chạy test nhanh bằng `tools/test.sh` (bỏ qua test đo thời gian), hoặc `tools/test.sh fast <file>`.
  - Cổng đầy đủ chỉ chạy **một lần mỗi đợt**: `tools/test.sh all`, `tools/test.sh perf`, và golden.
  - Golden **chỉ** chạy qua `tools/golden-check.sh`, vì script này có giới hạn thời gian. Đừng chạy
    `tools/golden.mjs` trần: từng có lần nó treo 86 phút.
  - **Không bao giờ chạy bộ test cùng lúc với golden.**
  - Tiêu đề commit ≤ 72 ký tự. Cuối mỗi commit có dòng:
    `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
- Nên dùng skill `superpowers:subagent-driven-development`:
  - Ledger và các brief đã có sẵn (mục 3).
  - Chọn model đúng sức việc:
    - opus cho task cần phán đoán hoặc đụng nhiều file;
    - sonnet cho review nhỏ và bản sửa nhỏ.
  - **Không cho hai implementer cùng sửa code một lúc.** Task 5–6 đều sửa `server.js`, nên làm lần lượt.
- Khi gặp chỗ mơ hồ:
  - Tự quyết, rồi ghi vào ledger theo dạng `Ruling: <quyết gì> — <vì sao> — <sai thì tốn gì>`, và làm tiếp.
  - Chỉ dừng để hỏi khi việc đó không đảo ngược được, liên quan bảo mật, hoặc tác động ra ngoài worktree.

### Quota

Anh Kiet đang phải để dành quota. Ngày 02/12 anh đã cho dừng 6c sau đợt 1 vì lý do này. Vì vậy:
- Đừng chạy lại thứ đã đạt.
- Đừng mở review thừa.
- Đừng gửi nhiều reviewer khi một reviewer là đủ.
- Nếu anh Kiet bảo dừng giữa chừng: ghi điểm tiếp tục vào ledger rồi dừng sạch.

---

## 2. Luật không được phá (bản gốc của anh Kiet, áp cho mọi bước GĐ6)

- Không đọc file đăng nhập hay keychain của các agent AI.
- Dữ liệu chỉ đi một chiều: máy → hub.
  - Hub không bao giờ khiến máy chạy lệnh, tải code hay đổi cấu hình.
  - Tiến trình nền chỉ đọc các trường đã biết trong phản hồi của hub.
  - `Retry-After` kẹp ở 300 giây.
  - Layout nhận từ hub ≤ 262144 byte; khung SSE ≤ 65536 byte. Quá cỡ thì bỏ.
- Hook không in gì (riêng Gemini in `{}`), luôn thoát 0, không dùng hook kiểu HTTP.
- Chỉ gói v1 đã lọc mới rời máy. Người xem không thấy tên project, hãng, model hay định danh máy.
- Token máy, token chỉ-xem, `deviceSecret`, `accountSecret`:
  - chỉ nằm trong `config.json` (quyền 0600) trong một thư mục 0700;
  - **không bao giờ** xuất hiện trong log, URL, output CLI (kể cả vài ký tự cuối) hay trình duyệt.
- Hub là một server duy nhất, không dùng package ngoài.
- Mỗi module `web/` ≤ 700 dòng.
- Chữ trên web đi qua `tr()` và có đủ 7 ngôn ngữ: vi, en, ja, ko, zh, es, th.
- Lệnh và chữ của CLI bằng tiếng Anh.
- Không tự cập nhật: không đoạn code nào tải hay chạy mã từ mạng. Muốn cập nhật thì người dùng chạy lại `connect`.
- Gói npm:
  - có scope, `dependencies` rỗng;
  - **không** có script `preinstall`, `install`, `postinstall` hay `prepare`.
- **An toàn trên máy anh Kiet (bắt buộc):**
  - Test (và chính anh) **không bao giờ** gọi `launchctl` thật. Mọi lời gọi đi qua hàm `run(argv)` tiêm được.
  - Không đụng thư mục thật `~/.claude-terrarium`.
  - Không bind cổng 4317. Đó là server anh Kiet đang dùng.
  - Không cài LaunchAgent lên máy này.
  - Test dùng HOME tạm và cổng trống.
- **Không bao giờ:**
  - chạy `npm publish`;
  - tạo token hay tài khoản npm;
  - kích hoạt bản phát hành;
  - push.

Bản đầy đủ các ràng buộc dành cho agent con nằm ở `.superpowers/sdd/2026-12-01-hub-gd6c-connector-macos-plan/constraints.md`
trong worktree. **Dán đường dẫn file đó vào mọi brief gửi implementer và reviewer.**

---

## 3. Chỗ để đọc (theo thứ tự)

Mọi đường dẫn dưới đây tính từ worktree `hub-gd6c-connector-53a4a8`.

1. **Ledger 6c:** `.superpowers/sdd/2026-12-01-hub-gd6c-connector-macos-plan/progress.md`
   - Ghi lại mọi Ruling, mọi lỗi Minor đã hoãn, và kết quả các cổng.
   - Dòng cuối ghi `STOPPED here … RESUME AT: Task 5`.
   - Thư mục `.superpowers` bị git bỏ qua, nên nó **không** nằm trong commit. Đừng chạy `git clean -fdx`.
2. **Ràng buộc chung:** `.superpowers/sdd/2026-12-01-hub-gd6c-connector-macos-plan/constraints.md`
3. **Brief đã tách sẵn** cho đợt 2: `task-5-brief.md`, `task-6-brief.md`, `task-7-brief.md`, `task-8-brief.md`, cùng
   thư mục với ledger. Report của implementer đặt cạnh brief, ví dụ `task-5-report.md`.
4. **Plan:** `docs/plans/2026-12-01-hub-gd6c-connector-macos-plan.md`. Đọc mục Global Constraints, Review Focus, rồi
   Task 5–8.
5. **Spec:**
   - `docs/specs/2026-11-23-hub-gd6-system-design.md`: A2.3–A2.5, C5, D7.
   - `docs/specs/2026-11-23-hub-gd6-requirements.md`: FR-C1–C4, C9–C15, FR-S6; NFR-P5; SEC-2, 10, 12, 13, 19.
6. **Bàn giao gốc của GĐ6:** `docs/plans/2026-12-01-hub-gd6-handoff.md`
7. **Quy trình:** `docs/workflow.md`
8. **Ghi chú trạng thái các bước trước** (để tra cứu khi cần, không bắt buộc đọc):
   `/Users/kham/Library/Application Support/Claude/side-session-notes/local_687c99df-b56d-45ed-a7f3-cfd4bf4963cd/`
   - `6a-status.md`, `6a-sdd-ledger.md`
   - `6b-status.md`, `6b-sdd-ledger.md`
   - `gd6-0-hooks.md`, `gd6-0-ledger.md`
   - `6c-status.md`

Script của skill SDD:
- Review package: `bash /Users/kham/.claude/plugins/cache/claude-plugins-official/superpowers/7.0.2/skills/subagent-driven-development/scripts/review-package PLAN BASE HEAD`
- Brief: `.../scripts/task-brief PLAN N`. Các brief của 6c đã tách sẵn rồi.

---

## 4. Tình trạng hiện tại, chi tiết

### 4.1 Các bước của GĐ6

| Bước | Nội dung | Nhánh | HEAD | Tình trạng |
|---|---|---|---|---|
| GĐ5 | Xây Đảo (nền) | `claude/island-builder-gd5` | 6d1dbc6 | Xong, chưa push |
| Tài liệu | spec và plan GĐ6 | `claude/hub-phase-6-architecture-05ef60` | 5bdf241 | Đã merge vào các nhánh dưới |
| 6-0 | Hook nhiều hãng trên máy | `claude/hub-gd6-0-hooks-8dc490` | 7242104 | Xong, qua cổng |
| 6a | Nền hub | `claude/hub-gd6a-foundation-306a7b` | c12d8a4 | Xong, qua cổng; danh sách tên đảo anh Kiet đã duyệt 03/12 |
| 6b | Layout trên hub | `claude/hub-gd6b-layouts-a770f2` | e684345 | Xong, qua cổng (cắt từ 6a) |
| **6c** | **Connector macOS** | **`claude/hub-gd6c-connector-53a4a8`** | **5fb8e85** | **Xong đợt 1, dừng trước Task 5** |
| 6d | Ra mắt (máy chủ, sao lưu, giám sát, chính sách) | — | — | Chưa làm; **anh không làm** |
| 6e/6f | Windows và Linux | — | — | Chưa làm; **anh không làm** |

Không nhánh nào được push.

Nhánh 6c chứa toàn bộ: GĐ5 + tài liệu + 6a + 6b + 6-0 (đã merge ở commit `66da172`) + đợt 1 của 6c.

### 4.2 Bước 0 và đợt 1 của 6c (đã xong)

- **Bước 0, merge 6-0 (`66da172`):**
  - Xung đột ở `server.js` (5 chỗ), `tests/server-local.test.mjs`, i18n ×7, `web/office-render.js`, CHANGELOG,
    `docs/hub-setup.md`, `tools/README.md`. Tất cả đã gỡ bằng tay; chi tiết trong ledger.
  - Cổng sau merge: all đạt (chỉ test đo thời gian trượt khi máy tải nặng); golden gd5-final 7 nền × 12/12.
- **Task 1** `799ac22`: gói npm, lệnh `terrarium`, `bin/terrarium.js`, `cli()` trong `server.js`. Review sạch.
- **Task 2** `029d892` → `78cd27a`: `connect`, `disconnect` (`leave` là tên khác của `disconnect`), `lib/mode.js`,
  `lib/app-install.js`.
  - Có 1 vòng sửa lỗi Important: khi gỡ hook thất bại thì uninstall vẫn giữ `bin`.
- **Task 3** `9a66310`: `lib/launchd.js`, LaunchAgent, chỉ một tiến trình server trên mỗi máy. Review sạch.
- **Task 4** `7c990a1` → `8a078f0`: tiến trình nền ở chế độ Hub.
  - Gửi agent của **mọi hãng**.
  - Gặp 401 thì chuyển sang trạng thái `revoked`, dừng gửi, cứ 10 phút kiểm lại `device/me`.
  - Có thêm `claude-hub.html`, `web/hub-pointer.js` và `GET /api/mode`.
  - Có 1 vòng sửa lỗi Important: `status` báo `slow_down` trong suốt thời gian chờ sau 429.
- **Task dọn đợt 1** `66ce5bf` → `b681482` (4 commit): 16 điểm nhỏ. Danh sách nằm trong ledger.
- **Sửa test treo `perf`** `5fb8e85`: `tests/server-hub-mode.test.mjs` khởi động server con ngay trong `before()` ở
  cấp file. Khi `perf` lọc theo tên thì các test bị bỏ qua nhưng tiến trình con vẫn sống, làm cổng treo 2,5 giờ.
  Bản sửa: chỉ dựng server khi cần, dựng một lần rồi dùng lại.
  - **Bài học cho đợt 2:** file test mới không được tạo tiến trình hay server trong hook cấp file.
- **Cổng đợt 1:**
  - `all` 3169/3184. 15 test trượt đều là test đo thời gian hoặc cấp phát, chạy lúc máy tải khoảng 15, trên các file
    6c không đụng tới.
  - `perf` 290/290, đã bao cả 15 test kia.
  - golden base-m 12/12.
  - **ĐẠT.**

### 4.3 Các Ruling đã chốt (đừng đảo lại)

Bản đầy đủ trong bảng "Pre-flight scan" của ledger. Quan trọng nhất:
- **Thư mục cấu hình** giữ `~/.claude-terrarium/`, không dùng `~/.terrarium/` như spec A2.3.
- **Tên gói** tạm là `@ai-terrarium/cli`, **chờ anh Kiet chốt**.
  - Tên chỉ khai ở **một chỗ** là `package.json`; code đọc từ đó.
  - Spec A2.5 ghi `@terrarium/cli`. Đừng tự đổi.
- **`status`** không in phần nào của token.
- **Tên trạng thái của publisher** giữ như cũ: off, connecting, sending, private, offline, standby, revoked, paused,
  rejected.
  - Lý do: trang web và i18n đang dùng các tên này.
  - 401 thì vào `revoked`, còn `status` in `unauthorized` kèm "Run: terrarium connect".
- **Task 4 gửi mọi hãng lên hub.** Ruling này thay quyết định tạm "chỉ Claude" của 6-0.
- **Leave trên web:** trả lời request trước, chỉ xoá plist, không tự bootout job của chính nó. CLI `disconnect` thì có
  bootout.
- **Task 7:** chỉ viết workflow và tài liệu. **Không bao giờ publish.**
- **Các bước thử tay** cần Mac thật, `launchctl` thật hoặc cổng 4317 thì **không chạy**. Liệt kê chúng cho anh Kiet.

---

## 5. Việc còn lại: đợt 2

Ghi `BASE` (`git rev-parse HEAD`) trước mỗi lần giao việc. Làm **lần lượt**, vì Task 5 và 6 đều sửa `server.js`.

### Task 5: Cổng chỉ-xem (`task-5-brief.md`)

- **File:**
  - tạo `lib/view-relay.js`, `web/view-boot.js`;
  - sửa `server.js`, `web/world-local.js`.
- **Ý chính:** ở chế độ Hub, tiến trình nền mở thêm một cổng chỉ-xem (`viewPort`, chọn ngẫu nhiên lúc `connect`). Cổng
  này phát lại luồng và layout **đảo của chính mình** từ hub cho app hình nền.
  - Chỉ cho xem: không có API điều khiển, không có editor.
  - Token chỉ-xem **không** ra trình duyệt.
- **Phần 6b cần dùng (đã có sẵn):**
  - transport `readOnly` của `LayoutSync` (`web/layout-sync.js` quanh dòng 286);
  - `ownSessions` (`web/own-boot.js` quanh dòng 76);
  - `canBuild` có điều kiện `!s.readOnly` (`web/office-build.js` quanh dòng 158).
- **Review Focus #5:** hub gửi dữ liệu xấu (tên có thẻ HTML, layout hỏng, khung quá cỡ). Khi đó hình nền giữ cảnh cuối,
  không chạy script, và không gọi được API điều khiển.
- Ở chế độ Hub **không đọc và không ghi** `island-layout.json`.

### Task 6: Hình nền ở chế độ Hub (`task-6-brief.md`)

- **File:** `wallpaper/Sources/LiveWallpaper/AppDelegate.swift`, `WallpaperController.swift`,
  `ServerSupervisor.swift`, và `server.js` (ghi file `view-url`).
- **Ý chính:** app Swift chọn URL theo chế độ.
  - Có plist hoặc đang ở chế độ Hub thì không tự bật server.
  - Task 3 đã sửa `ServerSupervisor.swift`. Task 6 làm tiếp trên phần đó.
- Lỗi Minor T3 m4 (hình nền chờ mãi ở `.starting` khi có plist mà không có job) đã được xử lý trong task dọn đợt 1.
  Kiểm lại xem còn đúng không khi sửa Swift.
- Không build hay chạy app hình nền thật nếu việc đó đụng cổng 4317 hoặc cấu hình thật. Bước thử tay để lại cho anh
  Kiet.

### Task 7: Phát hành gói (`task-7-brief.md`)

- **File:** tạo `.github/workflows/publish.yml` và `docs/release.md`; thêm test vào `tests/package.test.mjs`.
- Dùng npm **trusted publishing** (OIDC).
  - **Bắt buộc mở tài liệu hiện hành của npm và GitHub** về trusted publishing trước khi viết.
  - Ghi link và ngày đọc vào report.
- **Bước 4 của plan (thử publish) KHÔNG làm.** Ghi vào báo cáo: việc này chờ anh Kiet, cần tên gói đã chốt và quyền sở
  hữu scope trên npm.

### Task 8: Tài liệu (`task-8-brief.md`)

- **File:** `README.md`, `CHANGELOG.md`, `docs/hub-setup.md` (mục "Người dùng nối máy"), `tools/README.md`.
- Tài liệu phải khớp với code thật. Lệnh CLI viết bằng tiếng Anh.

### Sau 4 task

1. **Task dọn đợt 2:** gom lỗi Minor của Task 5–8, cộng những lỗi đáng sửa trong danh sách đã hoãn:
   - T1 m2;
   - T2 m5;
   - T3 m6;
   - T4 m5;
   - c1–c4 của task dọn đợt 1, chi tiết trong ledger.
   - Đánh giá: c1 (`status` khi chưa có bí mật cài đặt) và c4 (job bị nạp nhưng không có plist) là đáng sửa. Những
     lỗi còn lại có thể để nguyên, ghi rõ lý do.
2. **Review toàn nhánh**, tính từ `66da172` (sau merge) tới HEAD.
   - **Một** reviewer opus là đủ. Chỉ thêm reviewer thứ hai khi diff rất lớn.
   - Đối chiếu với Review Focus 1–5 của plan.
   - Sau đó **một** đợt sửa, một lượt review lại có giới hạn phạm vi, rồi xử lý các lỗi còn lại bằng Ruling.
3. **Cổng cuối:**
   - `tools/test.sh all`. Test trượt chỉ chấp nhận nếu là test đo thời gian khi máy tải nặng **và** đạt trong `perf`.
   - `tools/test.sh perf`.
   - Golden qua `tools/golden-check.sh`:
     - nền `~/.cache/ai-terrarium-golden/gd5-final`, đủ **7 nền** (base-m, bare-s, bare-l, town-l, terrain-s,
       terrain-l, crowd), mỗi nền 12/12;
     - và `~/.cache/ai-terrarium-golden/gd6b-hub` (hub-default, hub-heavy, hub-town), mỗi ảnh 12/12.
     - Cú pháp: `tools/golden-check.sh DIR base-m bare-s=bare-s …`. Đọc đầu script để biết cách gọi đúng.
   - Đo NFR-P5 nếu đo được trong môi trường test: tiến trình nền khi rảnh < 1% CPU, < 80 MB RAM. Không đo được thì ghi
     là bước thử tay.
   - **Không bless lại golden.** Nếu ảnh lệch thì tìm nguyên nhân.
4. **Ghi chú trạng thái:**
   - Cập nhật ledger.
   - Cập nhật `6c-status.md` trong thư mục side-session-notes ở mục 3.8.
5. **Báo cáo anh Kiet**, bằng tiếng Việt, ngắn:
   - nhánh, HEAD, số commit, **chưa push**;
   - kết quả cổng (số test, perf, golden);
   - bảng US/FR của 6c: FR-C1–C4, C9–C15, FR-S6, NFR-P5 → PASS / PARTIAL / chờ thử tay;
   - các Ruling quan trọng, mỗi cái kèm "nếu sai thì tốn gì";
   - **danh sách thử tay cho anh Kiet** (mục 6);
   - những gì còn chờ anh quyết (mục 7).
   - **Không hỏi chuyện push.**

---

## 6. Các bước thử tay cho anh Kiet (gom vào báo cáo, không tự chạy)

Từ đợt 1, đã ghi trong ledger:
1. `npx <gói đã pack> connect --hub <hub dev>`. Sau đó `launchctl print` job.
2. Kill tiến trình nền: job tự sống lại trong khoảng 10 giây.
3. Đăng xuất rồi đăng nhập lại macOS: tiến trình nền tự chạy.
4. Mở thêm session Claude Code có plugin: **không** sinh server thứ hai.
5. Claude và Codex cùng làm trên một repo: cả hai về **cùng một zone** trên hub.
6. Bật chế độ riêng tư (`private`). Chạy `disconnect`: trang local quay lại, không còn job.
7. Đo NFR-P5 khi tiến trình nền rảnh (Task 4 Step 5).

Từ 6-0, còn treo:
8. Chuỗi app hình nền → `/open` → cookie trong WKWebView (Task 10 Step 5 của 6-0).

Đợt 2 sẽ thêm (điền khi làm xong):
- Hình nền ở chế độ Hub hiện đảo của mình từ hub (Task 6).
- Cổng chỉ-xem từ chối mọi API điều khiển (Task 5).

---

## 7. Những gì đang chờ anh Kiet quyết (đừng tự quyết)

- **Tên gói npm.** Đang tạm là `@ai-terrarium/cli`. Cần sở hữu scope trên npm.
- **Push.** Anh Kiet tự nói khi nào. Không hỏi.
- **Làm 6d, 6e/6f hay không, và khi nào.**
  - Plan 6d ghi "cần 6a, 6b, 6c đã được anh PO cho push", nên 6d phụ thuộc vào quyết định push.
  - Anh **không** bắt đầu 6d, 6e hay 6f.
- **Chính sách riêng tư** (6d Task 1).
- **Từ 6a:**
  - phiên đăng nhập trên hub giới hạn theo tên miền: cố định hay trượt;
  - cảnh báo "Máy mới" hiện 24 giờ;
  - tiếng Thái hiện năm Phật lịch;
  - chữ ja/ko/zh/es/th cần người bản ngữ đọc lại.
- **Từ 6b:** hub-heavy p50 9,0–9,5 ms, sát ngân sách 9 ms khi máy tải nặng (8,2 ms khi máy nhẹ). Cần đo lại trên máy
  yên tĩnh.

---

## 8. Những bẫy đã gặp (đọc để khỏi lặp lại)

- **Golden treo:** từng treo 86 phút ở 0% CPU. Luôn dùng `tools/golden-check.sh` (giới hạn mặc định 600 giây, tự kill
  tiến trình con).
- **Test treo `perf`:** server con tạo trong `before()` cấp file vẫn sống khi test bị lọc theo tên. Đã sửa ở
  `5fb8e85`. File test mới phải dựng tài nguyên bên trong test, hoặc dựng khi cần rồi dùng lại.
- **Test đo thời gian trượt khi máy tải nặng** (load 5–15, vì có nhiều session cùng chạy). Đó là lý do có hai chế độ
  fast và perf trong `tools/test.sh`. Một test đo thời gian chỉ được coi là đạt khi chạy lại trong `perf` (chạy từng
  file một) cũng đạt.
- **Scratchpad `/private/tmp/...` bị hệ thống dọn.** Dữ liệu cần giữ (golden, pid, log dài) phải để nơi bền, như
  `~/.cache/ai-terrarium-golden/` hoặc thư mục `.superpowers/` của worktree.
- **`tools/golden.mjs` từ chối thư mục nằm trong repo.** Vì vậy ảnh tham chiếu nằm ở `~/.cache/ai-terrarium-golden/`.
- **Agent tự kill tiến trình của người khác** có thể bị bộ phân loại quyền chặn. Chỉ kill PID do chính mình tạo ra.
  Cổng 4317 là server của anh Kiet, đừng đụng.
- **Hai implementer chạy song song** từng phải xếp hàng commit, vì sợ đụng nhau. Ở đợt 2 cứ làm lần lượt.
- **Brief thiếu định nghĩa kiểu:** ở 6-0 Task 4, implementer tự đặt dạng `HookEvent` vì brief không chép định nghĩa,
  nên phải làm lại. Nếu task dùng interface của task trước, **dán đúng chữ ký** vào lời giao việc.

---

## 9. Lời nhắn ngắn để dán cho agent con (mẫu)

> Đọc trước:
> - brief của task: `.superpowers/sdd/2026-12-01-hub-gd6c-connector-macos-plan/task-N-brief.md`;
> - ràng buộc chung: `.../constraints.md`.
>
> Đây là yêu cầu của anh, kèm các giá trị chính xác phải dùng nguyên văn. Làm trong worktree
> `/Users/kham/Documents/ai-terrarium/.claude/worktrees/hub-gd6c-connector-53a4a8`.
>
> - Không gọi `launchctl` thật, không đụng `~/.claude-terrarium` thật, không bind cổng 4317.
> - Không push, không publish.
> - Không giao việc cho subagent khác.
> - Test nhanh bằng `tools/test.sh fast <file>`. Chạy `tools/test.sh` một lần trước khi commit.
> - Ghi report đầy đủ vào `task-N-report.md`. Chỉ trả về: trạng thái, các commit, một dòng về test, và mối lo nếu có.
