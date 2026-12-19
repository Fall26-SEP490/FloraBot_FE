import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { sessionQuery } from '@/shared/lib/api';
import { getAccountProfile } from '../../profile/profile.api';

export function RefundProfilePreview() {
  const session = useQuery(sessionQuery);
  const profile = useQuery({
    queryKey: ['account-profile', session.data?.id],
    queryFn: getAccountProfile,
    enabled: !!session.data?.id,
    retry: false,
  });
  const bank = profile.data?.bank;
  const ready = bank?.bankName && bank.accountHolder && bank.accountLast4;
  return (
    <span style={{ display: 'grid', gap: 4, overflowWrap: 'anywhere' }}>
      {profile.isPending ? (
        'Đang tải thông tin ngân hàng…'
      ) : profile.isError ? (
        'Chưa tải được thông tin ngân hàng.'
      ) : ready ? (
        <>
          <strong>
            {bank.bankName} · •••• {bank.accountLast4}
          </strong>
          <span>{bank.accountHolder}</span>
        </>
      ) : (
        'Chưa có đủ thông tin ngân hàng. Bạn vẫn có thể gửi hồ sơ thuê.'
      )}
      <span>Thông tin trong hồ sơ cá nhân được dùng khi duyệt hoàn phí.</span>
      <Link href="/ho-so" target="_blank" rel="noopener noreferrer">
        Kiểm tra hồ sơ cá nhân ↗
      </Link>
    </span>
  );
}
