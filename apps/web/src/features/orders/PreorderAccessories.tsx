import type { QuotedPreorderAccessory, WebOrder } from './orders.types';
import { money } from './orders.utils';
import styles from './preorder-accessories.module.css';

export function PreorderAccessories({
  row,
  showTotal = false,
  totalLabel = 'Tổng báo giá đã gửi',
  compact = false,
  tableView = false,
}: {
  row: WebOrder;
  showTotal?: boolean;
  totalLabel?: string;
  compact?: boolean;
  tableView?: boolean;
}) {
  const requested = row.requestedAccessories ?? [];
  const quoted = row.quotedAccessories ?? [];
  const bouquetName = row.productName?.trim() || 'Bó hoa';
  const hasBreakdown = row.quotedPrice != null && row.quotedFlowerPrice != null;
  const hasTotal = showTotal && row.quotedPrice != null;
  if (!requested.length && !quoted.length && !hasTotal) return null;

  const reductions = hasBreakdown
    ? requested.flatMap(({ accessoryId, name, quantity }) => {
        const accepted = Number(
          quoted.find((item) => item.accessoryId === accessoryId)?.quantity ?? 0,
        );
        return accepted < Number(quantity) ? [{ accessoryId, name, quantity, accepted }] : [];
      })
    : [];

  return (
    <section
      className={styles.section}
      aria-label={hasBreakdown || hasTotal ? 'Chi tiết báo giá' : 'Phụ kiện khách yêu cầu'}
    >
      <strong>{hasBreakdown || hasTotal ? 'Chi tiết báo giá' : 'Phụ kiện khách yêu cầu'}</strong>
      {hasBreakdown ? (
        <>
          {tableView ? (
            <table className={styles.breakdownTable}>
              <caption className="sr-only">Các hạng mục trong báo giá</caption>
              <thead>
                <tr>
                  <th scope="col">Hạng mục</th>
                  <th scope="col">SL</th>
                  <th scope="col">Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">{bouquetName}</th>
                  <td>1</td>
                  <td>{money(Number(row.quotedFlowerPrice))}</td>
                </tr>
                {quoted.map(({ accessoryId, name, quantity, unitPrice, lineTotal }) => (
                  <tr key={accessoryId}>
                    <th scope="row">
                      {name}
                      <small>Đơn giá {money(Number(unitPrice))}</small>
                    </th>
                    <td>{quantity}</td>
                    <td>{money(Number(lineTotal))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <dl className={styles.lines}>
              <div>
                <dt>{bouquetName}</dt>
                <dd>{money(Number(row.quotedFlowerPrice))}</dd>
              </div>
              {quoted.map(({ accessoryId, name, quantity, unitPrice, lineTotal }) => (
                <div key={accessoryId}>
                  <dt>
                    {name}{' '}
                    {(!compact || Number(quantity) !== 1) && (
                      <small>
                        {quantity} × {money(Number(unitPrice))}
                      </small>
                    )}
                  </dt>
                  <dd>{money(Number(lineTotal))}</dd>
                </div>
              ))}
              {!compact && (requested.length > 0 || quoted.length > 0) && (
                <div className={styles.subtotal}>
                  <dt>Tổng phụ kiện</dt>
                  <dd>{money(Number(row.quotedAccessoryTotal ?? 0))}</dd>
                </div>
              )}
            </dl>
          )}
          {tableView && (requested.length > 0 || quoted.length > 0) && (
            <div className={styles.accessorySubtotal}>
              <span>Tổng phụ kiện</span>
              <span>{money(Number(row.quotedAccessoryTotal ?? 0))}</span>
            </div>
          )}
          {reductions.length > 0 && (
            <div
              className={styles.adjustments}
              data-history={compact && Boolean(row.orderId) ? true : undefined}
            >
              <strong>
                {compact && row.orderId
                  ? 'Điều chỉnh phụ kiện trong báo giá'
                  : 'Thay đổi so với yêu cầu'}
              </strong>
              <ul>
                {reductions.map(({ accessoryId, name, quantity, accepted }) => (
                  <li key={accessoryId}>
                    {name}: {accepted ? `shop nhận ${accepted}/${quantity}` : 'shop không nhận'}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : requested.length > 0 ? (
        <ul>
          {requested.map(({ accessoryId, name, quantity }) => (
            <li key={accessoryId}>
              {name} × {quantity}
            </li>
          ))}
        </ul>
      ) : null}
      {hasTotal && (
        <dl className={`${styles.lines} ${tableView ? styles.paymentTotal : styles.subtotal}`}>
          <div>
            <dt>
              <strong>{totalLabel}</strong>
            </dt>
            <dd>
              <strong>{money(Number(row.quotedPrice))}</strong>
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}

export function PreorderPackingList({ items }: { items?: QuotedPreorderAccessory[] }) {
  if (!items?.length) return null;
  return (
    <section className={styles.section} aria-label="Phụ kiện cần đóng gói">
      <strong>Phụ kiện cần đóng gói</strong>
      <ul>
        {items.map(({ accessoryId, name, quantity }) => (
          <li key={accessoryId}>
            {name} × {quantity}
          </li>
        ))}
      </ul>
      <p>Đặt tất cả phụ kiện vào cùng ô với bó hoa.</p>
    </section>
  );
}
