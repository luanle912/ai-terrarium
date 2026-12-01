# Bảng Build, phương án B: thanh công cụ dọc và danh mục dọc

Ngày 25/11/2026. PO: Kiet, chọn "theo đề xuất Phương án B". Trang phương án và wireframe:
https://claude.ai/artifact/Gzubg3TyA3jhLxBKcEFEzW

## 1. Vì sao

Bảng Build hiện là một cột duy nhất. Từ trên xuống có: đầu, 7 công cụ ở 2 hàng, tuỳ chọn công cụ (có "Hide walls" lẫn vào),
dòng trạng thái và bộ đếm, kho đồ với 7 tab xuống 3 dòng, rồi 3 phần gấp (View, Animals, Island). Kiet: "anh thao tác
rất khó xài". Trang phương án liệt kê 7 vấn đề, gồm 3 nhóm:

- **Không có vùng nào cố định**, nên nút chạy chỗ.
- **Kho đồ là phần dùng nhiều nhất nhưng ít chỗ nhất**, chỉ còn 1 hàng thẻ.
- **Cách xoá đường và hoa bị giấu** (nút Erase riêng). Kiet đã tưởng đường lát đá là ô gạch và không xoá được.

## 2. Mục tiêu, không làm, phản mục tiêu

**Mục tiêu**
- Đầu panel, thanh công cụ và chân panel đứng yên. Chỉ phần giữa đổi theo việc đang làm và cuộn khi cần.
- Kho đồ thấy được ít nhất 4 hàng × 3 thẻ ở cỡ 1 (A−/A+ mặc định), trên màn hình cao 800px.
- Mọi việc đang làm được hôm nay vẫn làm được, với chuột, bàn phím và cảm ứng.

**Không làm**
- Không đổi cách đặt món hay luật đảo (LayoutRules).
- Không đổi cách vẽ đảo.
- Không đổi màu và chữ của app.

**Phản mục tiêu (làm thì hỏng)**
- Panel rộng hơn và che đảo nhiều hơn hiện nay khi mở đủ. Trần là 340px + thanh dọc 44px, ở cỡ 1.
- Một thao tác hiện có bị mất, hoặc phải bấm thêm bước mới làm được.
- Render lại mỗi khung hình. Panel chỉ render khi thứ nó hiện thay đổi, như hiện nay.

## 3. Phương án đã cân nhắc

Có 3 hướng, xem trang phương án:
- **A · Ba vùng cố định:** vẫn một cột. Sửa ít nhất, nhưng tab vẫn ngang và kho đồ được ít chỗ hơn.
- **B · Thanh công cụ dọc và danh mục dọc:** Kiet chọn.
- **C · Dock dưới đáy:** đảo được nhiều chỗ nhất, nhưng kho đồ chỉ còn 1 hàng thẻ và không có chỗ hợp lý cho thuộc tính món
  đang chọn. Viết lại nhiều nhất.

Bốn điểm chốt theo đề xuất:
- (a) Công cụ chỉ hiện biểu tượng, kèm tooltip và phím tắt. Hiện thêm tên nhỏ khi màn hình cảm ứng, hoặc khi cỡ chữ (A+) ≥ 1.3.
- (b) Panel giữ bên phải.
- (c) Phần Đảo (cỡ đảo, động vật, khôi phục, về mặc định, xoá hết) thành trang riêng.
- (d) Hiển thị (ẩn tường, lưới, Auto/Ngày/Đêm) thành trang riêng.

## 4. Thiết kế

### 4.1 Khung

Panel nằm bên phải sân khấu, có 3 vùng cố định và 1 vùng giữa. **Panel luôn cao bằng sân khấu** (trừ lề 10px trên và
dưới), dù đang dùng công cụ nào hay phần giữa có ít nội dung (PO 01/12, thay cho cách cũ: panel kết thúc ngay dưới nội
dung ngắn). Đầu và chân luôn ghim ở trên cùng và dưới cùng; phần giữa lấp chỗ còn lại, nội dung bắt đầu từ trên, chỗ
trống dồn xuống dưới, và cuộn bên trong khi không đủ chỗ. Khi thu gọn, thanh dọc cũng cao hết sân khấu.

- **Đầu** (cố định): "Build", ↶ Undo, ↷ Redo, Cancel, Done (màu nhấn), A−, A+, ?, ». Nếu không đủ chỗ thì A−, A+, ? vào menu ⋮. Đầu
  panel chỉ được một hàng.
