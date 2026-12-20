# FloraBot · Ứng dụng web quản lý và bán hoa qua kiosk

FloraBot kết nối khách mua hoa, shop và đội ngũ vận hành qua hệ thống tủ hoa tự động. Khách có thể tìm tủ, đặt hoa trước và theo dõi đơn đến khi nhận hoa. Shop thuê nguyên tủ, tự chia ô bán sẵn và đặt trước, nạp hoa và quản lý đơn hàng. Đội vận hành phụ trách lắp đặt, bảo trì và thu hồi tủ.

Kho mã này chứa ứng dụng web và các thành phần giao diện dùng chung. Ứng dụng di động, màn hình cảm ứng tại kiosk, phần mềm điều khiển thiết bị và máy chủ được phát triển trong các kho mã riêng.

## Ai dùng FloraBot?

| Vai trò          | Công việc chính trên web                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------- |
| Khách hàng       | Tìm kiosk trên bản đồ, đặt hoa, theo dõi thanh toán, xem lịch sử mua và gửi phản ánh.                               |
| Chủ shop         | Thuê và gia hạn từng tủ, đổi loại ô, quản lý hoa và phụ kiện, xử lý đơn, đối soát giao dịch và phân công nhân viên. |
| Nhân viên shop   | Xem việc được giao, nạp hoặc thu hồi hoa và cập nhật kết quả.                                                       |
| Quản lý vận hành | Quản lý kho tủ, duyệt hồ sơ thuê, điều phối kỹ thuật viên, theo dõi sự cố và xác nhận bàn giao.                     |
| Kỹ thuật viên    | Nhận việc lắp đặt, kiểm tra, sửa chữa hoặc tháo dỡ tủ, gửi báo cáo kèm ảnh minh chứng.                              |
| Quản trị viên    | Quản lý tài khoản và shop, theo dõi vận hành, xử lý phản ánh và xem báo cáo.                                        |

## Từ kho tủ đến kỳ thuê

1. **Nhập kho.** Quản lý xem tủ trong kho theo loại và mở từng nhóm để kiểm tra thiết bị. Tủ đang cho thuê được liệt kê riêng theo tên, mã tủ và shop. Bộ lọc **Chỉ xem tủ tôi quản lý** giới hạn danh sách theo phân công.
2. **Đăng ký.** Khách đăng ký thuê lần đầu hoặc chủ shop thuê thêm tủ. Người thuê chọn loại tủ, số ô bán sẵn và số ô đặt trước. Giá thuê tính cho cả tủ trong 12 tháng.
3. **Bàn giao.** Quản lý duyệt hồ sơ và giữ tủ để người thuê thanh toán. Kỹ thuật viên lắp đặt và gửi minh chứng. Quản lý nghiệm thu, xác nhận bàn giao để bắt đầu kỳ thuê.
4. **Vận hành.** Chủ shop vào **Nạp hoa tại tủ**, chọn các ô đủ điều kiện trên sơ đồ và đổi loại ô. Ô có hoa hiển thị khóa màu cam. Shop có thể xem lại lịch sử đổi ô.
5. **Gia hạn hoặc trả tủ.** Shop xem kỳ thuê của từng kiosk, gia hạn hoặc gửi yêu cầu trả tủ. Hệ thống hiển thị các việc cần giải quyết trước khi trả, gồm hàng tồn, ô bị giữ, đơn hàng, giao dịch và công việc chưa hoàn tất.
6. **Thu hồi.** Khi quản lý thu hồi tủ quá hạn, bước xác nhận bàn giao yêu cầu ảnh kiểm kê và ghi chú tối thiểu 10 ký tự. Lưu trữ tủ là thao tác riêng sau bàn giao, khi tủ đã ngoại tuyến và đủ điều kiện.

## Khi thanh toán hoặc nhận hoa gặp sự cố

- **Khách đã chuyển tiền nhưng đơn chưa cập nhật.** Kiểm tra trạng thái đơn trước khi thanh toán lại. Chủ shop có thể đối soát giao dịch với PayOS. Kết quả xác nhận từ máy chủ quyết định trạng thái thanh toán.
- **Tủ mất kết nối lúc nhận hoa.** Kiểm tra tình trạng đơn và thời hạn nhận. Đơn bán tại tủ chưa giao được khi hết hạn giữ hàng có thể phát sinh sự cố và hồ sơ hoàn tiền cho phần chưa giao. Với hoa đặt riêng quá hạn nhận, shop theo dõi việc thu hồi và bàn giao tại cửa hàng.
- **Khách cần hỗ trợ.** Khách có thể tra cứu đơn, gửi nội dung phản ánh và ảnh minh chứng để đội phụ trách kiểm tra.

## Chạy web trên máy cá nhân

Dùng Node.js 24 và pnpm 11.10.0. Chạy các lệnh sau tại thư mục gốc của kho mã.

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

Mở [FloraBot trên máy cá nhân](http://localhost:8088). Để đăng nhập và xem dữ liệu, cần có máy chủ FloraBot đang chạy. Mặc định web kết nối đến máy chủ cục bộ ở cổng 5080. Xem [cấu hình mẫu](.env.example) khi cần đổi môi trường hoặc thiết lập bản đồ. Giữ thông tin riêng trong `apps/web/.env.local` và không đưa khóa bí mật vào Git.

## Cấu trúc mã nguồn

| Thư mục                                        | Nội dung                                          |
| ---------------------------------------------- | ------------------------------------------------- |
| [apps/web/app](apps/web/app)                   | Các trang và định tuyến Next.js                   |
| [apps/web/src/features](apps/web/src/features) | Chức năng theo nghiệp vụ và vai trò               |
| [apps/web/src/shared](apps/web/src/shared)     | Thành phần, tiện ích và kiểu giao diện dùng chung |
| [packages/ui](packages/ui)                     | Thư viện giao diện React                          |
| [tests](tests)                                 | Kiểm thử nghiệp vụ và thao tác trên trình duyệt   |

## Kiểm tra trước khi gửi thay đổi

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Để kiểm tra luồng trên trình duyệt, cài Chromium cho Playwright bằng `pnpm exec playwright install chromium`, sau đó chạy `pnpm test:portal`. Khi nghiệm thu với tủ thật, kiểm tra thêm tín hiệu cửa, cảm biến hoa và trạng thái đơn sau khi thiết bị kết nối lại.
