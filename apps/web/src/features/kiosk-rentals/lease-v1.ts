// Keep old versions unchanged so accepted terms can be reviewed.
export const rentalContract = {
  version: 'kiosk-lease-v1',
  terms: [
    'Shop thuê trọn tủ trong 12 tháng kể từ khi bàn giao. Quản lý xác nhận tủ cụ thể và phí thuê khi duyệt hồ sơ.',
    'Shop kiểm tra hồ sơ đã duyệt và thanh toán trước khi lắp đặt. Hợp đồng có hiệu lực khi quản lý xác nhận bàn giao.',
    'Shop có thể đổi trạng thái ô tủ trống nếu đủ điều kiện, mặc định tủ bàn giao cho shop có {walk} ô bán tại chỗ và {preorder} ô đặt trước.',
  ],
  expiry: [
    { label: 'Nhắc lần 1 · 30 ngày', text: 'Kiểm tra hạn thuê và lên kế hoạch gia hạn.' },
    { label: 'Nhắc lần 2 · 7 ngày', text: 'Rà soát đơn hàng và hàng tồn.' },
    { label: 'Nhắc lần 3 · 3 ngày', text: 'Tủ sắp ngừng nhận đơn đặt trước.' },
    {
      label: 'Trước 48 giờ',
      text: 'Tủ ngừng nhận đơn đặt trước mới. Giờ hẹn nhận hoa của đơn mới không được muộn hơn mốc này.',
    },
    {
      label: 'Trước 24 giờ',
      text: 'Tủ sắp ngừng bán. Khi còn dưới 24 giờ, shop không thể nạp hoa đặt trước. Với đơn đã thanh toán chưa nạp hoa, hãy liên hệ khách và quản lý để chuyển tủ hoặc hoàn tiền.',
    },
    {
      label: 'Khi hết hạn',
      text: 'Tủ ngừng bán và không nhận thêm hàng. Shop có 72 giờ để lấy hoa, phụ kiện hoặc gia hạn thuê nếu tủ chưa trong quá trình trả hoặc thu hồi.',
    },
  ],
  notice:
    'Các mốc mặc định tính trước khi hết hạn nếu shop chưa gia hạn. Xem nhắc hạn trên web hoặc trong Gói thuê của ứng dụng. Hệ thống cũng gửi email đến tài khoản chủ shop khi dịch vụ email được bật.',
};
