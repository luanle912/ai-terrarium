# Thiết kế bộ Asset nâng cao UI (`nightstand`, `rug-small`, `sideboard`, `room-divider`, `wall-shelf`, `ceiling-fan`, `fence`)

Ngày: 2026-12-06 · Nhánh: `claude/hub-gd6` · Trạng thái: Triển khai

## 1. Mục tiêu

Bổ sung 7 asset trang trí & phân khu giúp phòng ngủ, studio, hành lang và sân vườn của đảo `xs` / `s` / `m` / `l` có chiều sâu thị giác và ấm cúng hơn:

| ID (`/assets`) | Catalog ID | Nhóm | Loại / Hướng | Kích thước logic | Trục biến thể | `uses` |
|---|---|---|---|---|---|---|
| `office.nightstand` | `nightstand` | `office` | Sàn, `rot: 2` (`front`/`side`) | `0.6 × 0.55` ô, `z: 0..20` | `direction` | `light` |
| `office.rug-small` | `rug.small` | `office` | Sàn `flat`, `rot: 1` | `2.0 × 2.0` ô, `z: 0..0.3` | — | — |
| `office.sideboard` | `sideboard` | `office` | Sàn, `rot: 2` (`front`/`side`) | `1.75 × 0.52` ô, `z: 0..23` | `direction` | — |
| `office.room-divider` | `room-divider` | `office` | Sàn, `rot: 2` (`front`/`side`) | `1.8 × 0.22` ô, `z: 0..40` | `direction` | — |
| `office.wall-shelf` | `wall-shelf` | `office` | Treo tường `mount`, 2 hướng (`back`/`left`) | `1.2 × 0.28` ô, `z: 34..46` | `wall` | — |
| `office.ceiling-fan` | `ceiling-fan` | `office` | Trần `ceiling`, `rot: 1` | `1.0 × 1.0` ô, `z: 42..52` | `power` (`on`/`off`) | — |
| `office.fence` | `fence` | `office` (ground `grass`) | Cỏ, `rot: 2` (`front`/`side`) | `1.0 × 0.18` ô, `z: 0..14` | `direction` | — |

## 2. Chi tiết thiết kế từng món

1. **Tab đầu giường + Đèn ngủ (`nightstand`):**
   - Tủ gỗ ấm `0.6 × 0.55` ô, 4 chân ngắn (`z: 0..2`), thân tủ (`z: 2..11`) với 2 ngăn kéo có núm đồng.
   - Đèn ngủ đặt trên mặt tủ (`z: 11..20`): chân gốm nhỏ + chụp vải kem; khi `night` (`df < 0.5`), phát vầng sáng vàng ấm `#ffd166` xuống mặt tủ.
2. **Thảm nhỏ (`rugSmall`):**
   - `2 × 2` ô đặt phẳng (`layer: 'flat', block: 'none'`), nền kem `#e8d9bf` viền đất nung `#c46a48` và hoạ tiết thoi xanh `#2f5f73` ở tâm, tua rua hai đầu.
3. **Kệ tủ thấp (`sideboard`):**
   - Tủ dài `1.75 × 0.52` ô (`z: 0..17`), 4 chân gỗ tối, 3 cánh/ngăn kéo phía trước với tay nắm đồng.
   - Trên mặt tủ đặt 1 chậu cây nhỏ + chồng 2 quyển sách + bình gốm trang trí (`z: 17..23`).
4. **Bình phong gỗ (`roomDivider`):**
   - 3 tấm bình phong gập nhẹ (`1.8 × 0.22` ô, `z: 0..40`) khung gỗ óc chó `#7a4f2f` với các nan dọc màu gỗ sáng `#c79a6b` và giấy shoji `#f3efe6` mờ bên trong.
5. **Kệ treo tường (`wallShelf`):**
   - Khối kệ gỗ 2.5D nổi ra khỏi tường (`1.2 × 0.28` ô, `z: 38..40`) kèm 2 giá đỡ chữ L bên dưới, trên kệ đặt 3 cuốn sách nhiều màu và 1 chậu cây lá rủ xanh (`z: 34..46`).
6. **Quạt trần (`ceilingFan`):**
   - `layer: 'ceiling', block: 'none'`, ty treo từ trên xuống (`z: 42..52`), bầu động cơ đồng/xám và 4 cánh gỗ sải rộng quay theo `t` khi `power === 'on'`.
7. **Hàng rào gỗ (`fence`):**
   - Đặt trên cỏ (`ground: 'grass'`), 2 trụ đứng (`z: 0..14`) + 2 thanh ngang (`z: 4.5..6.5` và `z: 10..12`) + 3 nan dọc màu gỗ kem ấm `#e6d8c3` / `#c79a6b`.

## 3. Tích hợp vào Đảo `xs` và `s`

- Tận dụng `floor.word` sẵn có (`STUDIO` cho `xs`, `OFFICE` / `LOUNGE` cho `s`) + bổ sung `nightstand`, `rug.small`, `sideboard`, `room-divider`, `wall-shelf`, `ceiling-fan`, `fence` vào `web/layout-default-sizes.js` để làm nổi bật rõ không gian.
