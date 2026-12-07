# Hub GĐ6: yêu cầu và user story

Ngày: 2026-11-23 · Người đặt hàng: anh PO · Người viết: Claude

> **Trạng thái (06/12/2026): đã đáp ứng phần của 6-0, 6a, 6b, 6c và một phần 6d; FR-C9 trên Windows, Linux (6e, 6f)
> và các yêu cầu vận hành của 6d (sao lưu ngoài máy, diễn tập khôi phục, giám sát, kiểm thử xâm nhập) còn mở:
> `docs/roadmap.md`.** Mã FR/NFR/SEC/US ở đây được code, test và plan dẫn tới. PO đã chốt khác một chỗ: lệnh CLI chỉ
> bằng tiếng Anh (02/12, ngoại lệ so với FR-L1).
>
> Bối cảnh, nghiên cứu và lý do: bản nháp kiến trúc, đã được thay bằng thiết kế hệ thống
> (`git show ea0c990:docs/specs/2026-11-23-hub-gd6-architecture-draft.md`). Thiết kế hệ thống đáp ứng các yêu cầu
> này: `2026-11-23-hub-gd6-system-design.md`.

Mỗi yêu cầu có mã để thiết kế và test dẫn lại. Cột "Nguồn" ghi quyết định của anh PO (Q1–Q10, C1–C4, ngày 23/11) hoặc
"đề xuất" khi là đề xuất của người viết mà anh PO chưa xác nhận từng chữ.

## 1. Mục tiêu và phạm vi

**Mục tiêu.** Một hub công khai nơi mỗi người có một đảo tự xây, và các agent AI đang chạy trên máy của họ (Claude
Code, Codex, Gemini CLI, OpenCode) hiện thành nhân viên trên đảo đó theo thời gian thực. Ai đã đăng nhập cũng xem
được đảo của người khác. Người không muốn lên mạng vẫn dùng được trọn vẹn trên máy mình.

**Trong phạm vi GĐ6**

- Hub công khai tới 1000 đảo trên một server.
- Tài khoản bằng Google, đảo mặc định khi đăng nhập, tên đảo, danh sách đảo có tìm kiếm, xem một đảo.
- Xây đảo (editor của Xây Đảo) chạy trên hub, layout lưu trên hub.
- Connector trên máy: hai chế độ Local và Hub; hook cho Claude Code, Codex, Gemini CLI, OpenCode; macOS trước, rồi
  Windows, rồi Linux.
- Quản trị: admin, báo cáo, gỡ đảo không hoạt động, danh sách chờ.
- Bảo mật, riêng tư, vận hành (sao lưu, giám sát).

**Ngoài phạm vi**

- Hub gửi lệnh hay tin nhắn xuống agent (Q5).
- Ảnh thu nhỏ của đảo, bản đồ thế giới (Q1, Q7).
- Đảo riêng tư, bạn bè, nhóm, phân quyền chi tiết (C1).
- Tên phòng, gán khu cho project trên hub (C2).
- Phân biệt agent theo hãng hay theo model trên hình (C3).
- Agent của ứng dụng chat trên web (ChatGPT web, Gemini web).
- Chạy nhiều server, tự mở rộng.
- Chuyển dữ liệu từ hub cũ (Q9).
- Editor trên điện thoại.

## 2. Vai

| Vai | Là ai |
|---|---|
| Khách | Người chưa đăng nhập. Chỉ thấy trang chào và nút đăng nhập |
| Thành viên | Người đã đăng nhập bằng Google và có một đảo |
| Người chờ | Đã đăng nhập nhưng hub đã đủ đảo; xem được, chưa có đảo |
| Admin | Email nằm trong cấu hình của hub; quyết mọi việc quản trị |
| Người dùng Local | Chạy dự án riêng trên máy, không nối hub |
| Người tự dựng hub | Dựng một hub riêng từ mã nguồn mở |

## 3. Yêu cầu chức năng

### 3.1 Tài khoản và đảo

