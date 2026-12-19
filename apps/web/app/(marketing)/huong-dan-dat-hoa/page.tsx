import Link from 'next/link';
import Layout from '@/features/marketing/MarketingLayout';
import GuideFlowTabs from '@/features/marketing/GuideFlowTabs';
import {
  ArrowRight,
  Flower2,
  HelpCircle,
  MapPin,
  Package,
  RotateCcw,
  ShieldCheck,
} from '@florabot/ui';
import '@/features/marketing/styles/guide-motion.css';

export const metadata = {
  title: 'Hướng dẫn đặt & nhận hoa — FloraBot',
  description: 'Cách đặt mẫu riêng, mua hoa có sẵn và nhận hoa tại kiosk FloraBot.',
};

export default function HuongDanDatHoaPage() {
  return (
    <Layout
      title="Hướng dẫn đặt & nhận hoa — FloraBot"
      description="Cách đặt mẫu riêng, mua hoa có sẵn và nhận hoa tại kiosk FloraBot."
    >
      <main id="main" className="guide-fullwidth-page" tabIndex={-1}>
        {/* Section 1: Hero (Clean White) */}
        <section className="guide-hero-section">
          <div className="guide-container">
            <div className="guide-hero">
              <div className="guide-hero-copy">
                <h1>Hướng dẫn đặt và nhận hoa</h1>
                <div className="guide-hero-actions">
                  <Link className="button button-primary guide-cta-primary" href="/dat-hoa">
                    <span>Chọn hoa ngay</span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                  <Link className="button button-outline guide-cta-outline" href="/tim-kiosk">
                    <MapPin size={18} aria-hidden="true" />
                    <span>Tìm kiosk</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Methods (Light Sage Section) */}
        <section className="guide-methods-section" aria-labelledby="methods-heading">
          <div className="guide-container">
            <h2 id="methods-heading">Chọn cách mua hoa</h2>
            <div className="guide-comparison-grid">
              <article className="guide-comparison-card guide-comparison-card-featured">
                <div className="guide-card-top">
                  <div className="guide-card-title">
                    <span className="guide-icon-box" aria-hidden="true">
                      <Package size={20} />
                    </span>
                    <h3>Mua hoa có sẵn tại kiosk</h3>
                  </div>
                </div>
                <p>Chọn hoa tại kiosk, thanh toán bằng VietQR rồi chờ ô mở để nhận hoa.</p>
                <Link className="guide-card-link" href="/dat-hoa?mode=available">
                  Chọn hoa có sẵn <span aria-hidden="true">→</span>
                </Link>
              </article>

              <article className="guide-comparison-card">
                <div className="guide-card-top">
                  <div className="guide-card-title">
                    <span className="guide-icon-box" aria-hidden="true">
                      <Flower2 size={20} />
                    </span>
                    <h3>Đặt hoa theo yêu cầu</h3>
                  </div>
                </div>
                <p>
                  Gửi mẫu hoa và ngân sách. Shop sẽ báo giá và hẹn giờ nhận trước khi bạn thanh
                  toán.
                </p>
                <Link className="guide-card-link" href="/dat-hoa?mode=custom">
                  Gửi yêu cầu đặt riêng <span aria-hidden="true">→</span>
                </Link>
              </article>
            </div>
          </div>
        </section>

        {/* Section 3: Process Tabs (Clean White Section) */}
        <section className="guide-process-wrap-section">
          <div className="guide-container">
            <GuideFlowTabs />
          </div>
        </section>

        {/* Section 4: Support & Trust Badges (Light Sage Section) */}
        <section className="guide-support-section" aria-labelledby="support-heading">
          <div className="guide-container">
            <h2 id="support-heading">Cam kết &amp; hỗ trợ</h2>
            <div className="guide-support-grid">
              <article className="guide-support-card">
                <span className="guide-icon-box" aria-hidden="true">
                  <ShieldCheck size={22} />
                </span>
                <h3>Tra cứu mã nhận hoa</h3>
                <p>Tra cứu mã mở tủ và trạng thái đơn bất cứ lúc nào.</p>
              </article>

              <article className="guide-support-card">
                <span className="guide-icon-box" aria-hidden="true">
                  <RotateCcw size={22} />
                </span>
                <h3>Hủy đơn và hoàn tiền</h3>
                <p>Bạn có thể hủy đơn chưa thanh toán. Khoản hoàn được xử lý sau khi đối chiếu.</p>
              </article>

              <article className="guide-support-card">
                <span className="guide-icon-box" aria-hidden="true">
                  <HelpCircle size={22} />
                </span>
                <h3>Hỗ trợ khi nhận hoa</h3>
                <p>Báo lỗi mở tủ ngay trong chi tiết đơn để được xử lý.</p>
              </article>
            </div>
          </div>
        </section>
      </main>
    </Layout>
  );
}
