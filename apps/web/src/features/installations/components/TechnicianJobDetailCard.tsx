import { InstallationSensors } from './InstallationSensors';
import { useEffect, useId, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Check, CircleAlert, ListChecks, MapPin } from '@florabot/ui';
import { request, type Session } from '@/shared/lib/api';
import { buildGoogleMapsDirectionsUrl } from '../../kiosk-location/kiosk-location.utils';
import { TECHNICIAN_PROGRESS_STEPS } from '../installations.constants';
import type { StaffEvidenceItem, TechnicianInstallationDetail } from '../installations.types';
import { formatDateVN, getTechnicianStepIndex, validateReportText } from '../installations.utils';
import { useTechnicianActions } from '../hooks/useTechnicianActions';
import { Esp32ConfigurationPanel } from '../../kiosk-management/Esp32ConfigurationPanel';
import { KioskConnectionKeyPanel } from './KioskConnectionKeyPanel';
import { TechnicianEvidenceGallery, TechnicianEvidenceSection } from './TechnicianEvidenceSection';

interface TechnicianJobDetailCardProps {
  job: TechnicianInstallationDetail;
  session: Session;
  onInvalidate: () => void;
  /** True while a write is running, so the panel cannot be closed over it. */
  onBusyChange: (busy: boolean) => void;
}