| Mã | Yêu cầu | Nguồn |
|---|---|---|
| FR-A1 | Đăng nhập chỉ bằng Google. Mọi tài khoản Google đã xác minh email đều đăng nhập được | Q2, anh PO |
| FR-A2 | Chưa đăng nhập thì không xem được bất kỳ dữ liệu đảo nào | Q2 |
| FR-A3 | Lần đăng nhập đầu tiên tạo ngay một đảo với layout mặc định, chưa cần nối máy | C4 |
| FR-A4 | Một tài khoản có đúng một đảo | Q4 |
| FR-A5 | Hub có trần số đảo (cấu hình, mặc định 1000). Đủ trần thì người mới vào danh sách chờ theo thứ tự đến; có chỗ thì người chờ lâu nhất được cấp một suất và có đảo ở lần ghé hub kế tiếp. Người mới không được chen trước người đang chờ. Suất hết hạn sau 14 ngày không ghé | anh PO, đề xuất |
| FR-A6 | Người chờ xem được danh sách và mọi đảo như thành viên | C4, đề xuất |
| FR-A7 | Phiên đăng nhập sống 30 ngày kể từ lần dùng gần nhất, và không quá 180 ngày kể từ lúc đăng nhập | anh PO (30 ngày; trần 180 ngày duyệt 23/11) |
| FR-A8 | Thành viên tự xoá tài khoản: đảo, layout, máy đã ghép và mọi dữ liệu của họ bị xoá; chỗ trả cho danh sách chờ | đề xuất (đã có `/me/leave`) |
| FR-A9 | Đảo 60 ngày không có máy nào gửi và chủ không ghé hub (không tính việc phiên còn hạn) thì bị gỡ: **xoá hết**, gồm đảo, layout, nháp, máy đã ghép và cả tài khoản (email); tên đảo về kho. Người đó đăng nhập Google lại thì là tài khoản mới với đảo mặc định mới nếu còn chỗ, không phải chờ 7 ngày như khi tự xoá | anh PO (60 ngày; gỡ = xoá hẳn, duyệt 23/11) |
| FR-A10 | Trong 7 ngày trước khi gỡ, hub báo cho chủ đảo nếu họ ghé hub; việc ghé đó đặt lại bộ đếm | đề xuất |
| FR-A11 | Chống giữ chỗ: mỗi IP tạo tối đa 5 tài khoản mới mỗi ngày; đảo chưa từng nối máy, chưa từng sửa và chủ không ghé 14 ngày thì bị gỡ như FR-A9 (xoá cả tài khoản) | anh PO duyệt 23/11 |
| FR-A12 | Tự xoá tài khoản xong phải chờ 7 ngày mới đăng ký lại được bằng tài khoản Google đó | anh PO duyệt 23/11 |

### 3.2 Tên đảo

| Mã | Yêu cầu | Nguồn |
|---|---|---|
| FR-N1 | Tên đảo mặc định lấy từ một kho tên sinh sẵn (ít nhất 1000 tên, đủ 7 ngôn ngữ không cần, dùng một bộ tên trung tính) | C2 |
| FR-N2 | Chủ đảo đổi được tên đảo | C2 |
| FR-N3 | Tên đảo không trùng trên toàn hub; so không phân biệt hoa thường, dấu và khoảng trắng thừa | C2 |
| FR-N4 | Tên đúng định dạng: 3–24 ký tự; chữ, số, khoảng trắng đơn, `-` `.` `_`; không ký tự điều khiển, không emoji; không nằm trong danh sách từ cấm | C2; con số là đề xuất |
| FR-N5 | Mỗi tài khoản đổi tên tối đa 3 lần mỗi ngày | đề xuất |
| FR-N6 | Tên bị bỏ (đổi tên, xoá đảo) dùng lại được sau 7 ngày | đề xuất, chống mạo danh |

### 3.3 Danh sách và xem đảo

| Mã | Yêu cầu | Nguồn |
|---|---|---|
| FR-V1 | Trang chính là danh sách mọi đảo: tên, đang online hay không, số agent đang làm | Q1 |
| FR-V2 | Tìm theo tên đảo, kết quả hiện khi đang gõ | Q1 |
| FR-V3 | Lọc "đang online"; sắp xếp: online trước, rồi mới hoạt động gần đây. Không có bảng xếp hạng theo số agent | Q1, đề xuất |
| FR-V4 | Đảo của mình luôn ở đầu danh sách | đề xuất |
| FR-V5 | Mở một đảo thì thấy đảo đó đúng layout chủ đảo đã xây, với agent của chủ đảo sống trong đó | anh PO |
| FR-V6 | Mọi người đã đăng nhập xem được mọi đảo không bị ẩn | C1 |
| FR-V7 | Agent của mọi hãng trông giống nhau; người xem không biết hãng, model, tên project, thư mục, nội dung công việc | C3, C2 |
| FR-V8 | Trạng thái agent trên đảo đang mở cập nhật trong vòng 2 giây kể từ khi máy chủ đảo gửi | đề xuất |
| FR-V9 | Đảo không có máy nào online vẫn xem được, hiện là offline và không có agent | hiện có |
| FR-V10 | Mỗi đảo có đường link cố định, chia sẻ được; người mở link phải đăng nhập | đề xuất |
| FR-V11 | Danh sách và chế độ xem đảo dùng được trên điện thoại | hiện có, đề xuất giữ |

