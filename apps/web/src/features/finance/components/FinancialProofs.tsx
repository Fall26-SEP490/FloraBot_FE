import IconActionButton from '@/shared/components/IconActionButton';
import { useQuery } from '@tanstack/react-query';

import { request } from '@/shared/lib/api';
import type { IncidentEvidenceResponse } from '../finance.types';

export default function FinancialProofs({
  purpose,
  resourceId,
}: {
  purpose: 'confirm_refund' | 'pay_withdrawal';
  resourceId: string;
}) {
  const query = useQuery({
    queryKey: ['financial-proofs', purpose, resourceId],
    queryFn: () =>
      request<IncidentEvidenceResponse>(
        purpose === 'confirm_refund'
          ? `/operations/refunds/${resourceId}/evidence`
          : `/admin/evidence/${purpose}/${resourceId}`,
      ),
  });
  if (query.isPending) return <p role="status">Đang tải chứng từ…</p>;
  if (query.isError)
    return (
      <div>
        <p role="alert">Chưa tải được chứng từ.</p>
        <IconActionButton
          variant="outline"
          onClick={() => void query.refetch()}
          action="reload"
          label="Tải lại chứng từ"
        />
      </div>
    );
  if (!query.data.items.length) return <p>Chưa có ảnh chứng từ trong hồ sơ.</p>;
  return (
    <ul>
      {query.data.items.map((item, index) => (
        <li key={item.id}>
          <a
            href={
              purpose === 'confirm_refund'
                ? `/api/operations/refunds/evidence/${encodeURIComponent(item.id)}`
                : `/api/admin/evidence/${encodeURIComponent(item.id)}`
            }
            target="_blank"
            rel="noopener noreferrer"
          >
            Xem chứng từ {index + 1} (mở tab mới)
          </a>
        </li>
      ))}
    </ul>
  );
}
