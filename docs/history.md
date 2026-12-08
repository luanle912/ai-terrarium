# Lịch sử: những gì đã làm xong

Trang này thay cho các plan, spec và ghi chú bàn giao của những việc đã xong (dọn ngày 06/12/2026). Mỗi mục ghi: việc
đó là gì, xong khi nào (ngày theo git), các quyết định chính, luật còn ràng buộc việc sau, code nằm ở đâu, và file gốc.

- **Đọc bản đầy đủ của một file gốc:** `git show ea0c990:<đường dẫn>`, ví dụ
  `git show ea0c990:docs/plans/2026-11-20-island-builder-gd3-plan.md`. `ea0c990` là commit cuối còn đủ các file đó.
- **Chú thích trong code** dẫn tới đây bằng `docs/history.md#<mục>` kèm số của file gốc: "Task n", "Qn", "Bn", "Dn"
  là của plan; "§n" là của spec ghi trong mục.
- Việc còn mở: [docs/roadmap.md](roadmap.md). Thiết kế còn dùng làm chuẩn: `docs/specs/2026-11-20-island-builder-design.md`,
  `docs/specs/2026-11-20-island-builder-painters.md`, `docs/specs/2026-11-23-hub-gd6-requirements.md`,
  `docs/specs/2026-11-23-hub-gd6-system-design.md`. Quy trình: [docs/workflow.md](workflow.md).

## Luật chung còn hiệu lực

Gom từ mọi plan đã xong. Plan mới không cần chép lại, chỉ cần dẫn tới mục này.

**Trang (`web/`)**

- Không có bước build, không package ngoài: ES module thuần trong `web/`, React UMD qua `h()`.
- Mỗi module `web/*.js` ≤ 700 dòng, mỗi dòng ≤ 120 ký tự, định dạng bằng `npx --yes prettier@3.3.3 --write web`
  (`tests/web-style.test.mjs`). File sát trần thì tách file mới trước khi thêm code.
- Module mới phải nằm trong đồ thị import của `web/main.js`, `claude-assets.html` hoặc `claude-hub.html`
  (`tests/web.mjs`, `moduleGraph`).
- Mọi chữ trên trang qua `tr('…')`, đủ 7 ngôn ngữ vi, en, ja, ko, zh, es, th (`tests/i18n.test.mjs`). Trang do hub
  dựng cũng đủ 7 ngôn ngữ (`hub/strings.js`). Lệnh và chữ của CLI chỉ bằng tiếng Anh (PO chốt 02/12).