### 3.4 Xây đảo trên hub

| Mã | Yêu cầu | Nguồn |
|---|---|---|
| FR-E1 | Chủ đảo sửa đảo của mình ngay trên hub bằng editor của Xây Đảo, đủ tính năng như bản local trừ gán khu cho project | Q3, C2 |
| FR-E2 | Nháp tự lưu trên hub; "Xong" áp vào đảo thật; "Huỷ" bỏ thay đổi của lượt đó | yêu cầu Xây Đảo §5 |
| FR-E3 | Mỗi lần Xong giữ lại bản trước đó | yêu cầu Xây Đảo §5 |
| FR-E4 | Mở editor ở hai tab: tab sau thấy tab trước đang sửa và được chọn tiếp quản | hiện có ở local |
| FR-E5 | Layout không hợp luật thì không lưu được, hiện lý do | hiện có |
| FR-E6 | Sau khi Xong, người đang xem đảo đó thấy đảo mới trong vòng 5 giây | đề xuất |
| FR-E7 | "Về mặc định" và "Xoá trắng" hoạt động như bản local | yêu cầu Xây Đảo §5 |
| FR-E8 | Editor chỉ trên máy tính | yêu cầu Xây Đảo §1 |

### 3.5 Connector và hai chế độ

| Mã | Yêu cầu | Nguồn |
|---|---|---|
| FR-C1 | Chế độ Local giữ đầy đủ như hôm nay: trang local, editor, layout trên máy, hình nền; không gửi gì ra ngoài | Q3 |
| FR-C2 | Một lệnh nối máy vào hub (`connect`) và một lệnh rời (`disconnect`); rời thì về Local sạch sẽ | Q3, đề xuất |
| FR-C3 | Nối máy bằng mã ghép: máy hiện mã, người dùng duyệt trên hub khi đã đăng nhập | hiện có |
| FR-C4 | Một tài khoản nối tối đa 5 máy; agent của mọi máy về chung một đảo | Q4; con số là đề xuất |
| FR-C5 | Connector cài hook cho Claude Code, Codex, Gemini CLI, OpenCode sau khi người dùng đồng ý với một màn hình nêu rõ sẽ sửa file nào | anh PO, đề xuất |
| FR-C6 | Gỡ cài đặt trả các file cấu hình của agent về như trước, chỉ đụng tới mục của mình | đề xuất |
| FR-C7 | Agent chưa có hook (hoặc hook chưa được duyệt) vẫn hiện nhờ đọc transcript, với độ chính xác thấp hơn | đề xuất |
| FR-C8 | Chế độ Local cũng thấy agent của mọi hãng | đề xuất |
| FR-C9 | Thứ tự hệ điều hành: macOS, Windows, Linux | Q8 |
| FR-C10 | Khi chuyển sang Hub lần đầu, connector hỏi có đưa layout local lên hub không | đề xuất |
| FR-C11 | Hình nền macOS chạy ở cả hai chế độ; ở chế độ Hub nó hiện đảo của mình lấy từ hub | Q3, đề xuất |
| FR-C12 | Chủ đảo xem danh sách máy đã nối, lần dùng cuối, và thu hồi từng máy trên hub | hiện có |
| FR-C13 | Token máy hết hạn sau 60 ngày không dùng | anh PO |
| FR-C14 | Connector nối được tới hub tự dựng ở địa chỉ người dùng nhập | đề xuất (mã nguồn mở) |
| FR-C15 | Lệnh `status` và `doctor` cho biết đang ở chế độ nào, hook nào đã cài, kết nối hub ra sao | đề xuất |