- **Thanh công cụ** (cố định, dọc, ở mép trái panel, rộng 44px): 7 công cụ gồm Pan, Select, Floor, Path, Flowers, Wall,
  Zone. Sau một khoảng trống là hai nút trang: 👁 Hiển thị và 🏝 Đảo. Nút đang chọn có viền vàng. Mỗi nút có tooltip (tên
  công cụ kèm phím tắt) và `aria-label`, và có thể nhận focus bằng Tab.
- **Giữa** (đổi theo việc đang làm, cuộn khi cần). Phía trên có một dòng gợi ý có độ cao cố định, đúng một dòng, phần dư thành
  "…" và hiện đủ trong tooltip.
- **Chân** (cố định, một hàng, cao không quá 2 dòng chữ):
  - trạng thái nháp, gồm ✓ đã lưu, đang lưu và lỗi lưu;
  - tổng món so với trần;
  - một bộ đếm theo trang đang mở, ví dụ Bàn 1/8 khi đang ở kho đồ Office;
  - "N vấn đề", có màu theo mức chặn Done. Bấm vào thì mở danh sách vấn đề ở phần giữa (danh sách chọn món như hiện nay).
  - Dòng trạng thái tạm thời (đỏ khi bị từ chối, cam khi cần sửa) hiện ở chân panel, thay chỗ bộ đếm trong vài giây.

### 4.2 Phần giữa theo trạng thái

| Trạng thái | Phần giữa |
|---|---|
| Select, không chọn gì (mặc định) | Kho đồ: cột danh mục dọc (tên đầy đủ, xuống dòng trong cột nếu dài; Event có dấu • khi có món mới), ô tìm, lưới thẻ 3 cột |
| Place (bấm một thẻ) | Như trên, thẻ đang đặt có viền vàng; hết lượt thì về Select (như hiện nay) |
| Đang chọn món | Thuộc tính (EditProps hiện nay). Trên cùng có nút "← Kho đồ" (Esc cũng bỏ chọn). Xoá và Nhân bản ở đáy |
| Floor | Kiểu (ô đầu là "Cỏ ✕", tức là xoá), Màu, Độ cao (R7), rồi khung toà đang ghim (EditShellPanels) ngay dưới |
| Path | Kiểu: "Cỏ ✕", Đá, Sỏi, Gỗ. Một dòng "Trên đảo: N đoạn đường · M ô" |
| Flowers | Kiểu, ô đầu là "Cỏ ✕" |
| Wall | Tuỳ chọn tường như hiện nay (loại, kiểu, màu), "Xoá tường" là một ô kiểu |
| Zone | Khung khu làm việc (EditShellPanels) như hiện nay |
| Pan | Dòng gợi ý và kho đồ (Pan không có tuỳ chọn) |
| 👁 Hiển thị | Ẩn tường, Lưới, Auto / Ngày / Đêm |
| 🏝 Đảo | Cỡ đảo (4 nút, trần dưới mỗi nút), Động vật, Khôi phục bản trước, Về đảo mặc định, Xoá hết. Nút nguy hiểm vẫn hỏi lại (EditUi.dialog) |
| Danh sách vấn đề (bấm "N vấn đề" ở chân) | Danh sách vấn đề như hiện nay, có "← Quay lại" |

- Bấm một nút công cụ thì mở công cụ đó. Bấm 👁 hoặc 🏝 thì mở trang đó, bấm lại thì về trang của công cụ đang dùng.
- Thông tin công cụ vẫn ở trạng thái hiện nay, gồm `s.tool` và brush. Trang 👁 và 🏝 là trạng thái giao diện của panel, không
  phải công cụ.

### 4.3 Xoá là một ô kiểu

- Path, Flowers và Wall không còn nút Erase riêng. Ô đầu của hàng Kiểu là "Cỏ ✕" (với Wall là "Xoá ✕"). Chọn ô này là bật xoá
  (`{ type: 'erase', on: true }`), viền đỏ đứt nét, con trỏ đổi như hiện nay. Floor đã làm cách này rồi (GRASS_SWATCH).
- Phím Alt + kéo vẫn xoá.

### 4.4 Công cụ Select chọn được đường