- Mỗi khung hình: không cấp phát theo món, không `shadowBlur`, `filter`, `getImageData`, gradient hay canvas mới; dùng
  lại object tuỳ chọn (kiểu `DESK_O`). Không lật canvas bằng `ctx.scale(-1, 1)` cho đồ đã xoay (xem
  [Xoay 4 hướng](#rotation)).
- Các module thuần `layout-*.js`, `build-*.js`, `catalog-*.js` không import `office-scene.js`, React hay DOM: server
  và hub nạp chúng bằng `await import()`.

**Hình ảnh và hiệu năng**

- Đảo mặc định cỡ vừa và trang local phải **giống từng bit**: golden qua `tools/golden-check.sh` (7 nền `gd5-final`:
  base-m, bare-s, bare-l, town-l, terrain-s, terrain-l, crowd; 3 nền `gd6b-hub`), mỗi nền 12/12. Ảnh lệch thì tìm
  nguyên nhân; chỉ ghi lại golden khi PO đã duyệt. Không chạy `tools/golden.mjs` trần (từng treo 86 phút).
- Cổng hiệu năng bằng `tools/perf-frame.mjs`, ba lượt xen kẽ gốc/mới: đảo mặc định p50 không tăng quá 10%; fixture
  nặng (`tools/fixtures/heavy-layout.js`) p50 ≤ 9 ms, p95 ≤ 12 ms. Số đo ghi vào `tools/README.md`.
- Vượt ngân sách thì cắt hạng mục, không nới ngân sách (luật từ [sự kiện Giáng sinh](#christmas)).

**Hub, connector và bảo mật** (luật gốc của GĐ6, PO đặt)

- Không đọc file đăng nhập hay keychain của agent AI (`.credentials.json`, `auth.json`, `oauth_creds.json`,
  lệnh `security`).
- Dữ liệu chỉ đi một chiều máy → hub. Hub không khiến máy chạy lệnh, tải code hay đổi cấu hình; tiến trình nền chỉ
  đọc các trường đã biết; `Retry-After` kẹp ở 300 giây; layout nhận về ≤ 262144 byte, khung SSE ≤ 65536 byte, quá cỡ
  thì bỏ.
- Hook không in gì (Gemini in đúng `{}`), không in stderr, luôn thoát 0, không dùng hook kiểu HTTP, không mở mạng.
- Chỉ gói v1 đã lọc (`lib/public-view.js`) rời máy. Người xem không bao giờ nhận `room`, `vendors`, `source`, id máy,
  email, tên Google, tên project, model.
- Token máy, token chỉ-xem, `deviceSecret`, `accountSecret` chỉ nằm trong `config.json` (0600, thư mục 0700); không
  bao giờ vào log, URL, output CLI (kể cả vài ký tự cuối) hay trình duyệt.
- Hub là một server Node, không package ngoài, không khoá phân tán hay hàng đợi ngoài. Mọi truy cập SQLite qua
  `hub/data.js`. Trạng thái agent không bao giờ ghi vào SQLite, log hay `audit`. Hub bỏ qua khoá lạ trong gói.
- Mọi route ghi của trình duyệt: phiên + `Origin` đúng + token CSRF; route của máy chỉ nhận `Authorization: Bearer`,
  không đọc cookie. Mọi phản hồi `/api` và `/auth` là `no-store`. Không token, cookie, mã ghép hay query string nào
  trong log.
- Mỗi yêu cầu SEC có test (bảng E của `docs/specs/2026-11-23-hub-gd6-system-design.md`).
- Gói npm `@ai-terrarium/cli`: có scope, `dependencies` rỗng, không script `preinstall`/`install`/`postinstall`/
  `prepare`, chỉ đóng gói danh sách `files` (`tests/package.test.mjs`). Không tự cập nhật, không tải mã từ mạng.
  Phát hành: [docs/release.md](release.md).

**An toàn trên máy làm việc**

- Không bind cổng 4317 (server PO đang dùng), không đụng `~/.claude-terrarium`, `~/.claude`, `~/.codex`, `~/.gemini`,
  `~/.config/opencode` thật. Test dùng `HOME` tạm và cổng trống; chỉ dừng tiến trình theo PID của chính mình.
- Test không bao giờ gọi `launchctl` thật: mọi lời gọi qua hàm `run(argv)` tiêm được.
- File test không dựng server hay tiến trình con trong hook cấp file (từng làm `tools/test.sh perf` treo 2,5 giờ).
- Không push, không `npm publish`, không tạo token khi PO chưa bảo.

---

## Tháng 11/2026: đảo, thời tiết, hub đầu tiên

<a id="sky-island"></a>
### Đảo trên trời và thời tiết (v1.3.0, 04/11)

Văn phòng đứng trên một đảo lơ lửng giữa biển mây, có ngày/đêm và sáu kiểu thời tiết (Ngẫu nhiên hoặc Thời tiết
thật theo thành phố, Open-Meteo). Ba lớp canvas: trời, cảnh, hiệu ứng. Code: `web/sky-logic.js`, `web/sky-render.js`,
`web/sky-island.js`. Gốc: `docs/specs/2026-11-04-sky-island-design.md`, `docs/plans/2026-11-04-sky-island-plan.md`.

<a id="multi-island"></a>
### Hub nhiều đảo GĐ1–GĐ3 (v1.5.0–v1.6.0, 04–05/11) — đã bị GĐ6 thay

Hub đầu tiên (`hub/`, `node:http` + `node:sqlite`, Google OIDC, ghép máy bằng mã), rồi GĐ2 (mất quyền trong 24 giờ,
JWKS, CSP theo hash, tự quản lý đảo) và GĐ3 "bầu trời 8 đảo" với chỗ cố định. **GĐ6a làm lại từ đầu**: schema mới,
không chuyển dữ liệu; bầu trời 8 đảo, mức chia sẻ, "Xem như người khác", `/api/publish` đã bỏ. Còn lại từ đây: hub
theo tên miền công ty (refresh token, kiểm hằng giờ, `docs/hub-setup.md` mục 4). Gốc:
`docs/specs/2026-11-04-multi-island-design.md`, `docs/plans/2026-11-04-multi-island-plan.md`,
`docs/plans/2026-11-05-multi-island-gd2-plan.md`, `docs/plans/2026-11-05-sky8-plan.md`.

<a id="restroom"></a>
### Nhà vệ sinh, nam và nữ (v1.6.0, 05/11)

Khối vệ sinh mở nóc nối dài văn phòng; mỗi agent là nam hoặc nữ, cố định theo `sid`, vào đúng WC; agent rảnh đi vệ
sinh khoảng 1/4 số lần chọn chỗ. Code: `web/people-logic.js`, `web/restroom-logic.js`. Gốc:
`docs/specs/2026-11-05-restroom-design.md`, `docs/specs/2026-11-05-agents-gender-design.md`,
`docs/plans/2026-11-05-restroom-plan.md`, `docs/plans/2026-11-05-agents-gender-plan.md`.

<a id="web-modules"></a>
### Tách trang thành module (v2.0.0, 06/11)

`claude-office.html` (7.150 dòng) tách thành ES module trong `web/` (commit `c531b49`). Từ đây có luật ≤ 700 dòng mỗi
module và không bước build. Không có plan riêng.

<a id="connection-hardening"></a>
### Kết nối bền (v2.1.0, 06–09/11)

Ba đợt: trạng thái agent đúng (`lib/status.js`), gói bị từ chối được báo và gửi lại, hub và người xem chịu được deploy
(`event: restarting` + `retry:`), ping có tên, `/healthz` và `/metrics` (`hub/health.js`), log của máy
(`lib/logbuf.js`, `GET /api/log`). Gốc: `docs/specs/2026-11-06-connection-hardening-design.md`,
`docs/plans/2026-11-06-connection-hardening-plan.md`.

<a id="island-v2"></a>
### Đảo lục giác, hồ, núi tuyết (v2.1.0, 07–09/11)

Bản 1 (đảo vuông, sông, cầu) bị bản 2 thay ngay: đảo lục giác nhọn trên dưới, hồ lớn ở 6 giờ có chùa một cột, sen,
bèo, vịt; núi tuyết pixel (bản C của PO: ×1,4, không suối, một màu viền). Dữ liệu đảo thuần, tính một lần từ lưới;
phần tĩnh nướng vào ảnh đảo, phần động vẽ mỗi khung. Code: `web/island-land.js`, `web/island-art.js`,
`web/island-life.js`, `web/island-lake.js`. Gốc: `docs/specs/2026-11-07-island-reshape-design.md`,
`docs/specs/2026-11-08-mountain-c-brief.md`, `docs/plans/2026-11-07-island-reshape-plan.md`,
`docs/plans/2026-11-08-island-v2-plan.md`.

<a id="props-idle-off"></a>
### Đồ vật chỉ sáng khi có người dùng (v2.1.0, 07/11)

Bàn phím, máy game, lò vi sóng… chỉ sáng hoặc chạy khi có người đã tới và đang dùng; người đang đi tới hay ngủ gục
không làm đồ sáng. Mảng `on`/`lit` cố định, không cấp phát mỗi khung. Code: `web/prop-use.js`. Gốc:
`docs/specs/2026-11-08-props-idle-off-design.md`, `docs/plans/2026-11-08-props-idle-off-plan.md`.

<a id="seasons"></a>
### Bốn mùa (v2.1.0, 07–08/11)

Đảo đổi theo mùa (theo tháng của người xem, hoặc chọn trong ⚙), hồ đóng băng mùa đông. Khoá cache ảnh đảo có thêm
mùa. Code: `web/season-logic.js`. Gốc: `docs/specs/2026-11-08-seasons-design.md`, `docs/plans/2026-11-08-seasons-plan.md`.

<a id="wallpaper"></a>
### Văn phòng làm hình nền macOS (v2.2.0–v2.6.0, 10–19/11)

App `LiveWallpaper` vào repo (`wallpaper/`), `node server.js wallpaper` build và cài; `?wallpaper=1` chỉ còn cảnh.
Đo hiệu năng: 60 → 15 khung/s cho hình nền (~190% → ~80% một lõi). Sửa lỗi đầy đĩa (macOS giữ mọi ảnh nền).
Code: `lib/wallpaper.js`, `web/wallpaper-logic.js`, `wallpaper/Sources/`. Gốc:
`docs/specs/2026-11-10-wallpaper-design.md`, `docs/specs/2026-11-10-wallpaper-perf-design.md`,
`docs/plans/2026-11-10-wallpaper-plan.md`.

<a id="hub-perf"></a>
### Tải trang nhẹ hơn (v2.2.0, 10/11)

Mỗi file `web/` giữ trong RAM kèm ETag và bản gzip (H1): lần tải đầu ~291 KB thay vì 879 KB, lần sau 304. Hub chuẩn
bị câu SQL một lần, không gửi lại khung `island` giống hệt. Code: `lib/web-assets.js`. Gốc:
`docs/specs/2026-11-10-hub-perf-design.md`.

<a id="usage-board"></a>
### Bảng mức dùng 5H/7D (v2.3.0, 10/11)

Bảng chỉ hiện khi một nguồn chứng minh có gói claude.ai (`plan === true`); nguồn theo độ tin: `statusline`, yêu cầu
`get_usage` của CLI `claude`, lỗi 429 trong transcript. Code: `lib/usage.js`, `lib/statusline.js`. Gốc:
`docs/specs/2026-11-10-usage-board-design.md`.

<a id="christmas"></a>
### Sự kiện Giáng sinh (v2.4.0–v2.5.0, 10–12/11)

Tuyết có độ dày (3 mức theo `snB`), đèn, trang phục, tuần lộc, yêu tinh, chim cánh cụt, Santa, 5 hoạt động nghỉ mới,
16 kiểu rời đảo, nhà thờ Đức Bà Sài Gòn. **Ngân sách** so với mốc cùng giờ, cùng số agent: JS mỗi khung p50 +≤ 0,4 ms,
p95 +≤ 1 ms; lệnh canvas ban ngày +≤ 900, ban đêm +≤ 1.400; một lần nướng ảnh đảo ≤ 45 ms; vượt thì cắt hạng mục.
Số đo: `tools/README.md` (Baseline 2026-11-10 và các mục "After phase …"). Code: `web/event-*.js`, `web/fate-logic.js`,
`web/themes/christmas.js`. Gốc: `docs/specs/2026-11-10-christmas-event-design.md`,
`docs/plans/2026-11-10-christmas-event-plan.md`, `docs/plans/2026-11-11-christmas-critters-plan.md`,
`docs/plans/2026-11-11-christmas-behaviour-plan.md`.

<a id="assets-wiki"></a>
### Trang `/assets` (v2.6.0, 16–19/11)

Wiki vẽ mọi thứ của game bằng chính code vẽ của game, theo nhóm, có tìm, lọc và mọi biến thể (mùa, sự kiện, ánh
sáng, tuyết, trạng thái). Trang chính không import các module này. Code: `claude-assets.html`, `web/assets-*.js`
(registry `web/assets-registry.js`, nhóm `web/assets-cat-*.js`). Gốc: `docs/specs/2026-11-16-assets-wiki-design.md`,
`docs/specs/2026-11-16-assets-inventory.md`, `docs/plans/2026-11-16-assets-wiki-plan.md`.

<a id="asset-labels"></a>
### Asset có nhãn, event là bảng dữ liệu (v2.6.0, 18/11)

Một đường duy nhất: `web/moment.js` (Moment mỗi khung: mùa, lễ, event, `key`) → `web/themes/*.js` (gói dữ liệu) →
`web/theme.js` (resolver ra Look, nhớ theo `moment.key`) → `web/labels.js` (nhãn và instance) → `web/paint.js`
(painter theo nhãn, biến thể, overlay). Phần sống hoà giải một lần khi `look.key` đổi (`web/look-change.js`,
`web/office-look.js`). Quyết định: D1 đổi mọi thứ ngay ngày đầu event; D2 lễ nhỏ nhường event lớn; D2b event/mùa là lựa
chọn của người xem; D3 chip header hiện đúng Look; D4 tuyết của event tan ~10 s khi tắt. Luật: code vẽ hỏi Look, không
tự đọc lịch. Gốc (các "§" trong code là của spec): `docs/specs/2026-11-18-asset-labels-design.md`,
`docs/plans/2026-11-18-asset-labels-plan.md`.

---

<a id="island-builder"></a>
## Xây Đảo (island builder), GĐ0–GĐ5: 20/11 – 01/12/2026

Người dùng tự xây đảo: đồ, văn phòng, cỡ đảo, cảnh lớn; agent sống hợp lý trên mọi đảo. Thiết kế vẫn là chuẩn:
`docs/specs/2026-11-20-island-builder-design.md` (cùng bản kiểm painter của GĐ0,
`docs/specs/2026-11-20-island-builder-painters.md`). Commit từ `29e4445` (20/11) tới `6d1dbc6` (01/12), nhánh cũ
`claude/island-builder-gd5`, nay nằm trong `claude/hub-gd6`. Gốc chung: `docs/plans/2026-11-20-island-builder-roadmap.md`,
`docs/specs/2026-11-20-island-builder-requirements.md` (các "R§n" trong spec thiết kế là của file này).

Mô hình: thứ duy nhất được lưu là tài liệu layout (`web/layout-schema.js`); `LayoutBuild.build(layout, { events })`
cho ra `Built`; `office-scene.js` là cửa ngõ `export let` + `adopt(built)`. Bốn lớp chứng minh: so dữ liệu, op-log
lệnh vẽ, golden pixel, `tools/perf-frame.mjs`. Số đo từng giai đoạn: `tools/README.md` ("Island builder phase …").

<a id="gd0"></a>
### GĐ0: kho đồ và bộ kiểm chứng (20/11)

Mọi món có định nghĩa trong kho (vùng chiếm, nền, mặt đặt, màu, giới hạn, cách agent dùng) và một painter theo id.
Code: `web/catalog.js`, `web/catalog-*.js`, `web/item-paint.js`, `web/build-furniture.js`. Gốc:
`docs/plans/2026-11-20-island-builder-gd0-plan.md`.

<a id="gd1"></a>
### GĐ1: layout là dữ liệu (20/11)

Cảnh dựng từ tài liệu layout, thay được lúc chạy, lưu trên server (`GET/PUT /api/layout`, `lib/layout-store.js`), trang
giống hệt từng bit. `LayoutDefault.make()` sinh layout mặc định từ chính code cũ. Code: `web/layout-build.js`,
`web/layout-default.js`, `web/scene-hooks.js`, `web/layout-sync.js`. Gốc:
`docs/plans/2026-11-20-island-builder-gd1-plan.md`.

<a id="gd2"></a>
### GĐ2: bày đồ (20–21/11)

Nút Xây dựng: thêm, xoá, dời, chọn nhiều, undo/redo, nháp tự lưu, Xong/Huỷ. Thứ tự vẽ là đồ thị trên hình chữ nhật của
món (`web/build-order.js`); agent giữ chỗ theo id; hết bàn thì đứng làm việc. Cổng hiệu năng có fixture nặng (B18).
Code: `web/build-order.js`, `web/edit-state.js`, `web/layout-ops.js`, `web/layout-rules.js`, `web/office-rebuilt.js`,
`web/build-stand.js`. Gốc: `docs/plans/2026-11-20-island-builder-gd2-plan.md`.

<a id="gd3"></a>
### GĐ3: xây văn phòng (21–23/11)

Sàn 6 kiểu, lối, tường 4 kiểu theo cạnh, cửa, cửa sổ, đồ treo, bậc thang; khu tự thành từ tường và gán project; toilet
là khối dời được; agent vào đúng cửa, ngồi đúng khu. Bộ vẽ vỏ cũ bị xoá sau A/B. Code: `web/build-shell.js`,
`web/build-zones.js`, `web/shell-paint.js`, `web/layout-runs.js`, `web/layout-ops-shell.js`, `web/layout-rules-shell.js`,
`web/office-zones.js`, `web/build-entries.js`, `tools/fixtures/town-layout.js`. Gốc:
`docs/plans/2026-11-20-island-builder-gd3-plan.md`.

<a id="gd4a"></a>
### GĐ4a: ba cỡ đảo (23/11)

Nhỏ, vừa, lớn (vừa = đảo cũ, giống từng bit; R5 thêm cỡ Rất nhỏ). Đổi cỡ xoá mọi vật thể, undo được, thật khi Xong.
Giới hạn đồ theo cỡ (bảng của PO), kéo xem đảo lớn, cắt nút ngoài vùng nhìn, chạm trên màn cảm ứng. Code:
`web/island-land.js` (`landOf`, `SHAPES`), `web/layout-frame.js`, `web/catalog.js` (`limitsOf`). Gốc:
`docs/plans/2026-11-23-island-builder-gd4a-plan.md`.

<a id="gd4b"></a>
### GĐ4b: cảnh lớn (24/11)

Hồ, núi (mỗi thứ hai cỡ), thác, đình, ghế câu thành món đặt được; trần theo cỡ đảo; hồ có tuỳ chọn vịt, cá, bèo, sen;
không có hồ thì không ai tắm, không ai câu. Code: `web/island-scenery.js`, `web/scenery-stamp.js`, `web/scenery-ghost.js`,
`web/layout-rules-scenery.js`, `web/island-land-size.js`, `tools/fixtures/terrain-layout.js`. Gốc:
`docs/plans/2026-11-24-island-builder-gd4b-plan.md`.

<a id="gd5"></a>
### GĐ5: agent trong đảo mới (24/11 – 01/12)

Sáu kiểu xuất hiện, bến thuyền theo cỡ đảo, rời đảo bằng cửa gần nhất, đứng làm việc theo nhóm 2–4, agent con ngồi
gần cha, chó một bầy; khôi phục bản trước lần Xong, đặt bằng bàn phím, lật gương (sau thay bằng xoay 4 hướng). Tiếp
theo là các vòng PO duyệt bản chạy thật (R1–R9) và các đợt sửa FW2–FW5. Code: `web/build-exits.js`,
`web/layout-rules-dock.js`, `web/build-wall-shade.js`, `web/edit-keys.js`, `web/office-draw-stand.js`. Gốc:
`docs/plans/2026-11-24-island-builder-gd5-plan.md`.

<a id="build-panel-b"></a>
### Bảng Build phương án B (R9, 25/11 – 01/12)

Bảng cao bằng sân khấu: đầu và chân đứng yên, thanh công cụ dọc (phím 1–9), phần giữa đổi theo việc; kho đồ có cột
danh mục và ô tìm; công cụ Select chọn được một đoạn đường. Trang của bảng là `host.buildPage` (null, 'view',
'island', 'issues'): không nằm trong EditState, không vào Undo. Code: `web/edit-panel.js`, `web/edit-panel-frame.js`,
`web/edit-rail.js`, `web/edit-pages.js`, `web/edit-inventory.js`, `web/edit-path-sel.js`, `web/edit-path-panel.js`.
Gốc: `docs/specs/2026-11-25-build-panel-b-design.md`, `docs/plans/2026-11-25-build-panel-b-plan.md`.

---

## Tháng 12/2026: Hub GĐ6 và xoay 4 hướng

Mọi việc GĐ5–6d, xoay 4 hướng và `origin/main` (kiểu dịch chuyển, trang chính sách) gộp ngày 06/12 vào **một nhánh**
`claude/hub-gd6`. Chưa push. Thiết kế chuẩn: `docs/specs/2026-11-23-hub-gd6-system-design.md` và
`docs/specs/2026-11-23-hub-gd6-requirements.md` (mã FR/NFR/SEC/US). Bản nháp kiến trúc
`docs/specs/2026-11-23-hub-gd6-architecture-draft.md` (bối cảnh, phương án đã loại, mối đe doạ ở mục 11) đã bị bản
thiết kế thay. Mục lục và bàn giao cũ: `docs/plans/2026-12-01-hub-gd6-handoff.md`,
`docs/plans/2026-12-05-gd6c-resume-handoff.md`.

Quyết định của PO cho cả GĐ6: 1000 đảo trên một server; đăng nhập Google mới được xem; một tài khoản một đảo, có
ngay khi đăng nhập; tên đảo từ kho tên; mọi người xem mọi đảo, chỉ có admin; agent mọi hãng giống nhau; giữ chế độ
Local; danh sách có tìm, không bản đồ; hub không gửi lệnh xuống máy; phiên 30 ngày (trần 180); token máy hết hạn sau
60 ngày không dùng; đảo 60 ngày không hoạt động thì xoá cả tài khoản; mỗi IP 5 tài khoản mới mỗi ngày; làm lại từ
đầu, không chuyển dữ liệu hub cũ; thư mục cấu hình giữ `~/.claude-terrarium/` (không phải `~/.terrarium/` như spec
A2.3); thứ tự hãng Claude → Codex → OpenCode → Gemini; connector macOS → Windows → Linux.

<a id="gd6-0"></a>
### GĐ6-0: hook nhiều hãng cho chế độ Local (02/12)

Server local thấy agent của Codex, OpenCode, Gemini cạnh Claude Code qua một hook im lặng ghi một dòng JSON vào Unix
socket riêng của người dùng (hạn ghi 150 ms, dòng ≤ 2048 byte, chỉ các khoá `v, vendor, ev, sid, aid, atype, parent,
tool, ntype, cwd, ts`). Mọi request tới server local phải có quyền (bí mật lần cài, `node server.js open`). Code:
`hook/terrarium-hook.js`, `hook/opencode-plugin.js`, `lib/hooks/`, `lib/local-auth.js`. Xong ở `7242104`, merge vào
6a + 6b ở `66da172`. Gốc: `docs/plans/2026-12-01-hub-gd6-0-hooks-local-plan.md`.

<a id="gd6a"></a>
### GĐ6a: nền hub cho 1000 đảo (02/12)

SQLite qua một module (`hub/data.js`), trạng thái sống trong RAM (`hub/live.js`), mỗi tab một luồng SSE
(`hub/streams.js`), gói v1 `POST /api/v1/agents`, ghép máy `/api/v1/device/*`, `/me`, `/admin`, reaper hằng giờ, danh
sách chờ, kho tên đảo (PO duyệt 03/12), `tools/hub-load.mjs`, `tools/hub-backup.mjs`. Hạn và trần đã duyệt: xem
`docs/hub-setup.md` mục 5–7. Kết quả thử tải: `tools/README.md` ("Hub load test"). Xong ở `c12d8a4`. Gốc:
`docs/plans/2026-12-01-hub-gd6a-hub-foundation-plan.md`.

<a id="gd6b"></a>
### GĐ6b: layout và editor trên hub (02/12)

Hub lưu layout theo đảo, kiểm bằng chính module thuần của `web/` trong một worker (`lib/layout-check.js`, trẻ heap
16 MB); người xem tải layout theo `rev`; chủ đảo xây ngay trên hub (`/build`). Luật: thân phản hồi route layout có đúng
dạng của server local (`{ok, rev, issues?}`, `{stale: true, rev}`…) để `LayoutSync` dùng chung; layout không bao giờ
chứa `zones[].project` hay khoá lạ; `Cache-Control: private, no-cache` + ETag. Code: `hub/layouts.js`,
`web/own-boot.js`, `web/world-*.js`. Golden hub: `tools/golden-hub.mjs`. Xong ở `e684345`. Gốc:
`docs/plans/2026-12-01-hub-gd6b-layouts-on-hub-plan.md`.

<a id="gd6c"></a>
### GĐ6c: connector chế độ Hub trên macOS (02–05/12)

Lệnh `terrarium` (`bin/terrarium.js`): `connect` chép bản ổn định vào `~/.claude-terrarium/app/`, ghép máy, cài hook
(có hỏi), một LaunchAgent duy nhất; tiến trình nền gửi agent mọi hãng, gặp 401 thì dừng; cổng chỉ-xem cho hình nền
(`lib/view-relay.js`, `web/view-boot.js`); hình nền hiện đảo trên hub; workflow phát hành npm có OIDC
(`.github/workflows/publish.yml`, `docs/release.md`). Tên gói `@ai-terrarium/cli` PO chốt 06/12 (`9c279c8`). Luật
riêng: ở chế độ Hub file layout local không bị đọc hay ghi; tiến trình nền khi rảnh < 1% CPU, < 80 MB RAM (NFR-P5).
Code: `server.js` (`cli()`), `lib/mode.js`, `lib/app-install.js`, `lib/launchd.js`, `lib/publisher.js`,
`wallpaper/Sources/`. Commit `799ac22` … `89e4660`, `eebeccd`. Gốc: `docs/plans/2026-12-01-hub-gd6c-connector-macos-plan.md`.

<a id="rotation"></a>
### Xoay 4 hướng cho đồ (05–06/12)

Đồ nội thất, pantry và đồ ngoài trời xoay `r: 0 | 1 | 2 | 3` (90° theo chiều kim đồng hồ; `R` và `Shift+R`), thay cho
lật gương `f`. Quy ước: `+x` là SE, `+y` là SW; mỗi định nghĩa có `rot` (số hướng xoay được) và `face0` (hướng ở
`r = 0`; sofa và ghế bành pantry là `'nw'` để đảo mặc định giữ từng bit). Ánh sáng cố định từ trên trái: mặt trên sáng
nhất, mặt `+y` `shade(top, −22)`, mặt `+x` `shade(top, −38)`. **Không dùng `ctx.scale(-1, 1)`** cho đồ đã xoay (đảo
ánh sáng, lật chữ); riêng thác vẫn vẽ gương. Một luật ghi duy nhất, `Catalog.turnOf`: món xoay 4 hướng ghi `{ r }`,
món kit 2 hướng (bậc thang, lối, chữ trên sàn) vẫn ghi `{ f: 1 }`; `f: 1` cũ của món xoay 4 hướng được đọc thành hướng
tương ứng. `/assets` hiện mọi góc. Code: `web/rot.js`, `web/rot-kit.js`, `web/edit-overlay-dir.js`, `web/catalog.js`. Merge `853e376` (43 commit). Còn mở: PO
duyệt ảnh golden đổi (xem roadmap). Gốc (các "§" trong code là của spec):
`docs/specs/2026-12-05-asset-4dir-rotation-design.md`, `docs/plans/2026-12-05-asset-4dir-rotation-plan.md`.

<a id="gd6d"></a>
### GĐ6d: phần đã xong của việc mở công khai (06/12)

- Trang `/privacy` và `/terms` đủ 7 ngôn ngữ, bản tiếng Việt `docs/policy/*-vi.md` là bản gốc (`4a11f37`;
  `tests/hub-policy.test.mjs`).
- Chạy tạm trên kham-server bằng Docker thay cho VPS + systemd: `Dockerfile`, `deploy/compose.yml`, `deploy/app.conf`,
  `make deploy` (`deploy/README.md`, "Docker on kham-server"), container uid 10001, chặn đi ra LAN
  (`deploy/kham/terrarium-egress`), sao lưu hằng giờ và trước deploy trong container (`deploy/kham/terrarium-backup.*`).
  Đo tài nguyên trong container: `tools/README.md` ("Hub in Docker").
- Rà bảo mật nội bộ và các đợt sửa QA của trang hub (ngôn ngữ theo cookie `tr_lang`, PRG, xác nhận một bước, màn
  hình đọc được, tên đảo một bảng chữ, `/version`, đếm request thiếu IP sau Cloudflare).
- PO quyết 06/12: màn đồng ý Google OAuth giữ ở **Testing** (chỉ người được mời) trong lúc chạy tạm; đó là cổng chặn
  bot đăng ký thay cho Turnstile.

Phần còn lại: `docs/plans/2026-12-01-hub-gd6d-launch-plan.md` và [docs/roadmap.md](roadmap.md).

<a id="build-ux"></a>
## Bảng Build: kệ, tìm kiếm, thông tin món, đổi cỡ, onboarding (07/12)

Spec `docs/specs/2026-12-07-build-panel-ux-design.md`, plan `docs/plans/2026-12-07-build-panel-ux-plan.md`; nhánh
`feat/build-ux` (xếp chồng lên `fix/build-default-tiny-small`, rebase lên main sau khi Phase 1 vào main).

- **Kệ:** kho đồ chia 4 khu (Trong nhà, Tường, Ngoài trời, Sự kiện) và 12 kệ (`web/edit-shelves.js`). Đây chỉ là
  phân loại cho giao diện; giới hạn vẫn tính theo `def.group`. Món mới chưa có trong bản đồ vẫn hiện, vì được xếp
  theo layer/ground. `host.buildTab` giờ là id khu; id nhóm cũ vẫn đọc được và mở đúng kệ tương ứng.
- **Tìm kiếm:**
  - khớp đầu từ của tên, nên "tree" không còn ra "Street lamp";
  - khớp cả từ trong id và từ khoá của kệ (`build.shelf.kw.*`), luôn tra thêm bảng en và vi;
  - kết quả xếp hạng, nhóm theo kệ, tô phần chữ khớp;
  - phím "/" mở ô tìm từ mọi công cụ.
- **Rail:** icon Lucide dạng SVG inline (`web/edit-icons.js`, giấy phép ISC), tên luôn hiện dưới icon. Có thêm
  trang Hướng dẫn (không có phím số).
- **Thông tin món:** khi chọn một món, thẻ món ghi kệ, số ô, chỗ đặt, số lượng trên đảo so với tối đa theo cỡ đảo,
  và nhóm giới hạn. Kho đồ vẫn nằm dưới thẻ, không bị thay mất.
- **Mẫu đảo và đổi cỡ** (làm lại sau khi Phase 1 đưa 3 mẫu đảo `web/layout-presets.js` vào main):
  - trang Đảo có mục "Mẫu đảo": mỗi mẫu một thẻ có icon, tên và một dòng mô tả (Văn phòng là mặc định, Xưởng AI,
    Quán Cafe; `web/edit-templates.js`). Bấm thẻ thì hỏi "thay đảo bằng mẫu X cỡ Y", rồi là một lệnh hoàn tác được.
    Nút "Về mặc định" bỏ đi vì trùng với thẻ Văn phòng;
  - hộp đổi cỡ hỏi "Bắt đầu với": 3 mẫu (chọn sẵn Văn phòng) hoặc đảo trống; mọi cỡ, kể cả Lớn, đều có đủ 3 mẫu;
  - đổi cỡ là một lệnh hoàn tác được, công tắc thú giữ nguyên; "Xoá trắng" nằm riêng trong khung đỏ.
- **Kệ cho 50 món Phase 1:** xếp tay vào kệ (Làm việc, Phòng khách, Bếp, Cây, Trang trí, Treo tường, Sân vườn).
- **Onboarding:** thẻ "Bắt đầu nhanh" hiện ở lần vào Build đầu tiên (`web/edit-onboard.js`, khoá localStorage
  `ai-terrarium.buildTour`). Bấm "Đã hiểu" là tắt hẳn; nếu storage lỗi thì chỉ tắt trong lượt này.