### 3.6 Trạng thái agent

| Mã | Yêu cầu | Nguồn |
|---|---|---|
| FR-S1 | Các trạng thái hiện trên đảo: đang nghĩ, đang dùng tool (theo nhóm), đang nói chuyện, chờ người (xin quyền / hỏi), rảnh, xong, lỗi | hiện có |
| FR-S2 | Agent con hiện gần agent cha, với hãng có báo agent con | hiện có |
| FR-S3 | Agent cùng một project tự ngồi cùng một khu; khu hiện nhãn chữ cái trung tính | C2 |
| FR-S4 | Tối đa 32 agent hiện trên một đảo | hiện có |
| FR-S5 | Máy im lặng 90 giây thì agent của máy đó biến mất khỏi đảo | hiện có |
| FR-S6 | Người dùng tạm ẩn hoạt động bằng một lệnh trên máy hoặc một nút trên hub; ẩn agent của **mọi** máy và giữ tới khi tắt; đảo hiện là "riêng tư lúc này" | hiện có (`private`); "cả đảo, giữ tới khi tắt" anh PO duyệt 23/11 |

### 3.7 Quản trị

| Mã | Yêu cầu | Nguồn |
|---|---|---|
| FR-M1 | Chỉ có một vai trò đặc biệt là admin, xác định bằng email trong cấu hình hub | C1 |
| FR-M2 | Admin ẩn / hiện lại một đảo, đổi tên đảo về tên kho, xoá đảo, khoá / mở khoá tài khoản (tìm được cả người đang chờ). Án khoá không mất khi người bị khoá xoá tài khoản; người đang bị khoá không tự xoá tài khoản được | C1, đề xuất |
| FR-M6 | Sau khi admin xoá đảo, chủ nhận đảo mặc định mới ở lần ghé kế tiếp; muốn chặn hẳn thì khoá tài khoản | anh PO duyệt 23/11 |
| FR-M7 | Biển tên và mọi chữ trong layout qua cùng bộ lọc từ cấm như tên đảo | anh PO duyệt 23/11 |
| FR-M3 | Thành viên báo cáo một đảo kèm lý do; admin xem danh sách báo cáo và đánh dấu đã xử lý | đề xuất |
| FR-M4 | Mọi việc quản trị và việc nhạy cảm (nối máy, thu hồi, xoá) ghi vào nhật ký; nhật ký giữ 180 ngày | hiện có; hạn là đề xuất |
| FR-M5 | Admin xem số liệu: số đảo, số chờ, số luồng xem, tốc độ nhận tin, lỗi | hiện có (`/metrics`) |

### 3.8 Ngôn ngữ và trang phụ

| Mã | Yêu cầu | Nguồn |
|---|---|---|
| FR-L1 | Mọi chữ trên hub và trong connector có đủ 7 ngôn ngữ: vi en ja ko zh es th | luật repo |
| FR-L2 | Có trang chính sách riêng tư và điều khoản, nêu rõ dữ liệu nào rời máy, hub giữ gì, và giới hạn của mật danh project | Q10, đề xuất |

## 4. Yêu cầu phi chức năng

| Mã | Yêu cầu | Nguồn |
|---|---|---|
| NFR-P1 | Một server phục vụ 1000 đảo, 2000 người xem cùng lúc, 600 gói nhận mỗi giây, trên máy 2 vCPU / 4 GB | anh PO, ước tính |
| NFR-P2 | Mở danh sách: thấy danh sách trong 1 giây trên mạng thường | đề xuất |
| NFR-P3 | Mở một đảo: thấy đảo trong 2 giây; sau đó giữ 60 khung hình mỗi giây trên máy của PO với đảo nặng nhất | yêu cầu Xây Đảo §1 |
| NFR-P4 | Hook thêm không quá 50 ms cho mỗi lần agent gọi tool (trung vị), và không bao giờ chặn agent khi connector tắt | đề xuất |
| NFR-P5 | Connector dùng dưới 1% CPU và dưới 80 MB RAM khi rảnh | đề xuất |
| NFR-R1 | Khởi động lại hub không làm người xem phải tải lại trang; đảo sáng lại trong 90 giây | hiện có |
| NFR-R2 | Mất dữ liệu tối đa 24 giờ khi hỏng máy chủ; khôi phục xong trong 2 giờ theo một quy trình đã diễn tập | đề xuất |
| NFR-R3 | Hub quá tải thì từ chối bớt (429/503) chứ không sập | hiện có |
| NFR-M1 | Hub không dùng package ngoài; module `web/` ≤ 700 dòng; có test tự động cho mọi yêu cầu bảo mật | luật repo |
| NFR-M2 | Connector cũ hơn mới nhất hai bản phụ vẫn gửi được; hub báo khi connector quá cũ | đề xuất |
| NFR-O1 | Một người không chuyên hạ tầng vận hành được: triển khai, sao lưu, khôi phục theo runbook | anh PO (bối cảnh) |

