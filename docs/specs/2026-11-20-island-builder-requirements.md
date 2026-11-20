# Xây Đảo (island builder) — yêu cầu đã chốt với PO

Ngày 20/11/2026. Đây là bản ghi các quyết định của PO sau ba vòng hỏi đáp. Spec kiến trúc và các plan phải
thoả mọi dòng ở đây; chỗ nào PO chưa nói thì ghi rõ là "đề xuất".

## 1. Mục tiêu

Biến đảo từ một cảnh cố định thành nơi mỗi người tự xây đảo của mình theo lưới ô vuông, kiểu Habbo: chọn cỡ
đảo, lát sàn, xây tường, bày bàn ghế, cây cối, cảnh lớn, bật tắt con vật. Agent sống và làm việc đúng trong
không gian đó.

- Hiện tại chỉ chủ đảo thấy (trang local và hình nền macOS). Về sau hub hiện đảo của mọi người: layout phải
  là dữ liệu gửi đi được, nhưng giai đoạn này **không** gửi lên hub.
- Người chơi nhanh: khoảng 15 phút cho một văn phòng cơ bản. Người tỉ mỉ: 1–2 giờ.
- Ưu tiên số một: **hiệu năng**. Layout mặc định không chậm hơn hôm nay quá 10%; đảo nặng nhất (400 món, 32
  bàn, đảo lớn) vẫn giữ 60 khung hình mỗi giây trên máy của PO.
- Chỉ web trên máy tính. Không điện thoại, không cảm ứng.

## 2. Đảo

- Ba cỡ: nhỏ, vừa, lớn. Chỉ khác kích thước; hình lục giác như hiện nay. Vừa = đảo hiện tại (đề xuất: nhỏ
  khoảng 60% diện tích, lớn khoảng 160%).
- Mặc định là đúng đảo hôm nay (cỡ vừa, văn phòng, cây, hồ, núi…), nhìn giống hệt.
- Trong chế độ Xây dựng có lựa chọn đổi cỡ đảo, kèm cảnh báo: **đổi cỡ xoá toàn bộ vật thể**.
- Không vẽ địa hình (không đào hồ, không mở rộng mép đảo).
- Hồ, núi, thác là **vật thể lớn đặt được**, chiếm nhiều ô; đủ chỗ thì đặt, đè thì báo đỏ. Hồ 2 cỡ, núi 2 cỡ.
  Thác là món riêng, chỉ đặt sát mép đảo. Hồ có tuỳ chọn bật tắt: vịt, cá, bèo, sen. Đình nghỉ, ghế câu cá là
  món riêng đặt trên hoặc sát hồ. Không có hồ thì agent không có hoạt động tắm, câu cá.
- Đảo lớn: kéo để xem phải mượt (kéo tới hết mép đảo, tự trượt khi kéo món sát mép màn hình, phím mũi tên
  hoặc WASD). Hình nền tự thu nhỏ cho vừa cả đảo.

## 3. Văn phòng và nhà

- Người dùng **kéo thả để lát một vùng sàn** (gạch nền), sau đó xây tường, đặt decor, bàn ghế, khu làm việc.
- Nhiều toà tuỳ ý ("xây 4 căn 4 góc cũng được"), miễn đúng luật.
- Sàn: nhiều kiểu (đề xuất 6: gỗ sáng, gỗ tối, gạch, thảm xám, thảm xanh, bê tông). Chỉ lát trên đất trống,
  cách mép đảo và mép nước 1 ô.
- Lối đi ngoài trời: người dùng tự kẻ như sàn; agent đi trên lối nhanh hơn trên cỏ.
- Nền nâng và bậc thang: bậc thang là món người dùng đặt ở mép sàn; toà có nền nâng phải có ít nhất một bậc
  thang, thiếu thì báo đỏ và không cho bấm Xong.
- Tường không bắt buộc. Người dùng xây tường ở bất kỳ cạnh nào; **tường cao che đồ phía sau là chấp nhận
  được**. Có nút "Ẩn tường" trong editor. Vách ngăn là một loại tường thấp. Tường có vài kiểu (đề xuất 4: sơn
  trắng, gạch, gỗ, kính).
- Phòng kín tường phải có ít nhất một cửa; cho nhiều cửa; agent đi cửa gần nhất.
- Cửa sổ, đồng hồ, kệ, bảng usage, tranh: gắn lên tường theo luật ô.
- Pantry: người dùng tự bày từng món (tủ lạnh, máy cà phê, sofa…). Toilet: một khối nguyên. Góc hút thuốc,
  chuồng chó, nhà thờ: khối nguyên dời được. Nhà thờ là asset thường (không phải đồ event); event chỉ trang
  trí thêm cho nó, như với cây.

## 4. Vật thể và thao tác

- Kiểu Habbo: vật thể tính theo ô, không đặt lệch nửa ô.
- Thêm, xoá, di chuyển, lật hướng (2 hướng bằng lật gương; cây, đá, đèn không xoay), nhân bản, chọn nhiều
  (Shift hoặc kéo khung), undo/redo. **Không** copy cả vùng. **Không** quét để đặt hàng loạt, trừ sàn (và
  tường, đề xuất) kéo thả theo vùng hoặc theo cạnh.
