# Hub GĐ6: mục lục plan và bàn giao

Ngày: 2026-12-02 · Người viết: Claude (session brainstorm kiến trúc) · Người đặt hàng: anh PO (Kiet)

## 1. Đang ở đâu

- Đã xong: brainstorm, nghiên cứu, yêu cầu, thiết kế hệ thống (bốn lượt review độc lập), và **bộ plan thực thi** cho
  toàn bộ GĐ6.
- Chưa có dòng code nào của GĐ6.
- Xây Đảo GĐ1–GĐ5 đã làm xong (nhánh `claude/island-builder-gd5`), nên không còn bước nào của GĐ6 phải chờ.

## 2. Tài liệu

Tất cả nằm trên nhánh `claude/hub-phase-6-architecture-05ef60`. Từ nhánh khác của cùng repo, đọc bằng
`git show claude/hub-phase-6-architecture-05ef60:<đường dẫn>`.

**Spec (`docs/specs/`)**

| File | Nội dung |
|---|---|
| `2026-11-23-hub-gd6-requirements.md` | Phạm vi, yêu cầu có mã (FR, NFR, SEC-1…19), 21 user story có điều kiện chấp nhận |
| `2026-11-23-hub-gd6-system-design.md` | Kiến trúc, schema SQLite, API `/api/v1`, hạ tầng, bảng đối chiếu bảo mật. **Đúng khi các file lệch nhau** |
| `2026-11-23-hub-gd6-architecture-draft.md` | Bối cảnh: nghiên cứu, phương án đã loại, repo tham khảo |

**Plan (`docs/plans/`)**

| Bước | File | Cỡ | Số task | Cần trước |
|---|---|---|---|---|
| 6-0 Hook đa hãng cho chế độ Local | `2026-12-01-hub-gd6-0-hooks-local-plan.md` | L, 3 đợt | 14 | không |
| 6a Nền hub | `2026-12-01-hub-gd6a-hub-foundation-plan.md` | L, 4 đợt | 20 (Task 1–8, 8b, 9–17, 19, 20) | không |
| 6b Layout và editor trên hub | `2026-12-01-hub-gd6b-layouts-on-hub-plan.md` | L, 3 đợt | 11 | 6a |
| 6c Connector chế độ Hub trên macOS | `2026-12-01-hub-gd6c-connector-macos-plan.md` | L, 2 đợt | 8 | 6-0, 6a (nhập layout cần 6b) |
| 6d Mở công khai | `2026-12-01-hub-gd6d-launch-plan.md` | L, vận hành | 8 | 6a, 6b, 6c |
| 6e Windows, 6f Linux | `2026-12-01-hub-gd6ef-windows-linux-plan.md` | L + M | 5 | 6c |

## 3. Thứ tự làm

```mermaid
flowchart LR
  A["6-0 Hook cho Local"] --> C["6c Connector macOS"]
  B["6a Nền hub"] --> BB["6b Layout trên hub"]
  B --> C
  BB --> C
  C --> D["6d Mở công khai"]
  BB --> D
  C --> E["6e Windows"] --> F["6f Linux"]
```

- **6-0 và 6a gần như không đụng file của nhau** (6-0: `hook/`, `lib/hooks/`, `lib/local-auth.js`, `server.js`,
  `tools/`; 6a: `hub/`, `web/world-*`, `lib/publisher.js`, `lib/public-view.js`). Làm song song được ở hai worktree.
  Chỗ chạm nhau: Task 8b của 6a sửa `server.js` và `web/world-local.js`, còn 6-0 sửa `server.js` (Task 5, 9). Bước
  nào merge sau thì gộp tay hai file đó và chạy lại cổng.
- **Đợt 1 của 6-0 nên xong trước Task 8b của 6a**: gói v1 đọc `session.vendor` do 6-0 thêm (thiếu thì coi là
  `claude`, nên không chặn).
- Mỗi bước là một nhánh và một PR riêng, tự nó dùng được. Xong mỗi bước: qua cổng, báo anh PO, hỏi có push không.

## 4. Luật không được phá