## 5. Yêu cầu bảo mật và riêng tư

Đây là nhóm ưu tiên cao nhất. Mỗi mã phải có test.

| Mã | Yêu cầu |
|---|---|
| SEC-1 | Không bao giờ đụng tới tài khoản AI của người dùng: không đăng nhập thay, không giữ API key, không đọc file đăng nhập hay keychain của agent |
| SEC-2 | Dữ liệu chỉ đi một chiều từ máy lên hub. Hub không có cách nào khiến connector chạy lệnh, tải code hay đổi cấu hình |
| SEC-3 | Hook không bao giờ làm thay đổi hành vi của agent: đầu ra là hằng số, luôn thoát thành công, không đọc câu trả lời, không ra mạng |
| SEC-4 | Thứ duy nhất rời máy là sự kiện đã lọc theo danh sách trường cho phép. Prompt, tham số và kết quả tool, đường dẫn, tên project, tên model, email không bao giờ rời máy |
| SEC-5 | Dữ liệu thô của hook không ghi đĩa, không ghi log, không rời tiến trình hook |
| SEC-6 | Người xem không bao giờ nhận mật danh project, hãng, model, hay định danh máy của người khác |
| SEC-7 | Mọi thao tác ghi trên hub kiểm "là chủ đảo hoặc admin" ở server; mọi thao tác đọc dữ liệu đảo đòi đăng nhập |
| SEC-8 | Hub coi mọi dữ liệu từ connector và từ trình duyệt là không đáng tin: kiểm kiểu, độ dài, trần số lượng |
| SEC-9 | Chữ do người dùng nhập không bao giờ được diễn giải thành HTML hay script |
| SEC-10 | Token máy chỉ có quyền gửi trạng thái, bật tắt riêng tư và tự thu hồi; token chỉ-xem chỉ đọc đảo của chính chủ và sống chết cùng token máy. Cả hai lưu trên máy ở file chỉ chủ đọc được; lưu ở hub dạng băm; thu hồi được; hết hạn sau 60 ngày không dùng |
| SEC-11 | Ghép máy chống lừa: không điền sẵn mã từ link ngoài; trang duyệt hiện nơi gửi yêu cầu và tuổi của yêu cầu; chủ đảo được báo khi có máy mới |
| SEC-12 | API trên máy (localhost) đòi quyền cho mọi request kể cả đọc, ở cả hai chế độ; trang chỉ-xem không dùng chung cookie với API điều khiển |
| SEC-13 | Connector không tự cập nhật, không có script cài đặt, không dùng package ngoài; bản phát hành có chứng thực nguồn gốc |
| SEC-14 | Hub không lưu token của Google. Bí mật của hub không nằm trong bản sao lưu; bản sao lưu được mã hoá và hết hạn sau 30 ngày |
| SEC-15 | Không token, cookie, mã ghép hay query string nào xuất hiện trong log |
| SEC-16 | Mọi giới hạn tốc độ tính theo tài khoản và theo IP; hub chịu được một người dùng cố tình gây tải mà người khác không bị ảnh hưởng |
| SEC-17 | Xoá tài khoản hay gỡ đảo thì dữ liệu và token biến mất khỏi hub ngay và khỏi bản sao lưu trong 30 ngày; khôi phục từ sao lưu không làm sống lại phiên đăng nhập |
| SEC-19 | Tên máy mặc định không lấy hostname; không định danh nào của máy rời máy ngoài tên do người dùng đặt |
| SEC-18 | Trước khi mở công khai có một lượt kiểm thử xâm nhập do người ngoài làm |

