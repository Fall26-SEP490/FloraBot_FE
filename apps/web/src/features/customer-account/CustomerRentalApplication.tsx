import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from '@florabot/ui';
import { sessionQuery } from '@/shared/lib/api';
import { useKioskApplication } from '../kiosk-onboarding/hooks/useKioskApplication';

export default function CustomerRentalApplication() {
  const session = useQuery(sessionQuery);
  const { appData: app, applicationQuery: application } = useKioskApplication(
    session.data?.role === 'CUSTOMER' ? session.data : undefined,
  );
  if (app?.status !== 'AWAITING_PAYMENT') return null;
  return (
    <section
      className="account-rental"
      aria-labelledby="account-rental-title"
      aria-busy={application.isFetching}
    >
      <div className="account-rental-info">
        <h2 id="account-rental-title">Hồ sơ thuê kiosk</h2>
        <p>
          {app.shopName} · Chờ thanh toán phí thuê ·{' '}
          <strong>{Number(app.annualFee).toLocaleString('vi-VN')} đ</strong>
        </p>
      </div>
      <Link className="button button-primary" href="/thue-kiosk">
        Thanh toán thuê kiosk <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}
