# Phát hành gói npm của AI Terrarium

Tài liệu này mô tả cách cấu hình và phát hành gói CLI/connector lên npm bằng **npm Trusted Publishing** (OIDC từ GitHub Actions, kèm chứng thực nguồn gốc SLSA provenance, không dùng token lâu dài). Thiết kế mục tiêu nằm ở `docs/specs/2026-11-23-hub-gd6-system-design.md` (mục D7).

## 1. Tên gói và nguyên tắc đóng gói

- **Tên gói sống ở một chỗ duy nhất:** trường `name` trong `package.json`. Tên chính thức là `@ai-terrarium/cli` (PO chốt ngày 06/12/2026). Việc còn lại: tạo tổ chức `ai-terrarium` trên npmjs.com để sở hữu scope trước lần phát hành đầu. Các lệnh bên dưới dùng `<pkg>` và `<version>` để dễ đổi tên mà không phải sửa lại quy trình.
- **Ràng buộc an toàn chuỗi cung ứng (kiểm bởi `tests/package.test.mjs`):**
  - Gói có scope (`@<scope>/<name>`), `dependencies` rỗng, không có script cài đặt (`preinstall`, `install`, `postinstall`, `prepare`).
  - Chỉ đóng gói danh sách file trắng trong `package.json#files` (không chứa `tests/`, `tools/`, `docs/`, `hub/`, `deploy/`, `.github/`).
  - Không có cơ chế tự cập nhật hay tải mã từ mạng lúc chạy.

## 2. Cấu hình một lần trên npmjs.com (Trusted Publishing)

Quy trình phát hành trong `.github/workflows/publish.yml` xác thực với npm bằng OIDC token ngắn hạn của GitHub Actions (`permissions: contents: read, id-token: write`) trên runner GitHub-hosted với Node 24 và npm `>= 11.5.1`. **Không tạo hay lưu bất kỳ token npm nào (`NPM_TOKEN` hoặc `NODE_AUTH_TOKEN`) trong GitHub Secrets** — nếu có biến token trong môi trường, npm CLI có thể chuyển về xác thực bằng token thay vì OIDC.

Các bước thiết lập một lần trên npmjs.com (do chủ sở hữu scope / PO thực hiện):

1. **Sở hữu scope và khởi tạo gói trên npmjs.com.**
   npm yêu cầu gói (hoặc scope) đã tồn tại trên npmjs.com trước khi gắn cấu hình Trusted Publisher. Sau khi PO chốt tên `<pkg>` chính thức và cập nhật `package.json`, đảm bảo tài khoản/tổ chức nắm quyền sở hữu scope và gói đã được tạo trên npmjs.com. Với một gói có scope hoàn toàn mới, cần thực hiện một lần xuất bản khởi tạo ban đầu (**bootstrap publish**) để tạo gói trên npmjs.com trước khi gắn Trusted Publisher ở bước 2; ngay sau khi hoàn tất, phải thu hồi lập tức mọi token tạm đã dùng (nếu có) và bật **"Require two-factor authentication and disallow tokens"** ở bước 3.
2. **Gắn Trusted Publisher trỏ tới repo và workflow này.**
   Mở trang gói trên npmjs.com → **Package Settings → Trusted Publishers → GitHub Actions**, điền chính xác:
   - **Organization or user (Owner):** `luanle912`
   - **Repository:** `ai-terrarium`
   - **Workflow filename:** `publish.yml` (khớp chính xác file `.github/workflows/publish.yml`)
   - **Environment name (tuỳ chọn):** để trống nếu job `publish` trong `.github/workflows/publish.yml` không khai báo `environment:`. Nếu muốn có bước duyệt tay bằng 2FA ngay trên GitHub Actions trước mỗi lần phát hành, tạo một GitHub Environment (ví dụ `npm-release`) với **Required reviewers**, thêm `environment: npm-release` vào job `publish` trong `.github/workflows/publish.yml`, rồi điền đúng tên đó vào ô Environment trên npmjs.com. Hai bên phải khớp tuyệt đối; nếu lệch, npm sẽ từ chối OIDC token.
3. **Khoá chế độ xác thực trên npm:**
   Trong phần cài đặt gói / tài khoản npm, bật **"Require two-factor authentication and disallow tokens"** (bắt buộc 2FA và vô hiệu hoá toàn bộ token xuất bản).