**Mức đảm bảo đã chấp nhận (Q10):** hub giữ chìa khoá băm tên project thành mật danh. Hub không lưu tên project,
nhưng ai lấy được database của hub có thể thử băm tên các repo công khai để đoán. Điều này được nêu trong chính
sách riêng tư. Ai cần kín tuyệt đối thì dùng chế độ Local hoặc tạm ẩn hoạt động (FR-S6).

## 6. User story

Mỗi story có điều kiện chấp nhận (AC). Mã trong ngoặc là yêu cầu mà story đó phủ.

### Nhóm A: vào hub và có đảo

**US-01. Đăng nhập lần đầu** (FR-A1, A3, N1)
Là khách, tôi muốn đăng nhập bằng Google và có ngay một đảo, để bắt đầu mà không phải cài gì.
- AC1: bấm "Đăng nhập bằng Google", chọn tài khoản, quay lại hub là đã đăng nhập.
- AC2: đảo của tôi đã có sẵn với layout mặc định và một tên lấy từ kho.
- AC3: tôi thấy hướng dẫn ba bước tiếp theo: xây đảo, nối máy, xem đảo người khác.
- AC4: người khác không thấy email hay tên Google của tôi ở bất kỳ đâu.

**US-02. Hub đã đủ chỗ** (FR-A5, A6)
Là khách đăng nhập khi hub đã đủ 1000 đảo, tôi muốn biết mình đang chờ và vẫn xem được, để không thấy bị chặn.
- AC1: tôi thấy thông báo "đang trong danh sách chờ" và thứ tự của mình.
- AC2: tôi mở được danh sách và mọi đảo.
- AC3: khi có chỗ và tôi ghé hub (không cần đăng xuất rồi đăng nhập lại), tôi có đảo.

**US-03. Đổi tên đảo** (FR-N2–N6)
Là thành viên, tôi muốn đổi tên đảo, để đảo mang dấu ấn của mình.
- AC1: tên sai định dạng thì báo ngay lý do cụ thể (quá ngắn, ký tự không cho phép…).
- AC2: tên trùng (kể cả khác hoa thường hay dấu) thì báo "đã có người dùng".
- AC3: tên hợp lệ thì người khác thấy tên mới trong danh sách trong vòng 5 giây.
- AC4: lần đổi thứ tư trong ngày bị từ chối kèm thời điểm thử lại.

**US-04. Rời hub** (FR-A8, SEC-17)
Là thành viên, tôi muốn xoá tài khoản và mọi dữ liệu của mình, để không còn gì ở lại.
- AC1: có bước xác nhận nêu rõ những gì sẽ mất.
- AC2: sau khi xoá, đảo biến mất khỏi danh sách của mọi người, máy đã ghép không gửi được nữa.
- AC3: đăng nhập lại là một tài khoản mới với đảo mặc định mới.

### Nhóm B: xem

**US-05. Duyệt danh sách đảo** (FR-V1–V4, NFR-P2)
Là thành viên, tôi muốn xem danh sách đảo và tìm theo tên, để ghé đảo của người tôi biết.
- AC1: danh sách hiện tên, chấm online, số agent đang làm; đảo của tôi ở đầu.
- AC2: gõ vào ô tìm thì danh sách lọc theo khi đang gõ.
- AC3: bật "đang online" thì chỉ còn đảo có máy đang gửi.
- AC4: số agent đang làm của một đảo đổi thì dòng đó cập nhật trong 5 giây, không cần tải lại.

**US-06. Xem một đảo** (FR-V5–V9, NFR-P3)
Là thành viên, tôi muốn mở đảo của người khác và thấy agent của họ đang làm, để xem cho vui và lấy cảm hứng.
- AC1: đảo hiện đúng layout chủ đảo đã xây.
- AC2: agent xuất hiện, ngồi làm, đứng chờ, rời đi theo trạng thái thật trong vòng 2 giây.
- AC3: tôi không thấy tên project, hãng, model, thư mục hay nội dung công việc.
- AC4: đảo offline hiện rõ là offline, không có agent.
- AC5: tôi không sửa được gì trên đảo người khác.

**US-07. Chia sẻ link đảo** (FR-V10)
Là thành viên, tôi muốn gửi link đảo của mình, để bạn tôi mở thẳng vào đảo.
- AC1: link không đổi khi tôi đổi tên đảo.
- AC2: người chưa đăng nhập mở link thì được đưa qua đăng nhập rồi vào đúng đảo.

