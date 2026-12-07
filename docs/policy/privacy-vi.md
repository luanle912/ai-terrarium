<!-- Bản gốc để duyệt (launch plan Task 1, bước 1). Trang /privacy và /terms lấy chữ từ hub/strings.js; hai nơi phải
giống nhau (tests/hub-policy.test.mjs kiểm các tiêu đề). Số ngày in ở đây là mặc định; trang thật in số của cấu hình hub
(HUB_SESSION_DAYS, HUB_DEVICE_IDLE_DAYS, HUB_ISLAND_IDLE_DAYS). Liên hệ: HUB_CONTACT_EMAIL, không đặt thì trỏ tới GitHub
issues của dự án. Câu về refresh token Google chỉ hiện trên hub giới hạn theo tên miền. -->

# Chính sách riêng tư

_Cập nhật ngày 06/12/2026_

AI Terrarium là một hub nơi mỗi người có một hòn đảo pixel, và các agent AI lập trình trên máy của họ hiện lên đảo thành nhân vật. Trang này nói rõ hub nhận gì, giữ gì, ai thấy gì và giữ trong bao lâu. Mọi điều ở đây mô tả đúng việc mã nguồn của hub làm.

## 1. Hub lưu những gì

Trong database, với mỗi tài khoản, hub giữ:

- Tài khoản Google: mã tài khoản và địa chỉ email. Hub không giữ tên hay ảnh Google của bạn.
- Một bí mật ngẫu nhiên của tài khoản, đã mã hoá, dùng để tạo mật danh project (mục 4).
- Đảo của bạn: tên, màu, layout bạn đã xây (kèm bản trước đó và bản nháp đang sửa), đảo có đang riêng tư không, và số lần đổi tên trong ngày.
- Các máy đã ghép: tên của từng máy (hub đặt sẵn, bạn đổi được), hệ điều hành, phiên bản connector, các hãng agent máy đã gặp (ví dụ claude, codex), lúc ghép và lúc gửi gần nhất. Token của máy chỉ được lưu dưới dạng băm.
- Trong 10 phút một mã ghép còn hiệu lực: hệ điều hành, phiên bản bộ kết nối và địa chỉ IP của máy đang xin ghép, để trang duyệt cho bạn xem (bộ kết nối không gửi tên máy).
- Phiên đăng nhập: chỉ lưu bản băm của cookie, cùng lúc tạo và lúc dùng gần nhất.
- Địa chỉ IP lúc tạo tài khoản (với IPv6 là cả khối /64), để giới hạn số tài khoản mới mỗi ngày từ một nơi.
- Báo cáo bạn gửi về một đảo (lý do và ghi chú), các thông báo gửi cho bạn, và chỗ của bạn trong danh sách chờ nếu hub đã đầy.
- Nhật ký quản trị: việc của admin và các việc nhạy cảm (ghép máy, thu hồi máy, bật hay tắt riêng tư, gỡ đảo hay tài khoản, khoá tài khoản), ghi lúc nào, ai làm, làm với cái gì và địa chỉ IP.

Trạng thái của agent (đang nghĩ, đang dùng tool, đang chờ…) và mật danh project chỉ nằm trong bộ nhớ của hub khi máy bạn đang gửi; chúng không bao giờ được ghi vào database.

Chỉ trên hub giới hạn theo tên miền: Hub này chỉ nhận một số tên miền Google Workspace, nên hub giữ thêm refresh token Google của bạn (đã mã hoá) để mỗi giờ kiểm tra tài khoản vẫn thuộc tên miền đó. Khi tài khoản bị xoá hay bị khoá, hub trả token lại cho Google.

## 2. Dữ liệu rời máy của bạn

Connector trên máy bạn chỉ gửi lên hub một gói trạng thái (gói v1), dựng từ một danh sách trường cố định:

- Với mỗi agent (tối đa 32): một mã 16 ký tự băm từ phiên của agent, mã của agent cha nếu đó là agent con, trạng thái (khởi động, đang nghĩ, dùng tool, đang nói, chờ bạn, rảnh, xong, lỗi), loại tool (đọc, sửa, shell, tìm kiếm, web, MCP, agent con, khác), lý do chờ (xin phép, câu hỏi, chờ nhập) và mật danh project.
- Các hãng agent đang chạy (claude, codex, opencode, gemini, antigravity), số thứ tự của gói, phiên bản connector, và một mã ngẫu nhiên đổi mỗi lần connector khởi động.
- Lúc ghép máy: hệ điều hành và phiên bản connector. Connector không gửi hostname hay tên máy; hub tự đặt tên (ví dụ "Mac 1") và bạn đổi được.