4. **Duyệt phát hành bằng 2FA:**
   Mỗi bản phát hành cần người bảo trì duyệt (qua bước 2FA nếu npm yêu cầu hoặc qua Required reviewers của GitHub Environment có bật 2FA cho tài khoản GitHub). Không để một lần đẩy tag vô tình đi thẳng ra bản chính thức mà chưa có đồng ý của PO.

> Khi phát hành một gói công khai (`--access public`) từ kho GitHub công khai bằng OIDC trusted publishing với Node `>= 22.14.0` và npm `>= 11.5.1`, lệnh `npm publish --access public` tự động tạo và đính kèm chứng thực nguồn gốc (**SLSA provenance attestations**) mà không cần cấu hình khoá ký riêng. Lưu ý: `package.json#repository.url` phải khớp chính xác (phân biệt chữ hoa/thường) với URL kho GitHub (hiện là `git+https://github.com/luanle912/ai-terrarium.git`), nếu thiếu hoặc lệch npm sẽ từ chối xác minh provenance với lỗi HTTP 422.

## 3. Danh sách kiểm trước và khi phát hành

Chỉ phát hành khi PO đồng ý (xem `docs/workflow.md`, mục 4).

1. **Đồng bộ phiên bản:** cập nhật trường `version` giống hệt nhau ở cả hai file:
   - `package.json`
   - `.claude-plugin/plugin.json`
   (Workflow sẽ dừng trước khi chạy test nếu tag đẩy lên khác một trong hai file này.)
2. **Cập nhật `CHANGELOG.md`:** chuyển các mục trong `[Unreleased]` sang tiêu đề `[<version>] - YYYY-MM-DD`.
3. **Chạy đủ cổng kiểm thử local:**
   ```bash
   tools/test.sh all
   tools/test.sh perf
   ```
   Kiểm lại danh sách file sẽ đóng gói (không lọt file thừa hay bí mật):
   ```bash
   npm pack --dry-run --json --ignore-scripts
   ```
   Chạy kiểm thử golden 6 đảo theo `docs/workflow.md` (không chạy song song với suite test).
4. **Commit và đẩy lên nhánh chính** (sau khi PO duyệt).
5. **Tạo và đẩy tag `v<version>`** để kích hoạt `.github/workflows/publish.yml`:
   ```bash
   git tag -a v<version> -m "Release v<version>"
   git push origin v<version>
   ```
   - **Bản chính thức** (ví dụ `v2.7.0`, không chứa dấu `-`): workflow chạy `npm publish --access public`.
   - **Bản thử nghiệm / prerelease** (ví dụ `v0.0.1-next.1`, có chứa dấu `-`): workflow tự động chạy `npm publish --access public --tag next` để không ghi đè thẻ `latest`.
6. **Xác minh sau khi workflow xanh:**
   ```bash
   npm view <pkg>@<version> dist.attestations
   ```
   Đầu ra phải có chứng thực provenance trỏ đúng tới repo `luanle912/ai-terrarium` và workflow `.github/workflows/publish.yml`.

## 4. Cách người dùng kiểm tra gói đã phát hành

Người dùng có thể tự xác minh chữ ký registry và chứng thực nguồn gốc (SLSA provenance) của gói:

- Kiểm tra chữ ký và chứng thực cho toàn bộ gói đã cài trong thư mục hiện tại:
  ```bash
  npm audit signatures
  ```
- Kiểm tra trực tiếp chứng thực provenance của một phiên bản cụ thể trên npm:
  ```bash
  npm view <pkg>@<version> dist.attestations
  ```

## 5. Quy tắc ghi phiên bản trong tài liệu cài đặt

- **Luôn ghim phiên bản cụ thể** trong mọi tài liệu cài đặt, hướng dẫn chạy nhanh và README:
  ```bash
  npx <pkg>@<version> connect
  ```
- **Không** dùng `@latest` hay lệnh không ghim phiên bản (như `npx <pkg> connect`) trong tài liệu cài đặt.
- Connector không tự cập nhật: khi muốn lên bản mới, người dùng chủ động chạy lại lệnh `connect` với phiên bản mới đã ghim.

## 6. Tài liệu chính thức tham khảo

Các yêu cầu kỹ thuật ở trên đã được đối chiếu ngày **2026-12-05** với tài liệu chính thức:

- npm Trusted Publishers: https://docs.npmjs.com/trusted-publishers
- npm Generating Provenance Statements: https://docs.npmjs.com/generating-provenance-statements
- GitHub Actions — Publishing Node.js packages: https://docs.github.com/en/actions/publishing-packages/publishing-nodejs-packages
