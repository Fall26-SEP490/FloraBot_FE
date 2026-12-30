import type { Area, Board } from './rental-board.api';
export function AreaPanel({
  board,
  save,
}: {
  board: Board;
  save: (body: Record<string, unknown>) => void;
}) {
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
  function route(id: string, action: string, areaId?: string | null) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save({ action, id, areaId: new FormData(e.currentTarget).get('areaId') });
        }}
      >
        <select aria-label="Khu vực tiếp nhận" name="areaId" required defaultValue="">
          <option value="">Chọn khu vực</option>
          {areas
            .filter((a) => a.managerId && a.id !== areaId)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
        </select>
        <button>
          {action !== 'transfer' ? 'Giao hồ sơ' : areaId ? 'Chuyển kho' : 'Gán khu vực'}
        </button>
      </form>
    );
  }
  return (
    <section className="area-panel">
      <h3>Khu vực & phân công</h3>
      <p>
        Mỗi khu vực có một quản lý chính. Khi đổi quản lý, toàn bộ tủ trong khu vực được bàn giao
        cho người mới.
      </p>
      {!areas.length && (
        <p>
          Trước khi mở thuê theo khu vực, hãy kiểm tra tủ và hồ sơ cũ. Sau khi tạo khu vực đầu tiên,
          chỉ tủ đã phân vùng mới được cho thuê mới.
        </p>
      )}
      <details key={areas.length}>
        <summary>＋ Thêm khu vực</summary>
        {form()}
      </details>
      {areas.map((a) => (
        <details key={JSON.stringify(a)}>
          <summary>
            {a.name} · {staff.find((s) => s.id === a.managerId)?.name ?? 'Chưa có quản lý'} ·{' '}
            {Object.values(a.stock).reduce((n, x) => n + x, 0)} tủ trống
          </summary>
          {form(a)}
        </details>
      ))}
      <details>
        <summary>
          Phân kho và điều chuyển · {board.units.filter((k) => !k.areaId).length} tủ chưa phân vùng
        </summary>
        {board.units.map((k) => (
          <article key={k.id}>
            <strong>
              {k.code} · {k.name}
            </strong>
            <p>{areas.find((a) => a.id === k.areaId)?.name ?? 'Chưa phân vùng'}</p>
            {(!k.areaId || k.state === 'STOCK') && route(k.id, 'transfer', k.areaId)}
          </article>
        ))}
      </details>
      {board.unrouted?.map((r) => (
        <article key={r.id}>
          Hồ sơ cũ · {r.shop} · {r.address}
          {route(r.id, 'legacy')}
        </article>
      ))}
      {board.requests
        .filter((r) => !r.areaId && r.state === 'WAITING')
        .map((r) => (
          <article key={r.id}>
            {r.shop} · {r.address}
            {route(r.id, 'route')}
          </article>
        ))}
    </section>
  );
}
