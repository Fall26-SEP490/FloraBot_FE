import { Button, CircleAlert, RefreshCw } from '@florabot/ui';
import type { KioskApplicationResponse } from '../../installations/installations.types';
import { KIOSK_STATUS_LABELS } from '../../installations/installations.constants';
import { ApplicationSummaryDetails } from './ApplicationSummaryDetails';

interface TerminalApplicationPanelProps {
  appData: KioskApplicationResponse;
  reconcileNotice: string;
  isReconciling: boolean;
  onReconcile: () => void;
}

export function TerminalApplicationPanel({
  appData,
  reconcileNotice,
  isReconciling,
  onReconcile,
}: TerminalApplicationPanelProps) {
  if (appData.status === 'CANCELLED' || appData.status === 'REJECTED') {
    return (
      <section
        className="kiosk-last-app-panel ue-terminal-card"
        data-terminal-status={appData.status}
        aria-labelledby="last-application-heading"
      >
        <div className="ue-terminal-header">
          <div className="ue-terminal-copy">
            <h2 id="last-application-heading">
              Hồ sơ trước ({appData.shopName}):{' '}
              <span className="ue-terminal-status ue-terminal-status--danger">
                {KIOSK_STATUS_LABELS[appData.status] || appData.status}
              </span>
            </h2>
            <p className="ue-terminal-meta kiosk-summary-tabular">
              Mã <code>{appData.id.slice(0, 8)}</code>, tạo ngày{' '}
              {new Date(appData.createdAt).toLocaleDateString('vi-VN')}
            </p>
            <p className="ue-terminal-reconcile-help">
              Kiểm tra với PayOS xem giao dịch có thành công hay không. Với hồ sơ đã hủy, nếu đã
              thanh toán, khoản tiền sẽ chuyển sang chờ hoàn. Thao tác này không thu thêm tiền.
            </p>
          </div>
          <Button
            variant="outline"
            className="ue-terminal-action"
            onClick={onReconcile}
            disabled={isReconciling}
            aria-busy={isReconciling}
          >
            <RefreshCw className={isReconciling ? 'kiosk-spin' : ''} size={15} aria-hidden="true" />
            {isReconciling ? 'Đang kiểm tra...' : 'Kiểm tra thanh toán'}
          </Button>
        </div>

        {reconcileNotice && (
          <div role="status" className="status-notice notice-info ue-terminal-notice">
            <CircleAlert size={16} aria-hidden="true" />
            <span>{reconcileNotice}</span>
          </div>
        )}

        <ApplicationSummaryDetails
          appData={appData}
          summaryLabel="Xem chi tiết hồ sơ trước"
          showRefundNote={false}
          className="kiosk-app-summary-details--terminal"
        />
      </section>
    );
  }

  if (appData.status === 'REFUNDED') {
    const refundedAmount = `${Number(appData.annualFee).toLocaleString('vi-VN')} đ`;
    return (
      <section
        className="kiosk-last-app-panel ue-terminal-card"
        data-terminal-status="REFUNDED"
        aria-labelledby="last-application-heading"
      >
        <div className="ue-terminal-header">
          <div className="ue-terminal-copy">
            <h2 id="last-application-heading">
              Hồ sơ trước ({appData.shopName}):{' '}
              <span className="ue-terminal-status ue-terminal-status--refunded">
                {KIOSK_STATUS_LABELS[appData.status] || 'Đã hoàn tiền'}
              </span>
            </h2>
            <p className="ue-terminal-desc kiosk-summary-tabular">
              Đã hoàn <strong>{refundedAmount}</strong> về {appData.bankName} (số cuối{' '}
              {appData.bankAccountSuffix})
            </p>
          </div>
          <div className="ue-terminal-aside kiosk-summary-tabular">
            <code>{appData.id.slice(0, 8)}</code>
            <span>{new Date(appData.createdAt).toLocaleDateString('vi-VN')}</span>
          </div>
        </div>

        <ApplicationSummaryDetails
          appData={appData}
          summaryLabel="Xem chi tiết hồ sơ trước"
          showRefundNote={false}
          className="kiosk-app-summary-details--terminal"
        />
      </section>
    );
  }

  return null;
}