### Nhóm C: xây

**US-08. Xây đảo trên hub** (FR-E1–E8)
Là chủ đảo, tôi muốn sửa đảo ngay trên hub, để không phải cài gì mới xây được.
- AC1: nút "Xây dựng" chỉ hiện trên đảo của tôi.
- AC2: đóng tab giữa chừng rồi mở lại, nháp vẫn còn.
- AC3: bấm Xong thì người đang xem đảo tôi thấy đảo mới trong 5 giây.
- AC4: layout phạm luật (ví dụ chắn lối tới bàn) thì không Xong được và có một dòng lý do.
- AC5: mở editor ở tab thứ hai thì được báo tab kia đang sửa và chọn tiếp quản.
- AC6: không ai khác sửa được đảo của tôi, kể cả gọi thẳng API.

### Nhóm D: nối máy

**US-09. Nối máy đầu tiên** (FR-C2–C5, SEC-11)
Là thành viên, tôi muốn nối máy của mình vào hub bằng một lệnh, để agent của tôi hiện lên đảo.
- AC1: lệnh hiện địa chỉ hub và một mã; tôi mở trang duyệt, thấy mã, nơi gửi và thời điểm, rồi bấm duyệt.
- AC2: trước khi cài hook, lệnh liệt kê từng file sẽ sửa và chờ tôi đồng ý.
- AC3: trong 30 giây sau khi duyệt, agent đang chạy trên máy hiện lên đảo.
- AC4: tôi nhận thông báo trên hub rằng có máy mới.
- AC5: nếu tôi từ chối cài hook, connector vẫn chạy bằng cách đọc transcript.

**US-10. Agent của nhiều hãng** (FR-C5, C7, S1, S2)
Là người dùng cả Claude Code và Codex, tôi muốn cả hai hiện trên cùng một đảo, để thấy toàn bộ đội của mình.
- AC1: phiên Claude và phiên Codex cùng project ngồi cùng một khu.
- AC2: agent xin quyền thì hiện trạng thái chờ người; với hãng không báo được thì hiện trạng thái gần nhất, không hiện sai.
- AC3: tắt connector giữa chừng, agent vẫn chạy bình thường, không chậm hơn thấy được.

**US-11. Nối máy thứ hai** (FR-C4)
Là thành viên có hai máy, tôi muốn nối cả hai, để agent ở đâu cũng về một đảo.
- AC1: cùng một repo trên hai máy thì agent ngồi cùng một khu.
- AC2: máy thứ sáu bị từ chối kèm hướng dẫn thu hồi máy cũ.

**US-12. Quản lý máy** (FR-C12, C13)
Là thành viên, tôi muốn xem và thu hồi máy đã nối, để yên tâm khi mất máy.
- AC1: trang tài khoản liệt kê máy, hệ điều hành, lần dùng cuối.
- AC2: thu hồi một máy thì trong 5 giây máy đó không gửi được nữa và agent của nó biến mất.
- AC3: máy 60 ngày không gửi thì tự hết hạn và phải nối lại.

**US-13. Tạm ẩn** (FR-S6)
Là thành viên đang làm việc nhạy cảm, tôi muốn tạm ẩn hoạt động bằng một lệnh, để không ai thấy tôi đang làm gì.
- AC1: sau lệnh, đảo tôi không còn agent của bất kỳ máy nào và hiện "riêng tư lúc này".
- AC2: bật lại thì agent hiện lại trong 30 giây.

**US-14. Rời hub về Local** (FR-C2, C6)
Là thành viên, tôi muốn ngắt máy khỏi hub mà không mất gì trên máy, để quay lại dùng riêng.
- AC1: `disconnect` thu hồi token ở hub, dừng gửi, trang local chạy lại như trước.
- AC2: gỡ cài đặt trả file cấu hình của các agent về đúng như trước khi cài.

### Nhóm E: Local

**US-15. Dùng riêng trên máy** (FR-C1, C8, SEC-12)
Là người dùng Local, tôi muốn mọi thứ chạy trên máy và không gửi gì ra ngoài, để dùng cho việc riêng.
- AC1: không có kết nối mạng nào ra ngoài khi ở chế độ Local (trừ thời tiết nếu tôi bật).
- AC2: editor, layout, hình nền hoạt động như bản hôm nay.
- AC3: agent Codex và Gemini cũng hiện, không riêng Claude.
- AC4: một chương trình khác trên máy không đọc được hoạt động của tôi qua localhost nếu không có bí mật của lần cài.

