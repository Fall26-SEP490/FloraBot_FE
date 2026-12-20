# Hợp đồng thuê kiosk trước khi đăng ký

Bản đề xuất để team duyệt cho web và mobile. Áp dụng cho khách thuê lần đầu và chủ shop thuê thêm tủ.

## Trình tự

**Xem dự thảo hợp đồng → Đăng ký thuê → Manager duyệt → Thanh toán → Lắp đặt → Bàn giao → Hợp đồng có hiệu lực.**

1. Ngay trên trang chọn loại tủ, người thuê có thể mở **Xem hợp đồng mẫu** trước khi nhập hồ sơ. Khi đã chọn loại tủ, hiển thị giá cả tủ cho 12 tháng và số ô tương ứng. Đánh dấu rõ **Dự thảo • Chưa có hiệu lực**. Mã tủ chưa phân bổ và ngày bàn giao để ở trạng thái chờ xác định.
2. Người thuê xem các điều khoản về phí, gia hạn, vận hành, bảo trì, hoàn phí, chấm dứt và thu hồi hàng. Khi gửi đăng ký, hiển thị lại bản dự thảo theo lựa chọn hiện tại. Đề xuất yêu cầu người thuê tự tích xác nhận đã đọc và đồng ý. Lưu phiên bản nội dung, giá, người xác nhận và thời điểm cùng hồ sơ.
3. Manager duyệt và gắn tủ cụ thể. Người thuê xem lại hồ sơ đã duyệt trước khi thanh toán. Nếu thay đổi giá, loại tủ, thời hạn hoặc điều khoản, yêu cầu xác nhận lại trước khi thu tiền.
4. Sau khi máy chủ xác nhận thanh toán, hồ sơ chuyển sang chờ lắp đặt. Kỹ thuật viên gửi minh chứng. Trong thời gian này người thuê vẫn tra cứu được dự thảo và trạng thái hồ sơ.
5. Khi Manager xác nhận bàn giao thành công, ghi nhận mốc bắt đầu kỳ thuê, ngày hết hạn và mã hợp đồng. Cho phép tra cứu bản đã xác nhận trong **Gói thuê & gia hạn → Hợp đồng thuê**. Việc đổi bảng giá sau này không sửa nội dung kỳ thuê đã chốt.

## Tình huống cần nghiệm thu

- Đóng bản xem trước khi chưa đăng ký không tạo hồ sơ hoặc giữ tủ.
- Đổi loại tủ sau khi đọc dự thảo cập nhật giá và yêu cầu xác nhận lại.
- Hồ sơ bị từ chối, bị hủy hoặc đã hoàn phí trước bàn giao không tạo hợp đồng có hiệu lực.
- Mất mạng sau thanh toán cho phép kiểm tra lại cùng giao dịch. Không kích hoạt hợp đồng từ màn hình báo thanh toán thành công.
- Xác nhận bàn giao lặp lại không tạo thêm kỳ thuê hoặc thay đổi ngày bắt đầu.
- Người thuê xem lại đúng phiên bản đã đồng ý trên cả web và mobile.

## Nội dung cần team chốt trước khi triển khai

Xác định bên cho thuê, người đại diện, nội dung điều khoản, cách xác nhận và cách lưu bản hợp đồng theo phiên bản. Thống nhất nguồn dữ liệu dùng chung giữa web, mobile và máy chủ. Không tự điền thông tin các bên hoặc điều kiện hoàn phí chưa được phê duyệt.
