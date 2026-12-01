# Quy trình làm việc với agent (từ 01/12/2026)

Tài liệu này rút từ GĐ5 (20/11 đến 25/11/2026). Giai đoạn đó có:

- 366 commit, chưa push lần nào;
- 56 lần review, 38 vòng sửa, 17 lần review lại;
- mỗi task và mỗi vòng sửa đều chạy cả suite khoảng 2.400 test, cộng golden 6 đảo;
- mỗi lần chạy cả suite có 2 đến 18 test đo thời gian trượt vì máy đang tải nặng;
- một lần golden treo 86 phút mà không ai biết;
- PO phải hỏi tiến độ khoảng 10 lần.

Mục tiêu bây giờ: ít bước thừa hơn, đưa code lên repo sớm hơn, chất lượng không giảm.

## 1. Chọn cỡ việc trước, rồi mới chọn quy trình

| Cỡ | Ví dụ | Tài liệu | Người làm | Review |
|---|---|---|---|---|
| **S**: lỗi hoặc chỉnh nhỏ, một vùng code | đồng hồ lệch, Build tắt | Brief 10–20 dòng | Sonnet | Không có reviewer riêng; người điều phối đọc diff |
| **M**: tính năng gọn | người tuyết, cỡ Rất nhỏ | Brief 1 trang, không spec | Opus | 1 lần review (Sonnet nếu diff < 500 dòng) |
| **L**: cả giai đoạn hoặc nhiều tính năng | GĐ5, bảng Build B | Spec + plan | Mỗi task như cỡ M | Mỗi task 1 review, cuối đợt 1 review toàn bộ |

## 2. Review: chỉ lỗi thật mới mở vòng sửa

- Chỉ lỗi Critical hoặc Important mới mở vòng sửa ngay.
- Lỗi Minor, Nit và test còn thiếu ghi vào **danh sách dọn** của đợt. Cuối đợt làm một task dọn duy nhất.
- Sau vòng sửa, chỉ review lại khi phần sửa trên khoảng 50 dòng hoặc đổi logic. Nhỏ hơn thì người điều phối đọc diff.
- Reviewer chỉ đọc code, nên chạy song song được với người làm task kế tiếp. Mỗi lúc chỉ có một người được sửa code.

## 3. Test: nhanh khi đang làm, đầy đủ ở cổng

- Khi đang làm: `tools/test.sh fast <file test của mình>`, rồi `tools/test.sh` (cả suite, bỏ test đo thời gian). Script chỉ in phần lỗi; log đầy đủ nằm trong file.
- Test đo thời gian: `tools/test.sh perf` chạy riêng, mỗi lần một file. Chỉ chạy ở cổng, hoặc khi task đụng tới hiệu năng.
- Golden: `tools/golden-check.sh DIR base...`, mỗi đảo có giới hạn thời gian.
  - Trong task: chỉ chạy đảo liên quan (base-m nếu đụng đảo mặc định).
  - Ở cổng: đủ 6 đảo.
  - Không bao giờ chạy cùng lúc với suite.
- **Cổng cuối đợt** do người điều phối chạy một lần: `tools/test.sh all`, `tools/test.sh perf`, golden 6 đảo, đo hiệu năng.

## 4. Đưa code lên sớm (cần PO đồng ý một lần)

- Push nhánh sau mỗi đợt đã duyệt, để có bản sao và để CI chạy. Mở một PR nháp từ đầu giai đoạn.
- Mỗi đợt xong thì có một bản phát hành nhỏ: tăng version và ghi CHANGELOG. Không dồn tới cuối giai đoạn.

## 5. Báo cáo

- Cuối mỗi đợt cập nhật một trang trạng thái: đã xong, đang làm, chờ PO quyết, số test, golden.
- Tin nhắn tiến độ chỉ cần 3–5 dòng.

## 6. Commit

- Dòng tiêu đề tối đa 72 ký tự. Chi tiết viết ở thân commit.
- Commit kết thúc bằng `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
