import { useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ArrowUpRight, CircleAlert, CreditCard } from '@florabot/ui';
import { sessionQuery } from '@/shared/lib/api';
import { getAccountProfile } from '../../profile/profile.api';
import '../styles/refund-profile-preview.css';

interface RefundProfilePreviewProps {
  variant?: 'inline' | 'card' | 'registration';
  title?: string;
  className?: string;
}

export function RefundProfilePreview({
  variant = 'inline',
  title = 'Tài khoản nhận hoàn phí',
  className,
}: RefundProfilePreviewProps) {
  const registering = variant === 'registration';
  const titleId = useId();
  const session = useQuery(sessionQuery);
  const profile = useQuery({
    queryKey: ['account-profile', session.data?.id],
    queryFn: getAccountProfile,
    enabled: !!session.data?.id,
    retry: false,
  });
  const bank = profile.data?.bank;
  const ready = Boolean(bank?.bankName && bank.accountHolder && bank.accountLast4);

  const profileLink = (
    <Link href="/ho-so" target="_blank" rel="noopener noreferrer" className="refund-profile-link">
      <span>{registering ? 'Cập nhật hồ sơ' : 'Kiểm tra hồ sơ cá nhân'}</span>
      <ArrowUpRight size={14} aria-hidden="true" />
    </Link>
  );

  const accountBody = profile.isPending ? (
    <p className="refund-profile-status">Đang tải thông tin ngân hàng…</p>
  ) : profile.isError ? (
    <p className="refund-profile-status is-error" role="status">
      Chưa tải được thông tin ngân hàng.
    </p>
  ) : ready && bank ? (
    <div className="refund-profile-account">
      <div className="refund-profile-bank-row">
        <strong className="refund-profile-bank">{bank.bankName}</strong>
        <span className="refund-profile-mask">•••• {bank.accountLast4.slice(-4)}</span>
      </div>
      {!registering && <span className="refund-profile-holder">{bank.accountHolder}</span>}
    </div>
  ) : registering ? (
    <p className="refund-profile-hint">
      Bạn có thể đăng ký thuê ngay và bổ sung thông tin ngân hàng trong hồ sơ cá nhân khi cần nhận
      hoàn phí.
    </p>
  ) : (
    <p className="refund-profile-missing">
      <CircleAlert size={15} aria-hidden="true" />
      <span>Chưa có đủ thông tin ngân hàng. Bạn vẫn có thể gửi hồ sơ thuê.</span>
    </p>
  );

  if (variant === 'card' || registering) {
    return (
      <section
        className={['refund-profile-card', className].filter(Boolean).join(' ')}
        aria-labelledby={titleId}
      >
        <div className="refund-profile-head">
          <div className="refund-profile-title-wrap">
            <span className="refund-profile-icon" aria-hidden="true">
              <CreditCard size={15} />
            </span>
            <h3 id={titleId} className="refund-profile-title">
              {title}
            </h3>
          </div>
          {profileLink}
        </div>
        <div className="refund-profile-body">{accountBody}</div>
        {!registering && (
          <p className="refund-profile-note">
            Thông tin trong hồ sơ cá nhân được dùng khi duyệt hoàn phí.
          </p>
        )}
      </section>
    );
  }

  return (
    <div className={['refund-profile-inline', className].filter(Boolean).join(' ')}>
      {accountBody}
      <p className="refund-profile-note">
        Thông tin trong hồ sơ cá nhân được dùng khi duyệt hoàn phí.
      </p>
      {profileLink}
    </div>
  );
}
