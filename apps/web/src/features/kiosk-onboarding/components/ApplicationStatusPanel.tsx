'use client';

import { useState } from 'react';
import { Button, Check, CircleAlert } from '@florabot/ui';
import { ApplicationRentalSummary } from '../../kiosk-pricing/ApplicationRentalSummary';
import type { KioskApplicationResponse } from '../../installations/installations.types';
import { KIOSK_STATUS_LABELS } from '../../installations/installations.constants';
import { ActiveSellerPanel } from './ActiveSellerPanel';
import { ApplicationStatusActions } from './ApplicationStatusActions';
import { ApplicationSummaryDetails } from './ApplicationSummaryDetails';
import { ApplicationTimeline } from './ApplicationTimeline';
import { PaymentActions } from './PaymentActions';

interface ApplicationStatusPanelProps {
  appData: KioskApplicationResponse;
  onOpenCancelDialog: () => void;
  onEditRefundDestination?: () => void;
  reconcileNotice: string;
  paymentLinkError: string;
  isGeneratingLink: boolean;
  isReconciling: boolean;
  onGenerateLink: () => void;
  onReconcile: () => void;
  refreshingSession: boolean;
  refreshError: string | null;
  onRefreshSession: () => void;
}

export function ApplicationStatusPanel({
  appData,
  onOpenCancelDialog,
  onEditRefundDestination,
  reconcileNotice,
  paymentLinkError,
  isGeneratingLink,
  isReconciling,
  onGenerateLink,
  onReconcile,
  refreshingSession,
  refreshError,
  onRefreshSession,
}: ApplicationStatusPanelProps) {
  const [copiedId, setCopiedId] = useState(false);
  const shortId = appData.id.slice(0, 8);

  const handleCopyId = async () => {
    try {
      await navigator.clipboard?.writeText(appData.id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2000);
    } catch {
      setCopiedId(false);
    }
  };

  return (
    <section
      className="kiosk-application-status-panel ue-status-shell"
      aria-labelledby="application-status-heading"
    >
      {/* Row 1: Balanced 2-Column Equal-Height Top Row */}
      <div className="ue-status-top-row">
        {/* Left Card: Status Header, Active Callout & 5-Step Progress */}
        <div className="ue-card ue-status-progress-card">
          <div className="ue-card-header">
            <div className="ue-card-title-group">
              <h2 id="application-status-heading">Hồ sơ thuê: {appData.shopName}</h2>
              <p className="ue-card-subtitle">
                Tạo ngày {new Date(appData.createdAt).toLocaleDateString('vi-VN')}
              </p>
            </div>
            <span className="kiosk-status-pill" data-status={appData.status}>
              {KIOSK_STATUS_LABELS[appData.status] || appData.status}
            </span>
          </div>

          {reconcileNotice && (
            <div role="status" className="status-notice notice-info ue-inline-notice">
              <CircleAlert size={16} aria-hidden="true" />
              <span>{reconcileNotice}</span>
            </div>
          )}

          {appData.status === 'AWAITING_PAYMENT' && (
            <PaymentActions
              applicationId={appData.id}
              annualFee={appData.annualFee}
              paymentLinkError={paymentLinkError}
              isGeneratingLink={isGeneratingLink}
              isReconciling={isReconciling}
              onGenerateLink={onGenerateLink}
              onReconcile={onReconcile}
            />
          )}

          {appData.status === 'ACTIVE' && (
            <ActiveSellerPanel
              refreshingSession={refreshingSession}
              refreshError={refreshError}
              onRefreshSession={onRefreshSession}
            />
          )}

          {appData.status !== 'AWAITING_PAYMENT' && appData.status !== 'ACTIVE' && (
            <ApplicationStatusActions
              appData={appData}
              onEditRefundDestination={onEditRefundDestination}
            />
          )}

          <div className="ue-divider" />

          <ApplicationTimeline status={appData.status} scheduledDate={appData.scheduledDate} />

          {!appData.canVoluntaryCancel &&
            ['CONFIRMED', 'SCHEDULED', 'INSTALLING', 'AWAITING_HANDOVER'].includes(
              appData.status,
            ) && (
              <div className="status-notice notice-info ue-locked-notice" role="status">
                <CircleAlert size={18} aria-hidden="true" />
                <p>
                  Hồ sơ đã khóa tự hủy để chuẩn bị kiosk và kỹ thuật viên. Liên hệ quản lý nếu cần
                  hỗ trợ.
                </p>
              </div>
            )}
        </div>

        {/* Right Card: Equal-Height Receipt Summary */}
        <aside className="ue-status-sidebar" aria-label="Tóm tắt gói thuê">
          <div className="ue-card ue-receipt-card">
            <div className="ue-id-row">
              <div className="ue-id-meta">
                <span className="ue-id-label">Mã hồ sơ</span>
                <code className="ue-id-code kiosk-summary-tabular">{shortId}</code>
              </div>
              <button
                type="button"
                className="ue-pill-action"
                onClick={handleCopyId}
                aria-label="Sao chép mã hồ sơ"
                title="Sao chép mã hồ sơ đầy đủ"
              >
                {copiedId ? (
                  <>
                    <Check size={12} aria-hidden="true" />
                    <span>Đã chép</span>
                  </>
                ) : (
                  'Sao chép'
                )}
              </button>
            </div>

            <div className="ue-divider" />

            <ApplicationRentalSummary application={appData} />

            {appData.canVoluntaryCancel && (
              <div className="ue-receipt-footer">
                <p className="ue-fine-print">Có thể hủy trước khi quản lý khóa lịch.</p>
                <Button
                  variant="outline"
                  className="cancel-app-btn ue-cancel-btn"
                  onClick={onOpenCancelDialog}
                >
                  Hủy hồ sơ
                </Button>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Row 2: Full-Width Horizontal 3-Column Registered Info Card */}
      <div className="ue-card ue-details-card">
        <ApplicationSummaryDetails
          appData={appData}
          variant="card"
          onEditRefundDestination={onEditRefundDestination}
        />
      </div>
    </section>
  );
}