1. Không đụng tới tài khoản AI của người dùng: không đọc file đăng nhập hay keychain của agent.
2. Dữ liệu chỉ đi một chiều máy → hub. Hub không khiến máy chạy lệnh, tải code hay đổi cấu hình.
3. Đầu ra của hook là hằng số (không in gì; Gemini in `{}`); không dùng hook kiểu HTTP.
4. Chỉ gói v1 đã lọc rời máy. Người xem không nhận mật danh project, hãng, model, định danh máy.
5. Hub một server; không package ngoài; module `web/` ≤ 700 dòng; mọi chữ đủ 7 ngôn ngữ.
6. Mỗi yêu cầu SEC có test (bảng E của bản thiết kế).
7. Theo `docs/workflow.md`: test nhanh khi đang làm, cổng đầy đủ cuối đợt, chỉ lỗi Critical hoặc Important mới mở
   vòng sửa, không tự push.

## 5. Việc anh PO cần làm hoặc quyết

| Lúc nào | Việc |
|---|---|
| Trước khi bắt đầu | Xem bộ plan và chọn cách chạy (mỗi task một agent có review, hoặc một session làm liền) |
| 6-0 Task 12 | Hỗ trợ Gemini CLI, Antigravity hay cả hai (tuỳ kết quả kiểm tài liệu lúc làm) |
| 6a cổng đợt 1 | Duyệt hai danh sách từ sinh tên đảo và danh sách từ cấm |
| 6c Task 1 | Chốt tên gói npm và sở hữu scope trên npm |
| 6c Task 7 | Có phát hành bản thử lên npm không |
| 6d | Thuê VPS, tạo OAuth client và tunnel, giữ khoá sao lưu, duyệt chính sách riêng tư, mời người kiểm thử xâm nhập, quyết ngày mở |
| Cuối mỗi bước | Có push không |

## 6. Trước khi chạy một plan

1. Tạo worktree mới từ nhánh đang chứa GĐ5 (hoặc `main` nếu GĐ5 đã merge), và đưa ba file spec cùng file plan sang
   nhánh đó (merge nhánh `claude/hub-phase-6-architecture-05ef60`, chỉ có tài liệu).
2. Đọc phần "Global Constraints" và "Review Focus" của plan trước khi đọc task.
3. Số dòng code dẫn trong plan đúng với nhánh `claude/island-builder-gd5` ngày 01/12/2026. Nếu file đã đổi, tìm theo
   tên hàm, không theo số dòng.
4. Các bước có chữ "mở tài liệu hiện hành của hãng" là bắt buộc: định dạng hook của Codex, Gemini, OpenCode đổi
   nhanh, và fixture thu từ máy thật thắng mọi bảng trong plan.

## 7. Các quyết định của anh PO (để khỏi hỏi lại)

1000 đảo, một server · mở công khai, bắt đăng nhập Google để xem · một tài khoản một đảo, có ngay khi đăng nhập ·
tên đảo từ kho tên, đổi được, kiểm trùng và định dạng · không tên phòng, không gán khu cho project trên hub · mọi
người xem mọi đảo, chỉ có admin · agent mọi hãng giống nhau · giữ chế độ Local · danh sách có tìm kiếm, không bản đồ,
không ảnh thu nhỏ · hub không gửi lệnh xuống máy · hub giữ chìa khoá băm tên project · phiên 30 ngày (trần 180) ·
token máy hết hạn sau 60 ngày không dùng · đảo 60 ngày không hoạt động thì xoá hết, cả tài khoản · riêng tư ẩn cả
đảo trên mọi máy · admin xoá đảo thì chủ nhận đảo mới lần ghé sau · tự xoá tài khoản thì chờ 7 ngày · mỗi IP tối đa 5
tài khoản mới mỗi ngày, đảo chưa dùng gỡ sau 14 ngày · làm lại từ đầu, không chuyển dữ liệu hub cũ · backend Node.js
· thứ tự hãng Claude → Codex → OpenCode → Gemini / Antigravity · connector macOS → Windows → Linux.

Chốt ngày 02/12/2026: lệnh `terrarium` chỉ bằng tiếng Anh (trang web vẫn đủ 7 ngôn ngữ) · bỏ việc xem trang local
từ nơi khác (`ALLOWED_ORIGIN`, `?server=`), trang local chỉ mở bằng `localhost` · bỏ "Xem như người khác", các mức
chia sẻ và danh sách project trên trang local: không còn kiểu chạy local rồi đồng bộ lên server · tên đảo vừa bỏ giữ
7 ngày với người khác, chủ cũ lấy lại được · cách chạy plan: mỗi task một agent kèm một lượt review, bắt đầu bằng 6-0
và 6a song song. Người tự fork và tự dựng hub riêng không thuộc phạm vi hỗ trợ của hub chính.