export function TechnicianJobDetailCard({
  job: selectedJob,
  session,
  onInvalidate,
  onBusyChange,
}: TechnicianJobDetailCardProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const reportInputId = useId();
  const evidenceInputId = useId();

  // Query: Attached evidence for selected job
  const evidenceQuery = useQuery({
    queryKey: ['technician-installation-evidence', session.id, selectedJob.id],
    queryFn: () =>
      request<StaffEvidenceItem[]>(`/staff/kiosk-installations/${selectedJob.id}/evidence`),
  });

  const evidenceItems = evidenceQuery.data || [];

  const {
    reportText,
    needsOutcomeCheck,
    recheckMutation,
    setReportText,
    draftSaved,
    selectedFile,
    setSelectedFile,
    uploadStatus,
    actionError,
    setActionError,
    actionSuccess,
    uploading,
    startMutation,
    handleUploadPhoto,
    submitReportMutation,
  } = useTechnicianActions({
    session,
    jobId: selectedJob.id,
    onInvalidate,
    fileInputRef,
  });

  const busy = uploading || startMutation.isPending || submitReportMutation.isPending;
  useEffect(() => {
    onBusyChange(busy);
    return () => onBusyChange(false);
  }, [busy, onBusyChange]);

  const hasCoordinates =
    selectedJob.latitude != null &&
    selectedJob.longitude != null &&
    String(selectedJob.latitude).trim() !== '' &&
    String(selectedJob.longitude).trim() !== '' &&
    Number.isFinite(Number(selectedJob.latitude)) &&
    Number.isFinite(Number(selectedJob.longitude)) &&
    Math.abs(Number(selectedJob.latitude)) <= 90 &&
    Math.abs(Number(selectedJob.longitude)) <= 180;
  const currentStep = getTechnicianStepIndex(selectedJob.status);

  const handleSubmitReport = () => {
    if (
      selectedJob.status !== 'INSTALLING' ||
      needsOutcomeCheck ||
      uploading ||
      submitReportMutation.isPending ||
      evidenceQuery.isError ||
      evidenceQuery.isPending
    )
      return;

    const validation = validateReportText(reportText);
    if (!validation.valid) {
      setActionError(validation.error || 'Báo cáo cần ít nhất 10 ký tự.');
      return;
    }
    if (evidenceItems.length === 0) {
      setActionError('Bạn cần tải lên ít nhất 1 ảnh minh chứng trước khi nộp báo cáo.');
      return;
    }

    submitReportMutation.mutate({
      jobId: selectedJob.id,
      report: reportText.trim(),
    });
  };

  return (
    <div className="technician-drawer-body">
      {actionSuccess && (
        <div role="status" className="status-notice notice-success">
          <Check size={18} aria-hidden="true" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {actionError && (
        <div role="alert" className="kiosk-field-error-banner">
          <CircleAlert size={18} aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {needsOutcomeCheck && (
        <div className="installation-outcome-check" role="alert">
          <strong>Cần kiểm tra trạng thái trước khi gửi lại</strong>
          <p>
            Chưa xác nhận được kết quả lần trước hoặc hồ sơ đã thay đổi. Bản nháp được giữ lại; hãy
            đọc trạng thái mới nhất để tránh gửi trùng.
          </p>
          <Button
            variant="outline"
            disabled={recheckMutation.isPending}
            onClick={() => recheckMutation.mutate()}
          >
            {recheckMutation.isPending ? 'Đang kiểm tra…' : 'Kiểm tra trạng thái mới nhất'}
          </Button>
        </div>
      )}

      {/* Rework alert if manager requested rework */}
      {selectedJob.reworkReason && selectedJob.status === 'INSTALLING' && (
        <div role="alert" className="kiosk-field-error-banner">
          <CircleAlert size={20} aria-hidden="true" />
          <div>
            <strong>Yêu cầu chỉnh sửa / bổ sung từ Quản lý:</strong>
            <p>{selectedJob.reworkReason}</p>
          </div>
        </div>
      )}

      <ol className="installation-progress" aria-label="Tiến độ lắp đặt">
        {TECHNICIAN_PROGRESS_STEPS.map((label, index) => (
          <li
            key={label}
            data-complete={index < currentStep || undefined}
            aria-current={index === currentStep ? 'step' : undefined}
          >
            <span aria-hidden="true">
              {index < currentStep ? <Check size={16} aria-hidden="true" /> : index + 1}
            </span>
            <strong>{label}</strong>
          </li>
        ))}
      </ol>

      <div className="installation-facts">
        <dl>
          <div>
            <dt>Lịch hẹn</dt>
            <dd>
              {formatDateVN(selectedJob.scheduledDate)} · {selectedJob.timeWindow}
            </dd>
          </div>
          <div>
            <dt>Mã tủ</dt>
            <dd>{selectedJob.kioskCode || '—'}</dd>
          </div>
          <div>
            <dt>Điện thoại</dt>
            <dd>
              <a href={`tel:${selectedJob.phone}`}>{selectedJob.phone}</a>
            </dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{selectedJob.contactEmail || '—'}</dd>
          </div>
          <div className="installation-facts-wide">
            <dt>Địa chỉ lắp đặt</dt>
            <dd>{selectedJob.installationAddress}</dd>
          </div>
        </dl>
        {hasCoordinates && (
          <a
            href={buildGoogleMapsDirectionsUrl(
              Number(selectedJob.latitude),
              Number(selectedJob.longitude),
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="tech-maps-link"
          >
            <MapPin size={16} aria-hidden="true" />
            Chỉ đường Google Maps
          </a>
        )}
      </div>
      {selectedJob.reworkReason && selectedJob.status !== 'INSTALLING' && (
        <details className="installation-contact-details">
          <summary>Góp ý ở lần kiểm tra trước</summary>
          <p>{selectedJob.reworkReason}</p>
        </details>
      )}
      {['SCHEDULED', 'INSTALLING', 'AWAITING_HANDOVER'].includes(selectedJob.status) && (
        <>
          {selectedJob.kioskId && (
            <KioskConnectionKeyPanel
              key={selectedJob.id}
              scope="technician"
              resourceId={selectedJob.id}
              kioskCode={selectedJob.kioskCode}
            />
          )}
          {selectedJob.kioskId && selectedJob.status !== 'SCHEDULED' && (
            <InstallationSensors
              key={selectedJob.id}
              id={selectedJob.id}
              readOnly={selectedJob.status === 'AWAITING_HANDOVER'}
            />
          )}
          <Esp32ConfigurationPanel
            actorId={session.id}
            scope="technician"
            resourceId={selectedJob.id}
          />
        </>
      )}

      {selectedJob.status === 'SCHEDULED' && (
        <div className="tech-action-step">
          <Button
            onClick={() => startMutation.mutate(selectedJob.id)}
            disabled={startMutation.isPending || needsOutcomeCheck}
          >
            <ListChecks size={18} aria-hidden="true" />
            {startMutation.isPending ? 'Đang cập nhật...' : 'Bắt đầu lắp đặt'}
          </Button>
        </div>
      )}

      {/* STEP 2: PHOTO EVIDENCE UPLOAD & REPORT SUBMIT */}
      {selectedJob.status === 'INSTALLING' && (
        <div className="tech-action-step">
          <h3>Ảnh và báo cáo lắp đặt</h3>

          <TechnicianEvidenceSection
            jobId={selectedJob.id}
            evidenceInputId={evidenceInputId}
            fileInputRef={fileInputRef}
            selectedFile={selectedFile}
            onSelectFile={(file) => {
              if (!file) return;
              setSelectedFile(file);
              void handleUploadPhoto(file);
            }}
            uploadStatus={uploadStatus}
            uploading={uploading}
            submitPending={submitReportMutation.isPending}
            onUploadPhoto={() => void handleUploadPhoto()}
            evidenceItems={evidenceItems}
            evidenceLoading={evidenceQuery.isPending}
            evidenceError={evidenceQuery.isError}
            onRefetchEvidence={() => void evidenceQuery.refetch()}
          />

          {/* Report text & submit */}
          <div className="report-submit-block">
            <h4>2. Báo cáo hoàn thành lắp đặt</h4>
            <div className="kiosk-form-field">
              <label htmlFor={reportInputId}>Nội dung báo cáo chi tiết:</label>
              <textarea
                disabled={submitReportMutation.isPending}
                aria-describedby={`${reportInputId}-checks`}
                id={reportInputId}
                rows={3}
                value={reportText}
                onChange={(e) => setReportText(e.target.value)}
                placeholder="Nhập kết quả lắp đặt và kiểm tra…"
              />
              {reportText && (
                <p className="kiosk-help-text" role="status">
                  {draftSaved
                    ? 'Đã lưu nháp, chưa gửi.'
                    : 'Trình duyệt không lưu được bản nháp. Hãy sao chép nội dung trước khi đổi phiếu hoặc tải lại trang.'}
                </p>
              )}
            </div>

            <ul
              id={`${reportInputId}-checks`}
              className="installation-submit-checklist"
              aria-label="Điều kiện nộp báo cáo"
            >
              <li
                data-complete={
                  !evidenceQuery.isPending && !evidenceQuery.isError && evidenceItems.length > 0
                }
              >
                Ảnh minh chứng:{' '}
                {uploading
                  ? 'đang tải lên'
                  : evidenceQuery.isPending
                    ? 'đang kiểm tra'
                    : evidenceQuery.isError
                      ? 'chưa đọc được danh sách ảnh'
                      : evidenceItems.length
                        ? `${evidenceItems.length} ảnh đã đính kèm`
                        : 'cần ít nhất 1 ảnh'}
              </li>
              <li data-complete={validateReportText(reportText).valid}>
                Nội dung: {reportText.trim().length} ký tự · tối thiểu 10 ký tự
              </li>
            </ul>
            <Button
              onClick={handleSubmitReport}
              disabled={
                submitReportMutation.isPending ||
                needsOutcomeCheck ||
                uploading ||
                evidenceQuery.isError ||
                evidenceQuery.isPending ||
                evidenceItems.length === 0 ||
                !validateReportText(reportText).valid
              }
            >
              <Check size={18} aria-hidden="true" />
              {submitReportMutation.isPending ? 'Đang gửi...' : 'Nộp báo cáo hoàn thành'}
            </Button>
          </div>
        </div>
      )}

      {(selectedJob.status === 'AWAITING_HANDOVER' || selectedJob.status === 'ACTIVE') &&
        selectedJob.technicianReport && (
          <div className="report-display-box">
            <strong>Báo cáo đã gửi</strong>
            <p>{selectedJob.technicianReport}</p>
          </div>
        )}

      {(selectedJob.status === 'AWAITING_HANDOVER' || selectedJob.status === 'ACTIVE') && (
        <section aria-label="Ảnh lắp đặt đã gửi" className="technician-sent-evidence">
          <h3>Ảnh lắp đặt đã gửi</h3>
          <TechnicianEvidenceGallery
            jobId={selectedJob.id}
            evidenceItems={evidenceItems}
            evidenceLoading={evidenceQuery.isPending}
            evidenceError={evidenceQuery.isError}
            onRefetchEvidence={() => void evidenceQuery.refetch()}
          />
        </section>
      )}
    </div>
  );
}