Hub bỏ qua mọi trường khác. Như với mọi trang web, hub và Cloudflare thấy địa chỉ IP của máy khi nó kết nối.

## 3. Dữ liệu không bao giờ rời máy

Prompt của bạn, câu trả lời của agent, đầu vào và kết quả của tool, tên và đường dẫn file, tên project và repo, tên model, mã phiên, hostname và email trên máy bạn không bao giờ được gửi lên hub.

## 4. Mật danh project và giới hạn của nó

Để các agent của cùng một project đứng chung một khu trên đảo, connector băm tên repo (địa chỉ origin của git, nếu không có thì tên thư mục) bằng HMAC-SHA256 với bí mật của tài khoản bạn, rồi chỉ gửi 16 ký tự đầu. Người xem khác chỉ thấy chữ cái của khu (A, B, C…), không bao giờ thấy mật danh.
Giới hạn: bí mật đó do hub tạo và giữ (mã hoá bằng khoá của hub), và hub trao nó cho connector lúc ghép máy. Vì vậy ai nắm được máy chủ của hub, thấy được mật danh trong bộ nhớ và mở được bí mật bằng khoá của hub, có thể băm thử tên các repo công khai để đoán bạn đang làm project nào. Tên repo riêng tư hay hiếm gặp thì khó đoán hơn nhiều. Nếu cần kín tuyệt đối, hãy dùng chế độ Local: khi đó không có gì được gửi đi.

## 5. Ai thấy gì

- Mọi người đã đăng nhập vào hub: tên đảo của bạn, layout (cả chữ trên các biển), đảo có online không, bao nhiêu agent đang bận, và với từng agent: trạng thái, loại tool, agent cha và chữ cái của khu. Khi đảo đang riêng tư, họ chỉ thấy đảo đang riêng tư, không thấy agent nào.
- Chỉ bạn: email của bạn, các máy và thông tin của chúng, bản nháp layout và thông báo của bạn.
- Admin của hub (các email trong cấu hình của hub): email và đảo của mọi người, số máy, các báo cáo kèm ghi chú, và nhật ký quản trị kèm địa chỉ IP. Admin không thấy prompt hay project của ai, vì hub không có những thứ đó.
- Chủ một đảo bị báo cáo không được biết ai đã báo cáo.

Các trang của hub không có quảng cáo, không có công cụ phân tích hay theo dõi.

## 6. Giữ trong bao lâu

- Phiên đăng nhập hết hạn sau 30 ngày không dùng, và không quá 180 ngày kể từ lúc đăng nhập.
- Máy không gửi gì trong 60 ngày thì bị thu hồi; máy đã thu hồi bị xoá hẳn sau 30 ngày.
- Đảo không có máy nào gửi và chủ không ghé hub trong 60 ngày thì bị gỡ cùng cả tài khoản (gồm cả email). Đảo chưa từng ghép máy và chưa xây gì thì bị gỡ sau 14 ngày bạn không ghé. Trang của bạn báo trước 7 ngày.
- Địa chỉ IP lúc tạo tài khoản: 30 ngày. Nhật ký quản trị: 180 ngày, riêng địa chỉ IP trong đó: 30 ngày.
- Báo cáo đã xử lý: 180 ngày. Thông báo đã đọc: 30 ngày. Tên đảo vừa bị bỏ được giữ 7 ngày để không ai mạo danh.
- Bản sao database: hub giữ 48 bản sao mới nhất và xoá các bản cũ hơn mỗi khi tạo bản mới (mỗi giờ tạo một bản, thêm một bản sau mỗi việc kể ngay sau đây, nên thường là khoảng hai ngày); bản chụp trước mỗi lần cập nhật hub giữ tối đa 30 ngày, và bản sao lưu hằng đêm của máy chủ (chứa các bản sao này) giữ 14 ngày. Trong vòng một phút sau mỗi lần xoá tài khoản, gỡ đảo, thu hồi máy hay khoá tài khoản, hub xin tạo một bản sao mới.
- Nhật ký request của hub: mỗi dòng có thời điểm, phương thức, đường dẫn (không bao giờ có query), mã kết quả, thời gian xử lý, và một thẻ 12 ký tự băm từ địa chỉ IP bằng một khoá tạo mới mỗi lần hub khởi động và chỉ nằm trong bộ nhớ, nên không đọc lại được địa chỉ. Nhật ký xoay vòng theo dung lượng (3 file, mỗi file 10 MB).

