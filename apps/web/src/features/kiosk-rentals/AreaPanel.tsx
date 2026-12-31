import { useState } from 'react';
import { TablePagination } from '@/shared/components/DataTable';
import type { Area, Board } from './rental-board.api';
type Props = { board: Board; save: (body: Record<string, unknown>) => void };

export function AreaPanel({ board, save }: Props) {
  const { areas = [], staff = [] } = board;
  function form(a?: Area) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const d = new FormData(e.currentTarget);
          save({
            action: 'area',
            id: a?.id,
            name: d.get('name'),
            previousManagerId: a?.managerId,
            managerId: d.get('managerId'),
            technicians: d.getAll('tech'),
          });
        }}
      >
        <label>
          Tên khu vực
          <input
            required
            name="name"
            minLength={2}
            maxLength={100}
            placeholder="TP.HCM · Quận 7"
            defaultValue={a?.name}
          />
        </label>
        <label>
          Quản lý phụ trách
          <select name="managerId" defaultValue={a?.managerId ?? ''} required={!!a?.managerId}>
            <option value="">Chưa phân công · Tạm ngừng nhận hồ sơ</option>
            {staff
              .filter((s) => s.role === 'OPERATIONS_MANAGER')
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
        </label>
        <fieldset>
          <legend>Kỹ thuật viên có thể nhận việc</legend>
          {staff
            .filter((s) => s.role === 'TECHNICIAN')
            .map((s) => (
              <label key={s.id}>
                <input
                  type="checkbox"
                  name="tech"
                  value={s.id}
                  defaultChecked={a?.technicians?.includes(s.id)}
                />{' '}
                {s.name}
              </label>
            ))}
        </fieldset>
        <button>{a ? 'Lưu phân công' : 'Tạo khu vực'}</button>
      </form>
    );
  }

  return (
    <section className="area-panel">
      <h3>Khu vực & phân công ({areas.length})</h3>
      <p>
        Mỗi khu vực có một quản lý chính. Tủ mới thuộc kho đã chọn khi nhập. Đổi quản lý sẽ bàn giao
        toàn bộ tủ trong khu vực cho người mới.
      </p>
      {!areas.length && (
        <p className="rent-none">
          Sau khi tạo khu vực đầu tiên, chỉ tủ đã phân vùng mới được cho thuê mới. Hãy kiểm tra tủ
          cũ và hồ sơ thuê trước khi tạo.
        </p>
      )}
      <details key={areas.length}>
        <summary>＋ Thêm khu vực</summary>
        {form()}
      </details>
      {areas.map((a) => (
        <details key={JSON.stringify(a)}>
          <summary>
            <span className="area-info">
              <strong>{a.name}</strong>
              <span>
                {staff.find((s) => s.id === a.managerId)?.name ??
                  (a.managerId ? 'Cần đổi quản lý' : 'Chưa có quản lý')}
              </span>
              <span>{a.technicians?.length ?? 0} kỹ thuật viên</span>
              <span>{Object.values(a.stock).reduce((n, x) => n + x, 0)} tủ trống</span>
            </span>
          </summary>
          {form(a)}
        </details>
      ))}
    </section>
  );
}
export function StockMove({ board, save, transfer }: Props & { transfer: boolean }) {
  const { areas = [] } = board;
  const [source, setSource] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [ids, setIds] = useState<string[]>([]);
  const [dest, setDest] = useState('');
  const [review, setReview] = useState('');
  const eligible = board.units.filter((k) =>
    transfer ? k.areaId && k.state === 'STOCK' : !k.areaId,
  );
  const rows = eligible.filter(
    (k) =>
      (!source || source === k.areaId) &&
      (k.name + ' ' + k.code).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const current = Math.min(page, Math.max(1, Math.ceil(rows.length / 10)));
  const visible = rows.slice((current - 1) * 10, current * 10);
  const selected = visible.filter((k) => ids.includes(k.id));
  const targets = areas.filter((a) => a.managerId && !selected.some((k) => k.areaId === a.id));
  const target = targets.find((a) => a.id === dest);
  const signature = JSON.stringify([
    target?.id,
    target?.name,
    selected.map((k) => [k.id, k.areaId]),
  ]);
  function reset() {
    setIds([]);
    setDest('');
    setReview('');
  }
  return (
    <>
      <p>
        {transfer
          ? 'Chỉ chuyển tủ đang trống trong kho. Hãy hoàn tất công việc tại tủ trước khi chuyển.'
          : 'Chỉ cần gán khu vực một lần cho tủ cũ chưa có kho. Hợp đồng đang thuê được giữ nguyên.'}
      </p>
      <div className="region-tools">
        <label>
          Tìm tủ
          <input
            type="search"
            placeholder="Tên hoặc mã tủ"
            value={query}
            onChange={(e) => {
              reset();
              setQuery(e.target.value);
              setPage(1);
            }}
          />
        </label>
        {transfer && (
          <label>
            Kho hiện tại
            <select
              value={source}
              onChange={(e) => {
                reset();
                setSource(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả kho</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {!rows.length ? (
        <p>
          {query || source
            ? 'Không tìm thấy tủ phù hợp.'
            : transfer
              ? 'Chưa có tủ trống để điều chuyển.'
              : 'Không còn tủ chưa phân vùng.'}
        </p>
      ) : (
        <>
          {!transfer && (
            <label className="unit-choice">
              <input
                type="checkbox"
                checked={selected.length === visible.length}
                onChange={(e) => {
                  reset();
                  setIds(e.target.checked ? visible.map((k) => k.id) : []);
                }}
              />
              Chọn cả trang ({visible.length} tủ)
            </label>
          )}
          <div className="unit-choices">
            {visible.map((k) => (
              <label className="unit-choice" key={k.id}>
                <input
                  type={transfer ? 'radio' : 'checkbox'}
                  name="unit"
                  checked={ids.includes(k.id)}
                  onChange={(e) => {
                    reset();
                    setIds(
                      transfer
                        ? [k.id]
                        : e.target.checked
                          ? [...ids, k.id]
                          : ids.filter((id) => id !== k.id),
                    );
                  }}
                />
                <span>
                  <strong>{k.name}</strong> · {k.code}
                </span>
                {transfer && <span>{areas.find((a) => a.id === k.areaId)?.name}</span>}
              </label>
            ))}
          </div>
          <TablePagination
            centered
            page={current}
            pageSize={10}
            totalItems={rows.length}
            onPageChange={(p) => {
              reset();
              setPage(p);
            }}
            ariaLabel="Danh sách tủ theo khu vực"
          />
          {selected.length > 0 &&
            (targets.length ? (
              <div className="region-tools">
                <label>
                  {transfer ? 'Chuyển đến kho' : 'Khu vực tiếp nhận'}
                  <select
                    value={target?.id ?? ''}
                    onChange={(e) => {
                      setDest(e.target.value);
                      setReview('');
                    }}
                  >
                    <option value="">Chọn khu vực có quản lý</option>
                    {targets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
                {target && review === signature ? (
                  <>
                    <strong>
                      {transfer ? 'Chuyển' : 'Gán'} {selected.length} tủ đến {target.name}?
                    </strong>
                    <button type="button" onClick={() => setReview('')}>
                      Quay lại
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        save(
                          transfer
                            ? { action: 'transfer', id: selected[0].id, areaId: target.id }
                            : { action: 'assignUnits', units: selected, areaId: target.id },
                        );
                        reset();
                      }}
                    >
                      Xác nhận
                    </button>
                  </>
                ) : (
                  <button type="button" disabled={!target} onClick={() => setReview(signature)}>
                    {transfer ? 'Chuyển kho' : 'Gán khu vực'} ({selected.length} tủ)
                  </button>
                )}
              </div>
            ) : (
              <p>Chưa có khu vực khác có quản lý để nhận tủ.</p>
            ))}
        </>
      )}
    </>
  );
}
export function AreaRouting({ board, save }: Props) {
  const pending = [
    ...(board.unrouted ?? []).map((r) => ({ ...r, action: 'legacy' })),
    ...board.requests
      .filter((r) => !r.areaId && r.state === 'WAITING')
      .map((r) => ({ ...r, action: 'route' })),
  ];
  if (!pending.length) return null;
  return (
    <section className="area-panel">
      <h3>Hồ sơ chưa có khu vực ({pending.length})</h3>
      {pending.map((r) => (
        <article key={r.action + r.id}>
          <strong>{r.shop}</strong> · {r.address}
          <form
            className="region-tools"
            onSubmit={(e) => {
              e.preventDefault();
              save({
                action: r.action,
                id: r.id,
                areaId: new FormData(e.currentTarget).get('areaId'),
              });
            }}
          >
            <label>
              Khu vực tiếp nhận
              <select name="areaId" required defaultValue="">
                <option value="">Chọn khu vực có quản lý</option>
                {board.areas
                  ?.filter((a) => a.managerId)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </label>
            <button>Giao hồ sơ</button>
          </form>
        </article>
      ))}
    </section>
  );
}
