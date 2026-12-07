# Thiết kế bộ asset mới: Giường, Tủ quần áo, Máy lạnh, Quạt đứng & Tranh treo tường

Ngày: 2026-12-06 · Người đặt hàng: anh PO · Trạng thái: Chờ duyệt mẫu (Draft)

## 1. Mục tiêu

Bổ sung 6 món nội thất/trang trí mới vào hệ thống vẽ thủ tục (`web/decor-kit.js`, `OfficeDecor.ITEMS`) và danh mục `/assets` (`web/assets-cat-office.js`), giữ đúng tỉ lệ isometric (`P(x, y, z) = [ox + (x - y) * 16, oy + (x + y) * 8 - z]`), bảng màu ấm áp và độ sắc nét pixel của `ai-terrarium`.

Đợt này đăng ký vào `OfficeDecor.ITEMS` + `catalogueOnly: true` (giống `bookshelf`, `sofa`, `walldecor`, `rug` hiện có trong `/assets`) để xem, kiểm tra đủ các biến thể/trạng thái trên `/assets` trước khi bố trí vào phòng ở bước sau.

## 2. Danh sách & Quy cách từng asset

| ID (`/assets`) | Key (`OfficeDecor`) | Tên (VI / EN) | Loại vẽ | Kích thước logic | Trục biến thể (`axes`) | `uses` |
|---|---|---|---|---|---|---|
| `office.bed-single` | `bedSingle` | Giường đơn / Single bed | Isometric `kit` (`decor-furniture.js`) | `1.15 × 2.1` ô, `z: 0..22` | `tone`: `sage` / `terracotta` / `navy` | — |
| `office.bed-bunk` | `bedBunk` | Giường 2 tầng / Bunk bed | Isometric `kit` (`decor-furniture.js`) | `1.15 × 2.15` ô, `z: 0..54` | — | — |
| `office.wardrobe` | `wardrobe` | Tủ quần áo / Wardrobe | Isometric `kit` (`decor-furniture.js`) | `1.3 × 0.65` ô, `z: 0..52` | `door`: `closed` / `open` | — |
| `office.aircon` | `aircon` | Máy lạnh / Air conditioner | Isometric 2.5D `kit` (`decor-furniture.js`) | `1.35 × 0.38` ô, `z: 44..54` | `power`: `on` / `off` | `light` |
| `office.standing-fan` | `standingFan` | Quạt đứng / Standing fan | Isometric `kit` + lồng nan (`decor-furniture.js`) | `0.65 × 0.65` ô, `z: 0..42` | `power`: `on` / `off` | — |
| `office.painting` | `painting` | Tranh treo tường / Wall painting | Wall `mount(..., 'back')` (`decor-wall.js`) | `24 × 22` px | `style`: 6 kiểu (`sunset`, `starry`, `geometric`, `botanical`, `wave`, `cat`) | — |

## 3. Chi tiết thiết kế hình ảnh

### 3.1. Giường đơn (`bedSingle`)
- **Khung & chân:** 4 chân gỗ tối (`#5c3a22`, `z: 0..4`), khung giường gỗ ấm (`#a86b45` / `#8a5a30`, `z: 4..7.5`).
- **Đầu giường & đuôi giường:** Đầu giường cao (`y: 0..0.14`, `z: 7.5..22`) có rãnh gỗ ngang; đuôi giường thấp (`y: 1.98..2.1`, `z: 7.5..11`).
- **Nệm & gối:** Nệm kem (`#f3efe6`, `z: 7.5..11.5`), gối trắng (`#ffffff` có nếp gấp, `z: 11.5..14`).
- **Chăn:** Phủ 65% phía dưới giường (`z: 11.5..12.8`) với nếp gấp mép trên; 3 bảng màu (`sage` `#4f8f7a`, `terracotta` `#d97757`, `navy` `#486591`).

### 3.2. Giường 2 tầng (`bedBunk`)
- **4 trụ đứng:** Cao suốt từ sàn lên đỉnh (`z: 0..54`), khung gỗ sồi (`#9c7148`).
- **Tầng dưới (`z: 5..12.5`):** Nệm kem, gối trắng, chăn xanh lam (`#4f86c6`).
- **Tầng trên (`z: 30..37.5`):** Nệm kem, gối trắng, chăn cam đất (`#e07a5f`), kèm **thanh chắn an toàn** phía trước (`z: 37.5..44`).
- **Thang leo:** Gắn ở cạnh trước-trái (`x: 0.08..0.38`, `y: 2.12`), 2 thanh đứng + 4 bậc ngang (`z: 8, 16, 24, 32`).