- Bấm bằng Select vào một ô đường lát, khi không có món nào ở đó, thì chọn cả đoạn đường liền mạch chứa ô đó. Đoạn liền mạch là
  các ô đường cùng kiểu nối nhau theo 4 hướng.
- Phần giữa hiện: "Đường · Đá · M ô", nút "Đổi kiểu" (Đá, Sỏi, Gỗ) và nút "Xoá đoạn này". Phím Delete cũng xoá.
- Đoạn được chọn có viền như khi chọn món. Esc bỏ chọn.
- Thao tác này đi qua LayoutOps (erasePath hoặc paintPath trên các ô của đoạn), một lần Undo là hoàn tác.

### 4.5 Kho đồ

- **Cột danh mục dọc**, theo thứ tự hiện nay: Office, Pantry, Outdoors, Lakes & mountains, Walls & doors, Places, Event.
  Tên đầy đủ, xuống dòng trong cột nếu cần, cột rộng 76px ở cỡ 1. Event chỉ hiện khi có, như luật hiện nay. Tên chỉ
  xuống dòng ở dấu cách, không bao giờ cắt giữa một từ (PO 01/12); từ nào không vừa ở cỡ chữ 11px thì nhãn đó nhỏ xuống
  một nấc (10px). Tiếng Thái (không có dấu cách) xuống dòng theo cách ngắt từ thường của trình duyệt; tiếng Hàn giữ nguyên
  từ (keep-all).
- **Ô tìm.** Gõ để lọc theo tên món đã dịch, không phân biệt dấu và hoa thường, trên mọi danh mục. Khi có chữ trong ô, danh
  mục đổi thành "Kết quả". Phím `/` để vào ô tìm, Esc để xoá chữ.
- **Thẻ.** Như hiện nay, có hình và số dùng/tối đa. Hết lượt thì mờ. Món theo mùa ngoài mùa thì có nhãn mùa.
- **Phím.** Tab và Shift+Tab đổi danh mục khi focus ở cột danh mục. Phím tắt hiện có giữ nguyên.

### 4.6 Thu gọn

- Bấm » thì panel chỉ còn thanh dọc: ✓ Done, ↶ Undo, 7 công cụ, rồi « mở lại ở đáy. Panel vẫn nhớ trạng thái gọn bằng
  localStorage như hiện nay.
- Đang gọn mà bấm một công cụ có tuỳ chọn (Floor, Path, Flowers, Wall, Zone), hoặc bấm vào một món trên đảo, thì panel tự mở
  lại.

### 4.7 Kích thước, cảm ứng, ngôn ngữ

- Giữ thang `--build-ui` (1 / 1.15 / 1.3 / 1.5) và A−/A+.
- Vùng bấm ≥ 36px trên màn cảm ứng (any-pointer: coarse).
- Đủ 7 bảng chữ. Mọi chữ mới đi qua tr(), với khoá `build.*`.
- Không chữ nào tràn hay bị cắt ở 7 ngôn ngữ và 4 mức cỡ, ở bề rộng sân khấu 1024 và 1440.
- Tablet dọc (768×1024): panel mở vẫn thấy được ≥ 40% bề ngang đảo.

## 5. Ràng buộc

- **Hiệu năng là trên hết.** Panel render bằng React qua h() và giữ nguyên cơ chế render key (host.buildUiKey, host.panelEl).
  Không có gì chạy mỗi khung hình hay mỗi lần rê chuột.
- **Đảo mặc định bit-exact.** Golden 6 × 12/12, và panel không có mặt trong golden.
- **Code.** Module ≤ 700 dòng, dòng ≤ 120 ký tự. Test không dùng prettier.
- **Test hiện có.** Các test panel (edit-panel, fw4-panel, floor-level, text-fit…) được viết lại theo cấu trúc mới, không xoá
  bỏ phần kiểm tra hành vi.

## 6. Việc để người làm tự quyết

- Biểu tượng của 7 công cụ và 2 trang. Dùng ký tự hoặc SVG nhỏ hiện có; nếu cần vẽ mới thì theo phong cách pixel.
- Cách chia file: tách edit-panel.js thành các module nhỏ, ví dụ edit-panel-frame, edit-rail, edit-pages.
- Hiệu ứng chuyển trang ở phần giữa: không có, hoặc fade ngắn, và tôn trọng reduced-motion.
