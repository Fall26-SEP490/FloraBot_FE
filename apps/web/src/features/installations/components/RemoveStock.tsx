import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@florabot/ui';
import { Modal } from '@/shared/components/Modal';
import { request } from '@/shared/lib/api';

export function RemoveStock({
  id,
  code,
  onRemoved,
  onClose,
}: {
  id: string;
  code: string;
  onClose: () => void;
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
  const canDelete = !!code && typed === code && !deletion.isPending && !deletion.isSuccess;
  return (
    <Modal
      open
      title="Xóa vĩnh viễn tủ?"
      size="sm"
      className="installation-modal installation-delete-modal"
      onClose={onClose}
      closeDisabled={deletion.isPending}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (canDelete) deletion.mutate();
        }}
      >
        <div className="inventory-delete-warning">
          <p>
            Tủ phải không còn người thuê, hoa, phụ kiện tồn hoặc hồ sơ đang xử lý. Máy chủ sẽ kiểm
            tra trước khi xóa. Thao tác không thể khôi phục.
          </p>
        </div>
        <div className="kiosk-form-field">
          <label htmlFor="hard-delete-kiosk-code">
            Nhập mã <strong>{code}</strong> để xác nhận
          </label>
          <input
            id="hard-delete-kiosk-code"
            autoComplete="off"
            value={typed}
            disabled={deletion.isPending}
            onChange={(event) => setTyped(event.target.value)}
          />
        </div>
        {deletion.error && (
          <p role="alert" className="inventory-delete-error">
            {deletion.error.message}
          </p>
        )}
        <div className="kiosk-modal-actions" aria-busy={deletion.isPending}>
          <Button type="button" variant="outline" disabled={deletion.isPending} onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" className="inventory-delete-confirm" disabled={!canDelete}>
            {deletion.isPending ? 'Đang xóa…' : 'Xóa vĩnh viễn'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
