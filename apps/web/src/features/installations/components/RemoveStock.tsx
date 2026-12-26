import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@florabot/ui';
import { request } from '@/shared/lib/api';

export function RemoveStock({
  id,
  code,
  onRemoved,
}: {
  id: string;
  code: string;
  onRemoved: () => Promise<void>;
}) {
  const [typed, setTyped] = useState('');
  const deletion = useMutation({
    retry: false,
    mutationFn: () =>
      request<void>(
        '/operations/kiosks/' + encodeURIComponent(id) + '/hard-delete',
        undefined,
        false,
        'DELETE',
      ),
    onSuccess: onRemoved,
  });
  return (
    <details>
      <summary>Xóa vĩnh viễn tủ trong kho</summary>
      <p>
        Chỉ xóa tủ nhập nhầm, không còn liên kết. Toàn bộ ô của tủ sẽ bị xóa và không thể khôi phục.
      </p>
      <label>
        Nhập mã {code} để xác nhận
        <input
          autoComplete="off"
          value={typed}
          disabled={deletion.isPending}
          onChange={(e) => setTyped(e.target.value)}
        />
      </label>
      {deletion.error && <p role="alert">{deletion.error.message}</p>}
      <Button
        className="inventory-delete-confirm"
        disabled={!code || typed !== code || deletion.isPending || deletion.isSuccess}
        onClick={() => deletion.mutate()}
      >
        Xóa vĩnh viễn
      </Button>
    </details>
  );
}
