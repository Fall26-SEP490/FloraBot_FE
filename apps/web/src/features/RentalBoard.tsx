'use client';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { request, queryClient } from '@/shared/lib/api';
import './rental-board.css';

type Plan = {
  id: string;
  name: string;
  slots: number;
  fee: number;
  available: number;
  enabled: boolean;
  image?: string;
  description?: string;
};
type Unit = { id: string; name: string; code: string; typeId: string; state: string };
type Booking = {
  id: string;
  shop: string;
  typeId: string;
  typeName: string;
  name: string;
  phone: string;
  address: string;
  note: string;
  walk: number;
  state: string;
  reason: string;
  status: string;
  deadline: string;
};
type Board = { types: Plan[]; units: Unit[]; requests: Booking[]; configured: boolean };
const labels: Record<string, string> = {
  STOCK: 'Trong kho',
  RESERVED: 'Đã giữ',
  RENTED: 'Đang thuê',
  REPAIR: 'Bảo trì',
  INSPECTION: 'Chờ kiểm tra',
  RETIRED: 'Ngừng dùng',
};
const price = (n: number) => n.toLocaleString('vi-VN') + ' đ';
const path = '/kiosk-rentals';
export default function RentalBoard({
  role,
  actor,
  children,
}: {
  role: string;
  actor: string;
  children?: ReactNode;
}) {
  const manage = role === 'OPERATIONS_MANAGER',
    office = manage || role === 'ADMIN';
  const key = ['rental-board', actor];
  const data = useQuery({
    queryKey: key,
    queryFn: () => request<Board>(path),
    refetchInterval: 30000,
  });
  const [notice, setNotice] = useState('');
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => request(path, body, true, 'POST'),
    onSuccess: async (_, body) => {
      setNotice(
        body.action === 'request' ? 'Đã gửi hồ sơ. Chỉ thanh toán khi được duyệt.' : 'Đã cập nhật.',
      );
      await Promise.all(
        [key, ['current-kiosk-application'], ['seller-kiosks'], ['kiosk-rental-offers']].map(
          (queryKey) => queryClient.invalidateQueries({ queryKey }),
        ),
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
      if (
        ['approve', 'RETIRED', 'cancel', 'STOCK', 'add', 'REPAIR', 'reject', 'type'].includes(
          action,
        ) &&
        !window.confirm(
          action === 'STOCK'
            ? 'Đã kiểm tra, xóa cấu hình của khách cũ và sẵn sàng cho thuê lại?'
            : action === 'approve'
              ? 'Giữ tủ đã chọn trong 24 giờ và mời khách thanh toán?'
              : action === 'add'
                ? 'Nhập ' + fields.count + ' tủ vào kho?'
                : 'Xác nhận thay đổi này?',
        )
      )
        return;
      const form = e.currentTarget;
      setNotice('');
      save.mutate(
        { ...fields, ...extra, id, action },
        {
          onSuccess: () => {
            if (action === 'add' || (action === 'type' && !id)) form.reset();
          },
        },
      );
    };
  if (data.isPending) return <p>Đang kiểm tra kho tủ…</p>;
  if (!data.data?.types && children && !data.isError) return <>{children}</>;
  if (!data.data?.types)
    return (
      <div>
        Chưa tải được kho tủ.{' '}
        <button type="button" onClick={() => data.refetch()}>
          Thử lại
        </button>
      </div>
    );
  const { types, units, requests, configured } = data.data;
  const waiting = requests.filter((r) => r.state === 'WAITING');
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
    <section className="rent-board">
      <header>
        <h2>{office ? 'Kho và giá thuê' : 'Thuê theo loại tủ'}</h2>
        <button
          type="button"
          onClick={() => {
            void data.refetch();
            void queryClient.invalidateQueries({ queryKey: ['current-kiosk-application'] });
          }}
        >
          Làm mới
        </button>
      </header>
      {notice && <p role="status">{notice}</p>}
      <fieldset disabled={save.isPending}>
        {office && (
          <details>
            <summary>＋ Thêm loại tủ</summary>
            <form onSubmit={submit('type')}>{planFields()}</form>
          </details>
        )}
        {!office && requests[0]?.state === 'REJECTED' && (
          <p>Hồ sơ trước bị từ chối. {requests[0].reason}</p>
        )}
        {!office && requests[0]?.state === 'EXPIRED' && (
          <p>Đã hết thời gian giữ tủ. Bạn có thể đăng ký lại.</p>
        )}
        {waiting.map((r) => {
          const t = types.find((p) => p.id === r.typeId);
          const stock = units.filter((k) => k.typeId === r.typeId && k.state === 'STOCK');
          return (
            <article key={r.id}>
              <strong>
                Chờ duyệt · {r.typeName} · {r.shop}
              </strong>
              <p>
                {r.name || r.typeName} · {r.phone} · {r.address}
              </p>
              <p>
                {r.walk} ô bán tại chỗ · {(t?.slots ?? r.walk) - r.walk} ô đặt trước
              </p>
              <p>{r.note}</p>
              {manage && (
                <>
                  <details>
                    <summary>Duyệt và cấp tủ</summary>
                    {stock.length && t?.enabled ? (
                      <form key={t.fee} onSubmit={submit('approve', r.id, { fee: t.fee })}>
                        <label>
                          Tủ trong kho
                          <select name="unit" required>
                            <option value="">Chọn mã tủ</option>
                            {stock.map((k) => (
                              <option key={k.id} value={k.id}>
                                {k.code}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Địa chỉ lắp đặt
                          <input name="address" defaultValue={r.address} required />
                        </label>
                        <label>
                          Khu vực
                          <input name="region" required />
                        </label>
                        <label>
                          Vĩ độ
                          <input type="number" name="lat" step="any" min="-90" max="90" required />
                        </label>
                        <label>
                          Kinh độ
                          <input
                            type="number"
                            name="lng"
                            step="any"
                            min="-180"
                            max="180"
                            required
                          />
                        </label>
                        <button>Duyệt · {price(t.fee)} / năm</button>
                      </form>
                    ) : (
                      <p>Chưa có tủ có thể cấp.</p>
                    )}
                  </details>
                  <details>
                    <summary>Từ chối</summary>
                    <form onSubmit={submit('reject', r.id)}>
                      <label>
                        Lý do
                        <input name="reason" required />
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
        {(office || !waiting.length) && (
          <div className="rent-plans">
            {types.map((p) => {
              const list = units.filter((k) => k.typeId === p.id);
              return (
                <article key={p.id}>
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
                      {manage && (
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
                      )}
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
                    </>
                  ) : p.available ? (
                    <details>
                      <summary>Đăng ký thuê</summary>
                      <form onSubmit={submit('request', p.id)}>
                        <label>
                          Tên tủ mong muốn
                          <input name="name" minLength={2} placeholder={p.name} />
                        </label>
                        <label>
                          Địa chỉ muốn lắp
                          <input name="address" required maxLength={200} />
                        </label>
                        <label>
                          Điện thoại
                          <input name="phone" type="tel" pattern="0[35789][0-9]{8}" required />
                        </label>
                        <label>
                          Phân chia ô
                          <select name="walk">
                            {Array.from({ length: p.slots + 1 }, (_, i) => (
                              <option value={i} key={i}>
                                {i} tại chỗ · {p.slots - i} đặt trước
                              </option>
                            ))}
                          </select>
                        </label>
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
        {role === 'SELLER' && units.length > 0 && (
          <details>
            <summary>Đổi tên tủ đang thuê</summary>
            {units.map((k) => (
              <form key={k.id} onSubmit={submit('rename', k.id)}>
                <label>
                  {k.code}
                  <input name="name" defaultValue={k.name} required maxLength={100} />
                </label>
                <button>Lưu tên</button>
              </form>
            ))}
          </details>
        )}
      </fieldset>
      {!office && !configured && !waiting.length && children}
    </section>
  );
}
