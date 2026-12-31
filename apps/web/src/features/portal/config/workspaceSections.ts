export const workspaceSections = {
  ADMIN: [
    ['approvals', 'Trung tâm duyệt', 'Xem hồ sơ chờ xử lý và tiến độ vận hành.'],
    [
      'accounts',
      'Tài khoản hệ thống',
      'Tra cứu tài khoản theo vai trò và xem hồ sơ toàn hệ thống.',
    ],
    ['managers', 'Quản lý vận hành', 'Tạo tài khoản và quản lý trạng thái Quản lý vận hành.'],
    [
      'orders',
      'Giám sát đơn đặt trước',
      'Theo dõi tiến độ, phản ánh và hoàn tiền của các shop. Shop phụ trách báo giá và chuẩn bị hoa.',
    ],
    [
      'incidents',
      'Giám sát sự cố tủ',
      'Xem tiến độ, báo cáo và ảnh minh chứng. Quản lý vận hành phụ trách xử lý.',
    ],
    [
      'tasks',
      'Giám sát công việc',
      'Theo dõi trạng thái sự cố và giao hoa trên toàn hệ thống ở chế độ chỉ đọc.',
    ],
    ['areas', 'Quản lý khu vực', 'Tạo khu vực và phân công quản lý, kỹ thuật viên.'],
    ['rental-types', 'Loại tủ và giá thuê', 'Quản lý giá thuê chung toàn hệ thống.'],
    ['installations', 'Hồ sơ thuê kiosk', 'Tra cứu hồ sơ thuê theo từng giai đoạn lắp đặt.'],
    [
      'shops',
      'Shop hoa',
      'Tra cứu danh sách shop hoa, trạng thái hoạt động và lịch sử thuê kiosk.',
    ],
    ['slots', 'Kho kiosk', 'Nhập kho, phân vùng, điều chuyển và cấu hình thiết bị.'],
    ['complaints', 'Phản ánh', 'Xem bằng chứng và xử lý phản ánh của khách.'],
    ['reconciliation', 'Đối soát', 'Kiểm tra giao dịch và kết quả đối soát.'],
    [
      'payment-channels',
      'Kênh thanh toán shop',
      'Gắn cấu hình PayOS và xác thực kênh nhận tiền cho từng shop.',
    ],
    [
      'reports',
      'Báo cáo vận hành',
      'Theo dõi yêu cầu, giá trị đơn và doanh thu phí thuê từ hệ thống.',
    ],
  ],
  SELLER: [
    ['orders', 'Đơn đặt trước', 'Báo giá, chuẩn bị hoa và theo dõi lịch nhận.'],
    ['complaints', 'Phản ánh chất lượng', 'Tiếp nhận, giao việc và phản hồi về hoa khách đã nhận.'],
    [
      'chats',
      'Tin nhắn khách hàng',
      'Trao đổi mong muốn của khách; ghi nhận báo giá và lịch nhận trong đơn đặt trước.',
    ],
    ['staff-chats', 'Tin nhắn nhân viên', 'Trao đổi công việc và gửi ảnh với nhân viên của shop.'],
    [
      'products',
      'Mẫu hoa',
      'Tạo mẫu giới thiệu cho khách: ảnh, giá và kích thước. Việc nạp bó hoa vào tủ được thực hiện riêng.',
    ],
    [
      'stock',
      'Nạp hoa tại tủ',
      'Kiểm tra từng ô, nạp bó hoa bán tại tủ, thu hồi hoa và báo sự cố.',
    ],
    ['accessories', 'Phụ kiện', 'Quản lý phụ kiện đi kèm chỉ áp dụng cho đơn đặt trước.'],
    [
      'tasks',
      'Công việc nhân viên',
      'Theo dõi tiến độ, quản lý phân công và duyệt báo cáo nhân viên shop.',
    ],
    ['staff', 'Nhân viên shop', 'Tạo tài khoản và quản lý trạng thái nhân viên shop.'],
    [
      'kiosks',
      'Vị trí kiosk',
      'Cập nhật địa chỉ và tọa độ kiosk để khách hàng tìm thấy điểm nhận hoa.',
    ],
    ['subscriptions', 'Thuê kiosk', 'Xem phí thuê đã chốt và đăng ký thuê thêm kiosk.'],
    ['commerce', 'Thanh toán', 'Theo dõi kênh nhận tiền và giao dịch của shop.'],
    [
      'refunds',
      'Hoàn tiền trực tiếp',
      'Chuyển khoản hoàn tiền đã duyệt và gửi chứng từ đối chiếu.',
    ],
    ['seasonal', 'Phân tích doanh số', 'Xem doanh số thực tế và dự báo nhu cầu.'],
    ['terminations', 'Chấm dứt thuê kiosk', 'Gửi yêu cầu chấm dứt và theo dõi tiến độ bàn giao.'],
  ],
  OPERATIONS_MANAGER: [
    ['refunds', 'Hoàn tiền đơn hàng', 'Duyệt khoản hoàn và xác nhận chứng từ chuyển khoản.'],
    ['kiosk-refunds', 'Hoàn phí thuê kiosk', 'Xử lý hoàn phí thuê tủ và chứng từ chi trả.'],
    ['kiosks', 'Danh sách tủ', 'Tra cứu tình trạng cho thuê và kết nối của từng kiosk.'],
    ['sellers', 'Quản lý shop hoa', 'Tra cứu thông tin liên hệ và trạng thái của shop.'],
    [
      'customers',
      'Khách hàng',
      'Tạo tài khoản, cập nhật thông tin và quản lý trạng thái khách hàng.',
    ],
    ['tasks', 'Sự cố & công việc', 'Tiếp nhận sự cố, giao kỹ thuật viên và nghiệm thu kết quả.'],
    [
      'maintenance-recovery',
      'Khôi phục phiên thao tác',
      'Kết thúc phiên nạp, thu hồi hoặc thay hoa đã hết hạn sau khi xác minh thực tế.',
    ],
    [
      'installations',
      'Hồ sơ thuê & Lắp đặt',
      'Tiếp nhận hồ sơ thuê kiosk, xác nhận liên hệ, phân công kỹ thuật và nghiệm thu bàn giao.',
    ],
    ['technicians', 'Kỹ thuật viên', 'Tạo tài khoản và quản lý trạng thái Kỹ thuật viên.'],
    [
      'terminations',
      'Chấm dứt thuê kiosk',
      'Duyệt yêu cầu, điều phối tháo dỡ, nghiệm thu bàn giao và lưu trữ kiosk.',
    ],
  ],
} as const;
export type WorkspaceRole = keyof typeof workspaceSections;
export { workspaceBase } from './roleRoutes';