Hub giới hạn theo tên miền Google Workspace: phiên đăng nhập hết hạn 7 ngày sau lúc đăng nhập (sau 24 giờ nếu Google không cấp refresh token).

## 7. Xoá tài khoản và bật riêng tư

- Xoá tài khoản: mở Đảo của tôi, chọn "Xoá tài khoản của tôi" rồi gõ tên đảo để xác nhận. Đảo, layout, máy, token, phiên, thông báo, các báo cáo bạn đã gửi và email của bạn bị xoá khỏi database ngay. Trong 7 ngày sau đó tài khoản Google ấy không đăng ký lại được; trong thời gian này hub chỉ giữ bản băm của mã tài khoản Google, không giữ email. Nhật ký quản trị vẫn giữ các dòng của bạn (chỉ có số hiệu tài khoản, không có email) tới khi hết hạn 180 ngày, và các bản sao database cũ hết hạn như ở mục 6.
- Bật riêng tư: chọn "Chuyển sang riêng tư" trên Đảo của tôi, hoặc chạy terrarium private on trên máy. Hub vẫn nhận gói để biết máy còn online nhưng bỏ hết agent, nên không ai thấy agent của bạn.
- Ngắt một máy: chọn "Thu hồi" bên cạnh máy đó trên Đảo của tôi, hoặc chạy terrarium disconnect trên chính máy đó.

## 8. Bên thứ ba

- Google, để đăng nhập. Hub đọc từ Google mã tài khoản, email và việc email đã được xác minh chưa; Google cũng gửi tên của bạn nhưng hub không lưu.
- Google Fonts: các trang tải phông chữ từ máy chủ của Google, nên trình duyệt của bạn kết nối tới Google khi mở trang.
- Cloudflare: mọi kết nối tới hub đi qua Cloudflare (mã hoá đường truyền, chống tấn công), nên Cloudflare thấy địa chỉ IP và các địa chỉ trang bạn mở.
- Open-Meteo: chỉ khi bạn bật thời tiết thật và nhập một thành phố, trình duyệt của bạn hỏi thẳng open-meteo.com; hub không thấy tên thành phố.

Hub chỉ xin Google các quyền đăng nhập openid, email và profile, và không đọc dữ liệu Google nào khác: không Gmail, Drive, danh bạ hay lịch của bạn. Những gì nhận từ Google chỉ dùng để đăng nhập cho bạn và xét xem hub có nhận tài khoản của bạn không; chúng không bao giờ bị bán, không dùng cho quảng cáo và không dùng để huấn luyện mô hình AI. Việc AI Terrarium sử dụng và chuyển giao thông tin nhận từ các API của Google tuân thủ Google API Services User Data Policy, kể cả các yêu cầu Limited Use. Bạn có thể gỡ quyền truy cập của hub vào tài khoản Google bất cứ lúc nào tại myaccount.google.com/permissions.

- [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy)
- [myaccount.google.com/permissions](https://myaccount.google.com/permissions)

## 9. Cookie và bộ nhớ trình duyệt

Hub chỉ đặt cookie của chính nó, không có cookie quảng cáo hay theo dõi:

- tr_sess: phiên đăng nhập của bạn (script không đọc được).
- tr_login, tr_next, tr_consent: chỉ trong lúc đăng nhập bằng Google, sống 10 phút.
- tr_flash: một thông báo ngắn sau khi bạn gửi một biểu mẫu, sống 60 giây.
- tr_lang: ngôn ngữ bạn chọn, sống 1 năm.

Trang thế giới còn lưu vài cài đặt (ngôn ngữ, thời tiết, hướng dẫn đã đóng…) trong bộ nhớ của trình duyệt; chúng không được gửi lên hub.

## 10. Liên hệ

Câu hỏi về dữ liệu của bạn hay về các trang này, hãy viết cho người vận hành hub: `HUB_CONTACT_EMAIL`.

Khi chưa đặt `HUB_CONTACT_EMAIL`: Câu hỏi về dữ liệu của bạn hay về các trang này, hãy mở một issue trên trang GitHub của dự án. Đừng ghi email hay dữ liệu cá nhân vào đó; muốn xoá dữ liệu, hãy tự xoá tài khoản như mục 7 của chính sách riêng tư. <https://github.com/luanle912/ai-terrarium/issues>
