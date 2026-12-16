# Đối chiếu bàn giao thuê kiosk và hoàn tiền ngày 16/12/2026

Đối chiếu mã FE với BE tại commit 37c31c8 và tài liệu bàn giao người dùng cung cấp.

## Những phần đã có

- Kho loại tủ, nhập kho, giá cả tủ theo năm, yêu cầu thuê, hủy yêu cầu WAITING, từ chối và cấp tủ.
- Thanh toán qua payment-link của applicationId, đối soát khi quay lại từ PayOS.
- Hồ sơ CONFIRMED xếp lịch bằng tủ đã giữ. Chỉ hồ sơ PAID_REVIEW cũ còn bước xác nhận.
- Technician bắt đầu, gửi ảnh, báo cáo. Manager làm lại hoặc bàn giao.
- Seller gia hạn theo từng tủ, xem giá kỳ kế tiếp và hủy gia hạn PENDING_PAYMENT.
- Seller chuyển khoản hoàn đơn trực tiếp bằng evidenceTicket và gửi báo cáo giao dịch.

## Các sai lệch đã sửa

- Chuyển màn và API hoàn đơn, hoàn phí thuê từ Admin sang Operations Manager.
- Gắn API xem, tải ảnh, đọc chứng từ và kiểm tra chuyển khoản Seller đúng phạm vi Operations.
- Giữ payerRole ADMIN làm mã nguồn tiền cũ của BE. Quyền thao tác sử dụng canApprove, canAccessBank và canReviewSellerTransfer.
- Bỏ mục hoàn tiền và hàng chờ hoàn thuê ở Admin.
- Dùng gợi ý địa chỉ trong form duyệt. Tọa độ được lấy sau khi chọn gợi ý, bị xóa khi sửa nội dung địa chỉ.
- Chặn duyệt khi chưa chọn vị trí. Gửi phí hiện tại của loại tủ trong thao tác duyệt.
- Hiển thị deadline từ requests gắn với applicationId. Hết hạn thì khóa nút tạo thanh toán và giữ thao tác đối soát.
- Hủy hồ sơ chỉ gửi reason. Seller cập nhật ngân hàng và điện thoại qua hồ sơ cá nhân.
- Không hiển thị lại ngân hàng đăng ký shop như đích hoàn cá nhân của Seller.
- Thêm tạo hoàn thủ công cho đơn hoàn tất qua operations/flows/admin_refund.
- Thêm hàng chờ yêu cầu thuê WAITING vào tổng quan Manager và đưa đến kho tủ.
- Không mở lại form thuê cũ khi bảng loại tủ chưa được cấu hình.

## Nhập kho thống nhất luồng mới

- Giữ nút Tạo kiosk mới và bố cục modal quen thuộc; thay nội dung bằng chọn loại tủ hoặc tạo loại mới, rồi nhập số lượng.
- Modal gọi action type/add, không gọi API enroll cũ. Đã bỏ các trường Hardware ID, địa chỉ và chia ô khỏi bước nhập kho.
- Nếu tạo loại thành công nhưng nhập kho lỗi, lần thử lại dùng loại đã tạo để tránh trùng loại.
- URL Danh sách tủ có application không còn mở form đăng ký thiết bị cũ.
- Manager tạo loại tủ rồi nhập số lượng qua action add.
- Bảng tra cứu thiết bị tự làm mới sau khi nhập kho.
- Tủ chưa thuê hiển thị Chia ô khi duyệt thuê.
- API BE enroll cũ được giữ nguyên phía backend cho ứng dụng tương thích, FE không còn gọi từ giao diện Danh sách tủ.

## Bảng thiết bị đồng bộ với kho theo loại

- Ghép units với bảng thiết bị bằng kioskId, rồi lấy fee theo typeId.
- Không suy đoán loại tủ từ tổng số ô của tủ cũ.
- Hiển thị trạng thái STOCK, RESERVED, RENTED, INSPECTION, REPAIR và RETIRED bằng cùng nhãn với phần kho phía trên.
- Loại tủ tạm ngừng không hiển thị là có thể cấp dù tủ vật lý còn trong kho.
- Giá loại tủ là báo giá hiện tại. Giá đã chốt trong hồ sơ thuê giữ nguyên.
- Tủ chưa được gắn loại vẫn hiển thị giá riêng đã lưu nếu có, hoặc Chưa gắn loại tủ.
- Tủ thuộc loại mới có liên kết Quản lý loại tủ, không dùng lại sửa giá và lưu trữ riêng của giao diện cũ.
- Tổng quan, bảng kho, bảng thiết bị và gia hạn dùng cùng kiểu dữ liệu query. Tổng quan chỉ chọn số lượng chờ từ response đầy đủ, không ghi đè cấu trúc cache.

## Giới hạn cần BE hỗ trợ

GET operations/kiosk-applications/refunds hiện chỉ lọc REFUND_PENDING.
AdminKioskRefundSummary không chứa refund proof attachment ID.
POST refund/confirm trả success, không trả attachment ID.
GET operations/kiosk-applications/{applicationId}/refund/proof/{attachmentId} đã có, nhưng FE thiếu ID để gọi cho chứng từ đã lưu.

Để bổ sung lịch sử xem lại hoàn phí thuê, BE cần trả danh sách hoàn đã xử lý kèm ID ảnh hoặc cung cấp API liệt kê chứng từ theo applicationId. FE hiện hoàn tất các bước duyệt, tải ảnh và xác nhận chi trả.

## Phạm vi kiểm chứng

TypeScript, ESLint, unit tests và các luồng trình duyệt dùng API mô phỏng.
Không chạy migration trên database thật, không tạo thanh toán PayOS thật và không chuyển tiền thật.

## Gộp quản lý kho vào một bảng

- Trang Danh sách tủ chỉ hiển thị một bảng thiết bị, giá và trạng thái kho.
- Loại tủ và giá thuê được mở bằng modal riêng; không lặp lại danh sách thiết bị bên trong.
- Yêu cầu thuê mở trong modal riêng, giữ thao tác duyệt/cấp tủ và từ chối.
- Tạo kiosk mới vẫn mở modal nhập kho; trạng thái STOCK/REPAIR/RETIRED đổi ngay trên dòng tủ theo quyền của API.
- Kiểm tra TypeScript, ESLint và 8 trường hợp trình duyệt dùng API mô phỏng trên desktop/mobile đều đạt.
