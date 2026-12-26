'use client';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { rentalBoardQuery, rentalStateLabels, type Plan } from './kiosk-rentals/rental-board.api';
import { ConfirmDialog } from '@/shared/components/Modal';
import { request, queryClient } from '@/shared/lib/api';
import { RefreshCw, Plus, ChevronDown } from '@florabot/ui';
import './rental-board.css';
import WorkspaceTable from './portal/components/WorkspaceTable';
import { RentalApprovalLocation } from './kiosk-onboarding/components/RentalApprovalLocation';

const labels = rentalStateLabels;
const price = (n: number) => n.toLocaleString('vi-VN') + ' đ';
const path = '/kiosk-rentals';
export default function RentalBoard({
  role,
  actor,
  onCreate,
  view = 'all',
}: {
  view?: 'all' | 'types' | 'requests';
  role: string;
  actor: string;
  children?: ReactNode;
  onCreate?: (typeId?: string) => void;
}) {
  const manage = role === 'OPERATIONS_MANAGER',
    office = manage || role === 'ADMIN';
  const key = ['rental-board', actor];
  const data = useQuery({
    ...rentalBoardQuery(actor),
  });
  const [search, setSearch] = useState('');
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const requestDetail = useRef<HTMLElement>(null);
  useEffect(() => {
    if (selectedRequestId) requestDetail.current?.focus();
  }, [selectedRequestId]);
  const catalog = office && (view === 'types' || (role === 'ADMIN' && view === 'all'));
  const [expanded, setExpanded] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [approval, setApproval] = useState<{ id: string; unit: string; fee: number } | null>(null);
  const approvalConfirmButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (approval) approvalConfirmButton.current?.focus();
  }, [approval]);
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    variant: 'danger' | 'primary';
    payload: Record<string, unknown>;
    resetForm?: HTMLFormElement;
  } | null>(null);
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => request(path, body, true, 'POST'),
    onSuccess: async (_, body) => {
      setNotice(
        body.action === 'request'
          ? 'Đã gửi hồ sơ. Chỉ thanh toán khi được duyệt.'
          : body.action === 'approve'
            ? 'Đã duyệt và giữ tủ trong 24 giờ để khách thanh toán.'
            : body.action === 'reject'
              ? 'Đã từ chối yêu cầu và lưu lý do.'
              : 'Đã cập nhật.',
      );
      await Promise.all(
        [
          key,
          ['current-kiosk-application'],
          ['seller-kiosks'],
          ['kiosk-rental-offers'],
          ['operations-kiosk-applications'],
          ['available-kiosks-inventory'],
          ['rental-deadline'],
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
    onError: (error) => {
      setNotice(error.message);
      void data.refetch();
    },
  });
  const submit =
    (action: string, id?: string, extra = {}) =>
    (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (save.isPending) return;
      const fields = Object.fromEntries(new FormData(e.currentTarget));
      const selectedAction = action || String(fields.action || '');
      if (selectedAction === 'reject' && !String(fields.reason ?? '').trim()) {
        setNotice('Hãy nhập lý do từ chối.');
        return;
      }
      if (selectedAction === 'request' && (!fields.lat || !fields.lng)) {
        setNotice('Chọn địa chỉ từ danh sách gợi ý để xác nhận vị trí.');
        return;
      }
      const form = e.currentTarget;
      const payload: Record<string, unknown> = { ...fields, ...extra, id, action: selectedAction };
      const shouldReset = action === 'add' || (action === 'type' && !id);

      if (['RETIRED', 'cancel', 'STOCK', 'add', 'REPAIR', 'reject', 'type'].includes(action)) {
        const dialogMeta: Record<
          string,
          {
            title: string;
            description: string;
            confirmLabel: string;
            variant: 'danger' | 'primary';
          }
        > = {
          STOCK: {
            title: 'Đưa tủ về kho cho thuê?',
            description: 'Đã kiểm tra, xóa cấu hình của khách cũ và sẵn sàng cho thuê lại?',
            confirmLabel: 'Đưa vào kho',
            variant: 'primary',
          },
          add: {
            title: 'Nhập tủ vào kho?',
            description: `Nhập ${String(fields.count ?? '')} tủ vào kho?`,
            confirmLabel: 'Nhập kho',
            variant: 'primary',
          },
          reject: {
            title: 'Từ chối yêu cầu thuê?',
            description: 'Yêu cầu sẽ bị từ chối kèm lý do bạn đã nhập.',
            confirmLabel: 'Từ chối',
            variant: 'danger',
          },
          cancel: {
            title: 'Hủy yêu cầu thuê?',
            description: 'Yêu cầu đang chờ duyệt sẽ bị hủy.',
            confirmLabel: 'Hủy yêu cầu',
            variant: 'danger',
          },
          RETIRED: {
            title: 'Ngừng khai thác tủ?',
            description: 'Tủ sẽ được chuyển sang trạng thái ngừng khai thác.',
            confirmLabel: 'Ngừng khai thác',
            variant: 'danger',
          },
          REPAIR: {
            title: 'Chuyển tủ sang bảo trì?',
            description: 'Tủ sẽ tạm ngưng cho thuê cho đến khi kiểm tra xong.',
            confirmLabel: 'Chuyển bảo trì',
            variant: 'primary',
          },
          type: {
            title: id ? 'Lưu thông tin loại tủ?' : 'Tạo loại tủ mới?',
            description: 'Xác nhận lưu thay đổi này?',
            confirmLabel: id ? 'Lưu thay đổi' : 'Tạo loại tủ',
            variant: 'primary',
          },
        };
        setPendingConfirm({
          ...dialogMeta[action],
          payload,
          resetForm: shouldReset ? form : undefined,
        });
        return;
      }

      setNotice('');
      save.mutate(payload, {
        onSuccess: () => {
          if (shouldReset) {
            form.reset();
            const details = form.closest('details');
            if (details) details.open = false;
          }
        },
      });
    };
  if (data.isPending)
    return (
      <p role="status">
        {view === 'requests' ? 'Đang tải yêu cầu thuê…' : 'Đang kiểm tra kho tủ…'}
      </p>
    );

  if (!data.data?.types)
    return (
      <div>
        <span role="alert">
          {view === 'requests' ? 'Chưa tải được yêu cầu thuê.' : 'Chưa tải được kho tủ.'}
        </span>{' '}
        <button type="button" onClick={() => data.refetch()}>
          Thử lại
        </button>
      </div>
    );
  const { types, units, requests, configured } = data.data;
  const waiting = requests.filter((r) => r.state === 'WAITING');
  if (view === 'requests' && !waiting.length && !data.isError)
    return notice ? <p role={save.isError ? 'alert' : 'status'}>{notice}</p> : null;

  const matching = waiting.filter((r) =>
    [r.shop, r.typeName, r.name, r.phone, r.address]
      .join(' ')
      .toLocaleLowerCase('vi')
      .includes(search.trim().toLocaleLowerCase('vi')),
  );
  const planFields = (p?: Plan) => (
    <>
      <label>
        Tên loại tủ
        <input name="name" defaultValue={p?.name} minLength={2} maxLength={100} required />
      </label>
      {!p && (
        <label>
          Số ô mỗi tủ
          <input type="number" min="1" max="50" name="slots" required />
        </label>
      )}
      <label>
        Giá thuê 12 tháng (đ)
        <input name="fee" type="number" min="1" defaultValue={p?.fee} required />
      </label>
      <label>
        Mô tả
        <input name="description" maxLength={500} defaultValue={p?.description ?? ''} />
      </label>
      <label>
        Đường dẫn ảnh
        <input name="image" type="url" pattern="https://.*" defaultValue={p?.image ?? ''} />
      </label>
      {p && (
        <label>
          Nhận đăng ký
          <select name="enabled" defaultValue={String(p.enabled)}>
            <option value="true">Đang mở</option>
            <option value="false">Tạm ngừng</option>
          </select>
        </label>
      )}
      <button>{p ? 'Lưu thay đổi' : 'Tạo loại tủ'}</button>
    </>
  );
  return (
    <section
      className={catalog ? 'rent-board type-catalog' : 'rent-board'}
      data-view={view}
      aria-label={
        view === 'requests'
          ? 'Yêu cầu thuê kiosk'
          : office
            ? 'Kho và giá thuê'
            : 'Chọn loại tủ thuê'
      }
    >
      <header>
        {view === 'requests' ? (
          <h3>Yêu cầu thuê chờ duyệt ({waiting.length})</h3>
        ) : catalog ? (
          <h3>{types.length} loại tủ</h3>
        ) : (
          <h2>{office ? 'Kho và giá thuê' : 'Thuê theo loại tủ'}</h2>
        )}
        <button
          type="button"
          onClick={() => {
            void data.refetch();
            void queryClient.invalidateQueries({ queryKey: ['current-kiosk-application'] });
          }}
        >
          {catalog && <RefreshCw size={15} aria-hidden="true" />} Làm mới
        </button>
      </header>
      {view === 'requests' && data.isError && (
        <p role="alert">Chưa cập nhật được yêu cầu thuê. Vui lòng làm mới.</p>
      )}
      {view === 'requests' && (waiting.length > 1 || search) && (
        <label className="request-search">
          Tìm yêu cầu
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tên shop, địa chỉ, loại tủ hoặc số điện thoại"
          />
        </label>
      )}
      {view === 'requests' && waiting.length > 0 && !matching.length && (
        <p role="status">Không có yêu cầu phù hợp.</p>
      )}
      {notice && <p role={save.isError ? 'alert' : 'status'}>{notice}</p>}
      {manage && view === 'all' && (
        <p className="rental-stock-guide">
          Dùng Tạo kiosk mới để chọn loại tủ và nhập số lượng vào kho. Hệ thống tự chia ô khi đăng
          ký thuê.
        </p>
      )}
      <fieldset disabled={save.isPending || data.isFetching}>
        {office && view !== 'requests' && !onCreate && (
          <details>
            <summary>＋ Thêm loại tủ</summary>
            <form onSubmit={submit('type')}>{planFields()}</form>
          </details>
        )}
        {manage && view !== 'requests' && types.length === 0 && (
          <p>Chưa có loại tủ. Bấm Tạo kiosk mới để khai báo loại và nhập kho.</p>
        )}
        {!office && requests[0]?.state === 'REJECTED' && (
          <p>Hồ sơ trước bị từ chối. {requests[0].reason}</p>
        )}
        {!office && requests[0]?.state === 'EXPIRED' && (
          <p>Đã hết thời gian giữ tủ. Bạn có thể đăng ký lại.</p>
        )}
        {view === 'requests' && matching.length > 0 && (
          <WorkspaceTable label="Danh sách yêu cầu thuê chờ duyệt">
            <table className="rent-requests-table" aria-label="Yêu cầu thuê chờ duyệt">
              <thead>
                <tr>
                  <th scope="col">Shop</th>
                  <th scope="col">Loại tủ</th>
                  <th scope="col">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {matching.map((r) => (
                  <tr key={r.id}>
                    <td>{r.shop || 'Chưa có tên shop'}</td>
                    <td>{r.typeName}</td>
                    <td>
                      <button
                        type="button"
                        aria-expanded={selectedRequestId === r.id}
                        aria-controls={
                          selectedRequestId === r.id ? 'rental-request-detail' : undefined
                        }
                        onClick={() =>
                          setSelectedRequestId(selectedRequestId === r.id ? null : r.id)
                        }
                      >
                        {selectedRequestId === r.id ? 'Thu gọn' : 'Xem yêu cầu'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </WorkspaceTable>
        )}
        {(view === 'types'
          ? []
          : view === 'requests'
            ? matching.filter((r) => r.id === selectedRequestId)
            : matching
        ).map((r) => {
          const t = types.find((p) => p.id === r.typeId);
          const located =
            Boolean(r.address?.trim()) &&
            r.lat != null &&
            r.lng != null &&
            Number.isFinite(Number(r.lat)) &&
            Number.isFinite(Number(r.lng));
          const stock = units.filter((k) => k.typeId === r.typeId && k.state === 'STOCK');
          const unitForApproval =
            approval?.id === r.id && approval.fee === t?.fee
              ? stock.find((k) => k.id === approval.unit)
              : undefined;

          return (
            <article
              className="rent-request"
              key={r.id}
              id={view === 'requests' ? 'rental-request-detail' : undefined}
              aria-label={view === 'requests' ? 'Chi tiết yêu cầu thuê' : undefined}
              ref={view === 'requests' ? requestDetail : undefined}
              tabIndex={view === 'requests' ? -1 : undefined}
            >
              <div className="rent-request-head">
                <strong>{r.shop}</strong>
                <span>{r.typeName}</span>
              </div>
              <dl>
                <div>
                  <dt>Liên hệ</dt>
                  <dd>{r.phone}</dd>
                </div>
                <div>
                  <dt>Địa chỉ đăng ký</dt>
                  <dd>{r.address}</dd>
                </div>
                {r.region && (
                  <div>
                    <dt>Khu vực</dt>
                    <dd>{r.region}</dd>
                  </div>
                )}
                {r.name && (
                  <div>
                    <dt>Tên tủ đăng ký</dt>
                    <dd>{r.name}</dd>
                  </div>
                )}
                <div>
                  <dt>Cấu hình ban đầu</dt>
                  <dd>
                    {r.walk} bán tại chỗ{t && ' · ' + (t.slots - r.walk) + ' đặt trước'}
                  </dd>
                </div>
                {t && (
                  <div>
                    <dt>Phí thuê 12 tháng</dt>
                    <dd>{price(t.fee)}</dd>
                  </div>
                )}
              </dl>
              {r.note && <p>{r.note}</p>}
              {manage && (
                <>
                  <details
                    onToggle={(event) => {
                      if (!event.currentTarget.open && approval?.id === r.id) setApproval(null);
                    }}
                  >
                    <summary>Duyệt và cấp tủ</summary>
                    {stock.length && t?.enabled ? (
                      <form
                        key={t.fee}
                        onSubmit={(event) => {
                          event.preventDefault();
                          if (!located || save.isPending || data.isFetching) return;
                          const unit = new FormData(event.currentTarget).get('unit');
                          if (typeof unit !== 'string' || !stock.some((k) => k.id === unit)) return;
                          setNotice('');
                          if (unitForApproval?.id === unit) {
                            save.mutate({ action: 'approve', id: r.id, unit, fee: t.fee });
                            setApproval(null);
                          } else {
                            setApproval({ id: r.id, unit, fee: t.fee });
                          }
                        }}
                      >
                        <label>
                          Tủ trong kho
                          <select
                            name="unit"
                            required
                            onChange={() => {
                              if (approval?.id === r.id) setApproval(null);
                            }}
                          >
                            <option value="">Chọn mã tủ</option>
                            {stock.map((k) => (
                              <option key={k.id} value={k.id}>
                                {k.code}
                              </option>
                            ))}
                          </select>
                        </label>
                        {!located && (
                          <p role="status">
                            Hồ sơ thiếu vị trí lắp đặt. Hãy từ chối và yêu cầu người đăng ký chọn
                            địa chỉ trên bản đồ rồi gửi lại.
                          </p>
                        )}
                        {unitForApproval && located ? (
                          <div className="rent-approval-confirm">
                            <p role="status">
                              Giữ tủ <strong>{unitForApproval.code}</strong> cho{' '}
                              <strong>{r.shop}</strong> trong 24 giờ để thanh toán{' '}
                              <strong>{price(t.fee)}</strong>.
                            </p>
                            <div className="rent-approval-confirm-actions">
                              <button
                                type="button"
                                className="rent-approval-back"
                                onClick={(event) => {
                                  event.currentTarget.form?.querySelector('select')?.focus();
                                  setApproval(null);
                                }}
                              >
                                Quay lại
                              </button>
                              <button type="submit" ref={approvalConfirmButton}>
                                Giữ tủ và mời thanh toán
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button type="submit" disabled={!located || save.isPending}>
                            Duyệt · {t.fee.toLocaleString('vi-VN')} đ / năm
                          </button>
                        )}
                      </form>
                    ) : (
                      <p>
                        {t?.enabled
                          ? 'Đã hết tủ loại này. Nhập thêm tủ vào kho trước khi duyệt.'
                          : 'Loại tủ đang tạm ngừng nhận đăng ký.'}
                      </p>
                    )}
                  </details>
                  <details>
                    <summary>Từ chối</summary>
                    <form onSubmit={submit('reject', r.id)}>
                      <label>
                        Lý do
                        <input
                          name="reason"
                          required
                          maxLength={500}
                          pattern=".*\S.*"
                          placeholder="Nêu lý do để người thuê có thể sửa hồ sơ"
                        />
                      </label>
                      <button>Gửi lý do</button>
                    </form>
                  </details>
                </>
              )}
              {!office && (
                <form onSubmit={submit('cancel', r.id)}>
                  <button>Hủy yêu cầu</button>
                </form>
              )}
            </article>
          );
        })}
        {!office && configured && !waiting.length && (
          <p>
            Chọn loại tủ và gửi địa chỉ mong muốn. Khi được duyệt, bạn có 24 giờ để thanh toán theo
            giá đã chốt.
          </p>
        )}
        {!office &&
          requests
            .filter((r) => r.state === 'APPROVED' && r.status === 'AWAITING_PAYMENT')
            .map((r) => (
              <p key={r.id}>
                Đã duyệt thuê {r.typeName}. <a href="/thue-kiosk">Mở hồ sơ để thanh toán</a>
                {r.deadline && (
                  <> · Hạn thanh toán {new Date(r.deadline).toLocaleString('vi-VN')}</>
                )}
              </p>
            ))}
        {catalog && (
          <div className="type-register">
            {types.length > 0 && (
              <div className="type-columns" aria-hidden="true">
                <span>Loại tủ</span>
                <span>Giá thuê / năm</span>
                <span>Còn trong kho</span>
                <span>Thao tác</span>
              </div>
            )}
            {types.map((p) => {
              const stock = units.filter((k) => k.typeId === p.id);
              const open = expanded === p.id;
              return (
                <article key={p.id} id={'rental-type-' + p.id}>
                  <div className="type-columns">
                    <div className="type-title">
                      <strong>{p.name}</strong>
                      <small>{p.slots} ô</small>
                    </div>
                    <span className="type-price">
                      {price(p.fee)}
                      <small> / năm</small>
                    </span>
                    <span className="type-availability" data-ready={p.enabled && p.available > 0}>
                      {!p.enabled ? 'Tạm ngừng' : p.available > 0 ? p.available + ' tủ' : 'Hết tủ'}
                    </span>
                    <div className="type-actions">
                      <button
                        type="button"
                        className="type-edit"
                        aria-expanded={open}
                        aria-controls={'edit-type-' + p.id}
                        aria-label={(open ? 'Thu gọn ' : 'Giá và thông tin ') + p.name}
                        onClick={() => setExpanded(open ? null : p.id)}
                      >
                        {open ? 'Đóng' : 'Chi tiết'}
                        <ChevronDown size={14} aria-hidden="true" />
                      </button>
                      {manage && onCreate && (
                        <button type="button" onClick={() => onCreate(p.id)}>
                          <Plus size={15} aria-hidden="true" />
                          Nhập kho
                        </button>
                      )}
                    </div>
                  </div>
                  <div id={'edit-type-' + p.id} hidden={!open}>
                    {!manage && (
                      <div className="admin-unit-list">
                        <strong>Danh sách tủ ({stock.length})</strong>
                        {Object.entries(labels).map(([state, title]) => {
                          const group = stock.filter((k) => k.state === state);
                          return (
                            group.length > 0 && (
                              <details key={state}>
                                <summary>
                                  {title} ({group.length})
                                </summary>
                                {group.map((k) => (
                                  <div key={k.id}>
                                    {k.code} · {k.name}
                                  </div>
                                ))}
                              </details>
                            )
                          );
                        })}
                      </div>
                    )}
                    {p.image?.startsWith('https://') && (
                      <div
                        className="rent-photo"
                        style={{ backgroundImage: 'url(' + JSON.stringify(p.image) + ')' }}
                      />
                    )}
                    <form key={p.fee} onSubmit={submit('type', p.id)}>
                      {planFields(p)}
                    </form>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {!catalog && view !== 'requests' && (office || !waiting.length) && (
          <div className="rent-plans">
            {types.map((p) => {
              const list = units.filter((k) => k.typeId === p.id);
              return (
                <article key={p.id} id={`rental-type-${p.id}`}>
                  {p.image?.startsWith('https://') && (
                    <div
                      className="rent-photo"
                      style={{ backgroundImage: 'url(' + JSON.stringify(p.image) + ')' }}
                    />
                  )}
                  <strong>
                    {p.name} · {p.slots} ô
                  </strong>
                  <p>{p.description}</p>
                  <b>{price(p.fee)} / năm</b>
                  <p className={!p.available ? 'rent-none' : ''}>
                    {!p.enabled
                      ? 'Tạm ngừng'
                      : p.available
                        ? 'Còn ' + p.available + ' tủ'
                        : 'Hết hàng'}
                  </p>
                  {office ? (
                    <>
                      <details>
                        <summary>Giá và thông tin</summary>
                        <form key={p.fee} onSubmit={submit('type', p.id)}>
                          {planFields(p)}
                        </form>
                      </details>
                      {manage &&
                        (view === 'all' || onCreate) &&
                        (onCreate ? (
                          <button type="button" onClick={() => onCreate(p.id)}>
                            Nhập kho
                          </button>
                        ) : (
                          <details>
                            <summary>＋ Nhập kho</summary>
                            <form onSubmit={submit('add', p.id)}>
                              <label>
                                Số tủ mới
                                <input type="number" min="1" max="50" name="count" required />
                              </label>
                              <button>Nhập kho</button>
                            </form>
                          </details>
                        ))}
                      {view === 'all' && (
                        <details>
                          <summary>Danh sách tủ ({list.length})</summary>
                          {Object.entries(labels).map(([state, title]) => {
                            const group = list.filter((k) => k.state === state);
                            return group.length ? (
                              <details key={state}>
                                <summary>
                                  {title} ({group.length})
                                </summary>
                                {group.map((k) => (
                                  <div key={k.id}>
                                    {k.code} · {k.name}
                                    {manage &&
                                      ['STOCK', 'INSPECTION', 'REPAIR'].includes(k.state) && (
                                        <form
                                          onSubmit={(e) => {
                                            const action = new FormData(e.currentTarget).get(
                                              'action',
                                            );
                                            submit(String(action), k.id)(e);
                                          }}
                                        >
                                          <select
                                            aria-label="Thao tác"
                                            name="action"
                                            required
                                            defaultValue=""
                                          >
                                            <option value="">Chọn thao tác</option>
                                            {['STOCK', 'REPAIR', 'RETIRED']
                                              .filter((v) => v !== k.state)
                                              .map((v) => (
                                                <option key={v} value={v}>
                                                  {v === 'STOCK'
                                                    ? 'Kiểm tra đạt, nhập kho'
                                                    : labels[v]}
                                                </option>
                                              ))}
                                          </select>
                                          <button>Lưu</button>
                                        </form>
                                      )}
                                  </div>
                                ))}
                              </details>
                            ) : null;
                          })}
                        </details>
                      )}
                    </>
                  ) : p.enabled && p.available > 0 ? (
                    <details>
                      <summary>Đăng ký thuê</summary>
                      <form onSubmit={submit('request', p.id, { walk: Math.floor(p.slots / 2) })}>
                        <label>
                          Tên tủ mong muốn
                          <input name="name" minLength={2} placeholder={p.name} />
                        </label>
                        <RentalApprovalLocation />
                        <label>
                          Điện thoại
                          <input name="phone" type="tel" pattern="0[35789][0-9]{8}" required />
                        </label>
                        <p>
                          Mặc định {Math.floor(p.slots / 2)} ô bán tại chỗ ·{' '}
                          {Math.ceil(p.slots / 2)} ô đặt trước. Sau khi nhận tủ, chủ shop có thể tự
                          đổi loại ô trống.
                        </p>
                        {role === 'CUSTOMER' &&
                          Object.entries({
                            shop: 'Tên shop',
                            email: 'Email',
                            bank: 'Ngân hàng',
                            holder: 'Chủ tài khoản',
                            account: 'Số tài khoản',
                          }).map(([name, title]) => (
                            <label key={name}>
                              {title}
                              <input name={name} required />
                            </label>
                          ))}
                        <label>
                          Ghi chú
                          <input name="note" maxLength={500} />
                        </label>
                        <button>Gửi hồ sơ chờ duyệt</button>
                      </form>
                    </details>
                  ) : (
                    <button disabled>Hết hàng</button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </fieldset>
      {!office && !configured && <p>Chưa có loại tủ cho thuê. Vui lòng quay lại sau.</p>}
      <ConfirmDialog
        open={!!pendingConfirm}
        title={pendingConfirm?.title ?? ''}
        description={pendingConfirm?.description ?? ''}
        confirmLabel={pendingConfirm?.confirmLabel ?? 'Xác nhận'}
        variant={pendingConfirm?.variant ?? 'primary'}
        pending={save.isPending}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          if (!pendingConfirm) return;
          const { payload, resetForm } = pendingConfirm;
          setNotice('');
          save.mutate(payload, {
            onSuccess: () => {
              if (resetForm) {
                resetForm.reset();
                const details = resetForm.closest('details');
                if (details) details.open = false;
              }
              setPendingConfirm(null);
            },
            onError: () => setPendingConfirm(null),
          });
        }}
      />
    </section>
  );
}