- Đồ nhỏ (decor, máy cà phê…) đặt được **lên** bàn pantry, bàn ăn, quầy, kệ. Một tầng, không chồng thêm.
- Mỗi món có loại nền được phép: chỉ sàn, chỉ cỏ, hoặc cả hai. Cây lớn chỉ trên cỏ; chậu cây cả hai; bàn ghế
  cả hai (văn phòng ngoài trời).
- Bàn + ghế + thiết bị là **một khối** đi chung.
- Mỗi món có kiểu và 2–4 màu (đề xuất), chọn trong kho hoặc bảng thuộc tính.
- Vật thể động (chó, gấu, chim…) chỉ bật/tắt theo loài, có giới hạn. Chó không cần chuồng: không có chuồng
  thì ngủ và chơi ngoài trời.
- Mọi thứ có giới hạn chống spam (đề xuất): tổng 400 món; bàn 32; cây và chậu 120; đèn 20; hồ 3; núi 2; thác
  2; toilet 1; góc hút thuốc 1; nhà thờ 1; chuồng chó 3; chó 3; gấu 2; chim 1 đàn.
- Đặt đồ chắn lối tới bàn, cửa, toilet: **chặn**, hiện một dòng lý do. Decor không ai tới được: chỉ nhắc.
- Phím tắt: R lật, Delete xoá, Ctrl/Cmd+Z và Shift+Ctrl/Cmd+Z, Ctrl/Cmd+D nhân bản, Esc bỏ chọn.
- Ô hợp lệ xanh, không hợp lệ đỏ kèm lý do. Có nút xem nhanh ngày/đêm, bật tắt lưới, ẩn tường, zoom sẵn có.

## 5. Chế độ Xây dựng

- Vào bằng nút "Xây dựng" trên thanh trên cùng: hiện lưới, kho đồ bên trái, thanh công cụ, bảng thuộc tính.
- Khi đang bày, **cả đảo tạm dừng** (agent đứng yên, mờ đi).
- Nháp tự lưu trong lúc bày. "Xong" áp vào đảo thật và hình nền; "Huỷ" bỏ thay đổi của lượt đó.
- Một layout duy nhất. Không chia sẻ, không xuất nhập file, không mẫu sẵn.
- "Về mặc định" (đảo hôm nay) và "Xoá trắng" (giữ cỡ đảo, xoá hết), đều có cảnh báo.
- Layout lưu trên server (một file), mọi trình duyệt và hình nền cùng thấy. File hỏng hoặc bản cũ: giữ bản
  sao lưu, về mặc định, báo người dùng. Mỗi lần Xong giữ bản trước đó.
- Hình nền macOS chỉ hiện kết quả, không chỉnh.

## 6. Agent

- Chỗ ngồi đi theo bàn. Bàn đã có chủ giữ nguyên khi layout đổi, trừ khi bàn bị xoá. Agent con ngồi gần cha.
- **Khu**: vùng sàn được tường hoặc vách bao kín tự thành khu. Khu có bàn thì gán được **project** (thư mục
  session đang làm); session của project đó ngồi bàn trống trong khu; khu hết bàn hoặc project chưa gán thì
  ngồi ngẫu nhiên. Chỉ khu làm việc có biển tên, ghi **tên project**; khu khác không có tên.
- Hết bàn (hoặc đảo không có bàn): agent **đứng làm việc** thành nhóm, như đang đứng nói chuyện.
- Lúc rảnh: hoạt động theo đồ có trên đảo (máy cà phê, sofa, máy game, ghế đá, góc hút thuốc, toilet, hồ…),
  mỗi món có số người dùng cùng lúc.
- Xuất hiện: 5–6 kiểu, giống tinh thần các kiểu rời đảo. 1–2 kiểu nghiêm túc (đi bộ lên bậc thang vào cửa;
  thuyền mây đậu mép đảo), còn lại sáng tạo (nhảy dù, khinh khí cầu, tia dịch chuyển, chim lớn thả). Chọn
  trong Settings, có "ngẫu nhiên".

## 7. Event và mùa

- Layout ban đầu không có đồ event. Khi event tới, đồ event **xuất hiện trong kho**; người dùng tự thêm.
  Game không tự đặt. Có thông báo nhỏ "Có đồ mới trong kho".
- Hết event: đồ event đã đặt ẩn đi, giữ chỗ, hiện lại mùa sau.
- Đồ thường vẫn đổi dáng theo event và mùa qua hệ label/theme sẵn có. Ai không thích thì tắt event trong
  Settings.

## 8. Thứ tự làm

PO yêu cầu **phát triển kho asset trước**. Lộ trình đề xuất: GĐ0 kho đồ → GĐ1 layout là dữ liệu (cảnh hôm nay
thành layout mặc định, giống từng pixel) → GĐ2 bày đồ → GĐ3 xây văn phòng (sàn, tường, khu) → GĐ4 đảo 3 cỡ và
cảnh lớn → GĐ5 agent trong đảo mới (kiểu xuất hiện, đứng làm việc, hoạt động theo đồ). Hub: sau.

## 9. Ngoài phạm vi

Điện thoại; vẽ địa hình; nhiều layout, mẫu, chia sẻ, xuất nhập; copy vùng; xoay 4 hướng; nhiều tầng; chỉnh
trên hình nền; hub.