**US-16. Hình nền ở chế độ Hub** (FR-C11)
Là thành viên dùng hình nền macOS, tôi muốn hình nền hiện đảo của tôi trên hub, để hình nền và hub là một.
- AC1: sửa đảo trên hub và bấm Xong thì hình nền đổi theo trong 10 giây.
- AC2: mất mạng thì hình nền giữ cảnh cuối, không trắng màn hình.

### Nhóm F: quản trị và vận hành

**US-17. Báo cáo đảo** (FR-M3)
Là thành viên, tôi muốn báo cáo một đảo có tên hay biển tên phản cảm, để admin xử lý.
- AC1: chọn lý do, gửi; tôi được báo đã nhận.
- AC2: một người chỉ báo cáo một đảo một lần mỗi ngày.

**US-18. Xử lý vi phạm** (FR-M1, M2, M4)
Là admin, tôi muốn ẩn đảo, đổi tên về tên kho, xoá đảo, khoá tài khoản, để giữ hub sạch.
- AC1: đảo bị ẩn biến mất khỏi danh sách của mọi người trong 5 giây; chủ đảo vẫn thấy đảo mình kèm lý do.
- AC2: tài khoản bị khoá không đăng nhập được, máy của họ không gửi được.
- AC3: mọi thao tác ghi vào nhật ký với người làm, đối tượng, thời điểm.
- AC4: người không phải admin gọi các API này nhận 403.

**US-19. Gỡ đảo không hoạt động** (FR-A9, A10)
Là admin, tôi muốn đảo bỏ hoang tự được gỡ, để nhường chỗ cho người đang chờ.
- AC1: đảo đủ 60 ngày không máy gửi và chủ không đăng nhập thì bị gỡ trong lượt quét hằng ngày.
- AC2: chủ đảo ghé hub trong 7 ngày cuối thì thấy cảnh báo, và việc ghé đó đặt lại bộ đếm.
- AC3: người chờ lâu nhất có đảo ở lần đăng nhập kế tiếp.

**US-20. Khôi phục sau sự cố** (NFR-R2, SEC-14)
Là người vận hành, tôi muốn khôi phục hub từ bản sao lưu theo runbook, để một lần hỏng máy không làm mất tất cả.
- AC1: có bản sao lưu mã hoá mỗi ngày ở ngoài máy chủ, giữ 30 ngày.
- AC2: làm theo runbook trên một máy trắng thì hub chạy lại với dữ liệu của bản sao lưu gần nhất trong 2 giờ.
- AC3: buổi diễn tập khôi phục được làm ít nhất một lần trước khi mở công khai.

**US-21. Tự dựng hub** (FR-C14)
Là người tự dựng hub, tôi muốn dựng hub riêng cho công ty theo tài liệu, để dùng nội bộ.
- AC1: giới hạn đăng nhập theo tên miền công ty hoạt động như hôm nay.
- AC2: connector nối được tới hub của tôi bằng địa chỉ tôi nhập, và hiện rõ địa chỉ đó trước khi ghép.

## 7. Giả định và điểm chờ xác nhận

1. **Đã duyệt 23–24/11:** "gỡ đảo" là xoá hết, gồm đảo, layout và cả tài khoản (FR-A9); FR-A11, A12, M6, M7; riêng tư cho cả đảo
   (FR-S6); trần phiên 180 ngày (FR-A7); suất chờ hết hạn sau 14 ngày (FR-A5).
2. **Định dạng tên đảo** (FR-N4), số lần đổi tên (FR-N5), thời gian giữ tên cũ (FR-N6) là đề xuất.
3. **5 máy mỗi tài khoản** (FR-C4) là đề xuất.
4. **Người chờ xem được mọi đảo** (FR-A6) là đề xuất suy từ C4.
5. **Con số hiệu năng** ở mục 4 là mục tiêu đề xuất, cần một bài thử tải thật để xác nhận.
6. Chính sách riêng tư và điều khoản (FR-L2) cần người có trách nhiệm pháp lý của bên vận hành duyệt.
