# Thiết kế Default Island cho Tiny (`xs`) & Small (`s`)

Ngày: 2026-12-06 · Nhánh: `claude/hub-gd6` · Trạng thái: Chờ duyệt mẫu (Draft)

## 1. Mục tiêu

Bổ sung 2 layout mặc định cho kích thước đảo **Tiny (`xs`)** và **Small (`s`)** (bên cạnh đảo **Medium (`m`)** hiện có), tuân thủ:
- Vẫn là **không gian làm việc cho các agent** (đủ bàn làm việc, bảng usage, cửa ra vào, đường đi thông suốt), đồng thời tận dụng các asset mới (`bed.single`, `bed.bunk`, `wardrobe`, `aircon`, `standing-fan`, `painting`) để tạo cảm giác **văn phòng kết hợp nhà ở / phòng nghỉ** ấm cúng.
- Tuân thủ toàn bộ giới hạn `Catalog.SIZE_LIMITS` và quy tắc `LayoutRules` (`fit.island`, `fit.frame`, `fit.ground`, `fit.overlap`, `reach.cut`).

## 2. Phương án 1 — Tiny (`xs`): "Cozy Dev Studio" (Nhà kiêm Văn phòng nhỏ)

- **Nền đảo:** `23 × 23` (`x: 7..29, y: -5..17`, 476 ô).
- **Khối nhà (`12 × 9` ô, `x: 11..22, y: 1..9`):**
  - **Khu làm việc (`x: 11..17`, sàn `wood-light`):**
    - 4 bàn làm việc (`desk`) + 2 đèn bàn (`lamp.desk`) + 2 chậu cây (`pot`) + 1 kệ sách (`bookshelf.one`).
    - Tường sau: cửa sổ (`wall.window`), máy lạnh (`aircon`).
    - Tường trái: bảng usage (`usage-board`), cửa ra vào (`door.exit`), đồng hồ (`clock`).
  - **Góc nghỉ ngơi (`x: 18..22, y: 1..4`, sàn `carpet-grey`, ngăn vách kính):**
    - 1 giường đơn (`bed.single`), 1 tủ quần áo (`wardrobe`), 1 quạt đứng (`standing-fan`), 1 tranh (`painting`).
  - **Pantry mini (`x: 18..22, y: 5..9`, sàn `tile`):**
    - Tủ lạnh (`pantry.fridge`), tủ bếp + máy espresso (`pantry.cabinet`, `pantry.espresso`), ghế bành (`pantry.armchair`).
  - **Lối ra vào:** 2 cầu thang (`stairs`) ở cửa trái `(10, 5)` và phía nam `(17, 10)`.
- **Ngoài trời:** 1 hồ nhỏ (`scenery.lake.s`), 1 chuồng chó (`block.kennel`), 1 ghế đá (`bench`), đèn sân (`lamp`), đường sỏi (`trail`), cây xanh, bụi cây, đá và hoa.
- **Ngân sách (`xs`):** 4/8 bàn · ~34/100 tổng item · 3/5 đèn · 1/1 hồ.

## 3. Phương án 2 — Small (`s`): "Boutique Agency + Nap Room" (Văn phòng nhỏ đủ tiện nghi)

- **Nền đảo:** `33 × 33` (`x: 2..34, y: -10..22`, 968 ô).
- **Khối nhà (`18 × 12` ô, `x: 8..25, y: 0..11`):**
  - **Khu làm việc 2 Zone (`x: 8..18, y: 0..11`, sàn `wood-light`):**
    - 8 bàn làm việc (`desk`) chia 2 zone (4+4), ngăn vách kính (`partition`), 4 đèn bàn, chậu cây, bảng usage, đồng hồ, máy lạnh (`aircon`), 2 cửa sổ rộng (`wall.window-wide`).
  - **Phòng nghỉ trưa (`x: 19..25, y: 0..4`, sàn `carpet-blue`):**
    - 2 giường 2 tầng (`bed.bunk`), 1 tủ quần áo (`wardrobe`), 1 quạt đứng (`standing-fan`), 1 máy lạnh (`aircon`), 2 tranh treo tường (`painting`).
  - **Pantry & Lounge (`x: 19..25, y: 5..11`, sàn `tile` + `wood-dark`):**
    - Quầy bếp (`pantry.fridge`, `pantry.cabinet`, `pantry.espresso`, `pantry.sink`, `pantry.microwave`, `pantry.drinkfridge`).
    - Góc thư giãn (`pantry.sofa`, `pantry.coffeetable`, `pantry.arcade`, `pantry.floorlamp`).
- **Ngoài trời:** Nhà vệ sinh (`block.restroom`), góc hút thuốc (`block.smoking`), 2 chuồng chó (`block.kennel`), 1 núi nhỏ (`scenery.mountain.s`), 1 hồ nhỏ (`scenery.lake.s`), ghế đá, đèn sân, đường dạo và cây hoa.
- **Ngân sách (`s`):** 8/16 bàn · ~68/200 tổng item · 6/10 đèn · 1/2 hồ · 1/1 núi.
