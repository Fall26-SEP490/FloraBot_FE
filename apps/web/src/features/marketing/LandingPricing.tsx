import Link from 'next/link';

export function LandingPricing() {
  return (
    <div className="landing-pricing-data">
      <div className="landing-pricing-cards">
        <div className="pricing-card">
          <div className="pricing-card-header">
            <span className="pricing-card-type">Ô bán sẵn</span>
          </div>
          <p className="pricing-card-desc">
            Nạp hoa để khách ghé mua trực tiếp và thanh toán qua QR tại kiosk.
          </p>
        </div>
        <div className="pricing-card featured">
          <div className="pricing-card-header">
            <span className="pricing-card-type">Ô đặt trước</span>
          </div>
          <p className="pricing-card-desc">Chuẩn bị hoa theo đơn và để khách nhận bằng mã OTP.</p>
        </div>
        <div className="pricing-cta-wrap">
          <Link className="button button-primary pricing-cta-btn" href="/thue-kiosk">
            Xem tủ và giá thuê →
          </Link>
        </div>
      </div>
    </div>
  );
}