### 3.3. Tủ quần áo (`wardrobe`)
- **Thân tủ:** Gỗ óc chó/sồi (`#8a5a3a`, viền `#5c3a22`), 4 chân ngắn (`z: 0..2`), phào nóc (`z: 50..52`).
- **Ngăn kéo đáy (`z: 3..11`):** 1 ngăn kéo rộng với 2 núm đồng (`#ffd166`).
- **2 cánh cửa (`z: 12..49`):**
  - `closed`: 2 cánh khép kín có đường khe giữa, ô pano nổi và tay nắm đồng dọc.
  - `open`: Cánh trái mở hé ra ngoài, lộ khoang tủ tối bên trong có thanh treo và 3 áo nhiều màu (`#e5484d`, `#3e8ed0`, `#f3efe6`) + chồng đồ gấp trên kệ trên.

### 3.4. Máy lạnh (`aircon`) — khối 2.5D
- **Thân máy (khối hộp 2.5D gắn tường `back`):** Vẽ bằng `box(0.1, 0, 1.35, 0.36, 44, 54)` nhô hẳn ra khỏi tường, vỏ trắng ngà (`#f4f6f9`), mặt dưới & hông đổ bóng xám mát (`#d5dde8` / `#bcc6d6`), đường rãnh mặt trước tạo khối bo.
- **Trạng thái `on`:** Cửa gió dưới (`y = 0.36`, `z: 44.5..46`) mở hở tối màu kèm thanh đảo gió nghiêng; đèn LED xanh lá (`#50fa7b`) + số `24` màu xanh băng (`#7ef9ff` ban đêm / `#3a6ea5` ban ngày) và luồng khí mát (`#9fd3ff`) trôi nhẹ theo `t` (`tags: ['animated', 'state']`).
- **Trạng thái `off`:** Cửa gió đóng kín, đèn chờ đỏ mờ (`#e5484d`).

### 3.5. Quạt đứng (`standingFan`) — kiểu thập niên 2000
- **Đế & nút bấm cơ:** Đế nhựa bản dày kiểu quạt 2000s (`0.56 × 0.56` ô, `z: 0..3.5`, màu trắng ngà/xám `#dfe4ec`), nổi lên **4 nút bấm cơ học** (1 nút đỏ tắt + 3 nút xanh/trắng số 1-2-3).
- **Thân & cổ:** Trụ nhựa trắng ngà (`z: 3.5..28`) kèm khớp cổ gù xám đậm (`#4a5066`) và bầu mô-tơ phía sau (`box`/`ell`).
- **Lồng & cánh quạt (góc nghiêng isometric):** Lồng sắt nan tia + vòng đồng tâm đặt lệch góc 2.5D (`rx = 8, ry = 9.5`, hơi chếch theo hướng nhìn), **3 cánh bản to hơi bầu màu xanh dương (`#3e8ed0`)** đặc trưng quạt 2000s, chụp tâm trắng.
- **Chuyển động (`on`):** Cánh quay liên tục theo `t` và đầu quạt lắc qua lại rõ (`Math.sin(t * 1.4) * 3.5`). Khi `off`, đứng yên.

### 3.6. Tranh treo tường (`painting`)
Khung gỗ tối/vàng (`24 × 22` px) treo tường `back` qua `mount(..., 'back', ...)`, gồm 6 kiểu:
1. `sunset` — **Hoàng hôn trên núi**: Trời cam-vàng, mặt trời lặn, dãy núi tím nhiều lớp và bóng nước.
2. `starry` — **Đêm đầy sao**: Nền xanh coban đậm, xoáy sao vàng kem, trăng lưỡi liềm và dáng cây tối.
3. `geometric` — **Hình học tối giản**: Nền kem, hình tròn cam đất, tam giác xanh navy và thanh vàng mù tạt.
4. `botanical` — **Lá xanh nhiệt đới**: Nền vải lanh ấm, chậu gốm nhỏ và tán lá xanh ngọc lục bảo.
5. `wave` — **Sóng biển**: Trời nhạt, ngọn sóng xanh Phổ cuộn trào với bọt trắng.
6. `cat` — **Mèo Terrarium**: Nền pastel ấm, dáng mèo pixel ngồi với mắt hổ phách và vòng cổ đỏ.

## 4. Ràng buộc kỹ thuật & Kiểm thử

- Tuân thủ giới hạn ≤ 700 dòng/file và ≤ 120 ký tự/dòng (`tests/web-style.test.mjs`).
- Không cấp phát object mới mỗi khung hình khi vẽ (dùng lại options object như `DESK_O`, `PO`).
- Cập nhật đủ 7 ngôn ngữ trong `web/i18n/{vi,en,ja,ko,zh,es,th}.js` (`tests/i18n.test.mjs`).
- `tests/assets-registry.test.mjs` tự động kiểm tra mọi key trong `OfficeDecor.ITEMS` và mọi trục biến thể đều vẽ được trên `recordingCtx`.
