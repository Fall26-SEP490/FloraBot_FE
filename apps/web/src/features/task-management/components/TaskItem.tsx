import IconActionButton from '@/shared/components/IconActionButton';
import SidePanel from '@/shared/components/SidePanel';
import Select from '@/shared/components/Select';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import { Button, ChevronDown, MapPin, Store } from '@florabot/ui';
import { ApiError, queryClient, request } from '@/shared/lib/api';
import StaffIncidentResolution from '../../incidents/StaffIncidentResolution';
import StaffStock, { staffStockQuery, walkInBlocker } from '../../inventory/StaffStock';
import StaffInventoryMaintenance, {
  inventoryActionLabels,
  useStaffInventoryMaintenance,
  StaffOperationFlowers,
} from '../../inventory/StaffInventoryMaintenance';
import {
  TASK_DETAIL_STATES,
  TASK_STATUS_LABELS,
  TASK_WORKER_NEXT_STEPS,
} from '../task-management.constants';
import { formatTaskDate, incidentCode } from '../task-management.utils';
import type { ActiveTaskRole, Task } from '../task-management.types';
import StaffEvidence from './StaffEvidence';
import QualityComplaintDetails from '../../complaints/QualityComplaintDetails';
import type { QualityComplaint } from '../../complaints/quality-complaints.api';
import StaffReassignment from './StaffReassignment';
import StaffTaskDetails, { staffTaskDetailsQuery } from './StaffTaskDetails';
import TechnicianRepairAccess from './TechnicianRepairAccess';
import RepairReadinessPanel, { repairReadinessQuery } from './RepairReadinessPanel';
import ManagerTaskReview from './ManagerTaskReview';
import StaffPreorderFulfillment, {
  preorderBlocker,
  staffPreordersQuery,
} from './StaffPreorderFulfillment';

export function TaskItem({
  task,
  mode,
  actorRole: role,
  actorId,
  sellerId,
  apiBase,
  directoryEndpoint,
  canReassign,
  readOnly,
  staffOpen = false,
  onToggleStaff,
  onTransition,
  hidden = false,
  initiallyOpen = false,
  onOpenChange,
  panelOnly = false,
}: {
  task: Task;
  panelOnly?: boolean;
  hidden?: boolean;
  initiallyOpen?: boolean;
  onOpenChange?: (id: string, open: boolean) => void;
  mode: 'worker' | 'manager' | 'oversight';
  actorRole: ActiveTaskRole;
  actorId?: string;
  sellerId?: string | null;
  apiBase: string;
  directoryEndpoint?: string;
  canReassign: boolean;
  readOnly: boolean;
  staffOpen?: boolean;
  onToggleStaff?: () => void;
  onTransition?: (result: { id: string; kioskName: string; status: string }) => void;
}) {
  const isWorker = mode === 'worker';
  const isTechnician = isWorker && role === 'TECHNICIAN';
  const nextLabel =
    task.status === 'ASSIGNED'
      ? 'Bắt đầu xử lý'
      : task.status === 'IN_PROGRESS'
        ? 'Tiếp tục xử lý'
        : task.status === 'SUBMITTED' || task.status === 'COMPLETED'
          ? 'Xem báo cáo'
          : 'Xem chi tiết';
  const isManager = mode === 'manager';
  const [taskOpen, setTaskOpen] = useState(
    initiallyOpen || (isManager && role === 'OPERATIONS_MANAGER'),
  );
  useEffect(() => () => onOpenChange?.(task.id, false), [task.id, onOpenChange]);
  const [showCancellation, setShowCancellation] = useState(false);
  const [addressCopyStatus, setAddressCopyStatus] = useState('');
  const qualityTask = task.workType === 'FLOWER_QUALITY';
  const [qualityEvidencePage, setQualityEvidencePage] = useState(1);
  const staffDelivery =
    isWorker && role === 'SELLER_STAFF' && !!actorId && task.kind === 'DELIVERY';
  const compactStaff = isWorker && role === 'SELLER_STAFF';
  const CardTitle = compactStaff ? 'h4' : 'h3';
  const startingDelivery = staffDelivery && task.status === 'ASSIGNED';
  const canWorkOnInventory = staffDelivery && task.status === 'IN_PROGRESS';
  const cardRef = useRef<HTMLElement>(null);
  const [nearViewport, setNearViewport] = useState(false);
  useEffect(() => {
    if (!staffDelivery || !cardRef.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setNearViewport(entry.isIntersecting), {
      rootMargin: '160px',
    });
    observer.observe(cardRef.current);
    return () => observer.disconnect();
  }, [staffDelivery]);
  const checkInventory =
    canWorkOnInventory &&
    (staffOpen || nearViewport || typeof IntersectionObserver === 'undefined');
  const quality = useQuery({
    queryKey: ['staff-quality', actorId, task.id, task.version, qualityEvidencePage],
    enabled: qualityTask && staffDelivery && staffOpen,
    queryFn: () =>
      request<QualityComplaint>(
        `/staff/tasks/${task.id}/quality?evidencePage=${qualityEvidencePage}`,
      ),
    refetchInterval: staffOpen && task.status === 'IN_PROGRESS' ? 8000 : false,
  });
  const qualityReplacement = quality.data?.replacement;
  const assignedReplacement =
    qualityReplacement && ['PLANNED', 'LOADED'].includes(qualityReplacement.state);
  const inventory = useStaffInventoryMaintenance(
    task.id,
    actorId,
    (checkInventory ||
      (startingDelivery &&
        (staffOpen || nearViewport || typeof IntersectionObserver === 'undefined'))) &&
      (!qualityTask || Boolean(assignedReplacement)),
    staffOpen,
    qualityTask && qualityReplacement
      ? `${qualityReplacement.taskId}:${qualityReplacement.state}`
      : undefined,
  );
  const deliveryTitle = qualityTask
    ? 'Xử lý chất lượng hoa'
    : inventory.data
      ? inventoryActionLabels[inventory.data.action]
      : 'Thao tác hoa tại tủ';
  const checkGeneralOptions =
    !qualityTask && checkInventory && inventory.isSuccess && inventory.data === null;
  const stockPreview = useQuery({
    ...staffStockQuery(task.id, actorId, sellerId ? `seller:${sellerId}` : apiBase, apiBase),
    enabled: checkGeneralOptions,
  });
  const preorderPreview = useQuery({
    ...staffPreordersQuery(task.id, actorId),
    enabled: checkGeneralOptions,
  });
  const whyStock = stockPreview.isSuccess ? walkInBlocker(stockPreview.data) : null;
  const whyPreorder = preorderPreview.isSuccess ? preorderBlocker(preorderPreview.data) : null;
  const blocker =
    !canWorkOnInventory || staffOpen
      ? null
      : inventory.isSuccess && inventory.data?.sessionStage === 'Recovered'
        ? 'Phiên lỗi đã kết thúc. Nhờ chủ shop giao lại công việc.'
        : inventory.isSuccess && inventory.data?.sessionStage === 'NeedsInspection'
          ? `Ô ${inventory.data.slotCode} cần kiểm tra trước khi làm tiếp.`
          : inventory.isSuccess && inventory.data === null && whyStock && whyPreorder
            ? `${whyStock} ${whyPreorder}`
            : null;
  const reviewingIncident =
    isManager &&
    role === 'OPERATIONS_MANAGER' &&
    task.kind === 'INCIDENT' &&
    task.status === 'SUBMITTED';
  const needsRepairContext =
    isTechnician && task.kind === 'INCIDENT' && task.status === 'IN_PROGRESS';
  const checkRepairReadiness = needsRepairContext || reviewingIncident;
  const showIncidentOutcome =
    task.kind === 'INCIDENT' &&
    task.status === 'COMPLETED' &&
    (role === 'OPERATIONS_MANAGER' || role === 'TECHNICIAN');
  const repairDetails = useQuery({
    ...staffTaskDetailsQuery(
      task.id,
      apiBase,
      sellerId ? `seller:${sellerId}` : apiBase,
      actorId,
      task.version,
    ),
    enabled:
      (checkRepairReadiness && taskOpen) || showIncidentOutcome || (isTechnician && initiallyOpen),
    refetchInterval: checkRepairReadiness && taskOpen ? 15_000 : false,
  });
  const reviewRequiresSlotCheck =
    reviewingIncident &&
    Boolean(repairDetails.data?.incident?.slotId || repairDetails.data?.slotCode);
  const approvalReadiness = useQuery({
    ...repairReadinessQuery(task.id, apiBase, actorId, task.version),
    enabled: reviewRequiresSlotCheck && taskOpen && !readOnly,
  });
  const approvalBlocked =
    reviewingIncident &&
    (!repairDetails.isSuccess ||
      (reviewRequiresSlotCheck &&
        (!approvalReadiness.isSuccess || Boolean(approvalReadiness.data.code))));
  const slotRepair =
    needsRepairContext &&
    repairDetails.isSuccess &&
    Boolean(repairDetails.data.incident?.slotId || repairDetails.data.slotCode);

  const form = useForm<{ report: string; status: string }>();
  const reportError = form.formState.errors.report?.message;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [conflictVersion, setConflictVersion] = useState<number | null>(null);
  const needsLatestVersion = conflictVersion === task.version;
  const [notice, setNotice] = useState('');
  const [instructionsDraft, setInstructionsDraft] = useState(task.instructions);
  const [editingInstructions, setEditingInstructions] = useState(false);
  const waitingForInventory =
    canWorkOnInventory &&
    (!qualityTask || Boolean(assignedReplacement)) &&
    (inventory.isPending ||
      inventory.isError ||
      (!!inventory.data && inventory.data.sessionStage !== 'Completed'));
  const waitingForQuality =
    qualityTask &&
    staffDelivery &&
    (!quality.isSuccess ||
      (quality.data.replacement?.state === 'PLANNED' &&
        inventory.data?.sessionStage !== 'Completed'));
  const canEditInstructions =
    !readOnly &&
    !isWorker &&
    ['ASSIGNED', 'IN_PROGRESS'].includes(task.status) &&
    (role === 'ADMIN' ||
      (role === 'OPERATIONS_MANAGER' && task.kind === 'INCIDENT') ||
      (role === 'SELLER' && task.kind === 'DELIVERY'));

  async function saveInstructions(event: React.FormEvent) {
    event.preventDefault();
    if (!canEditInstructions || busy || uncertain || needsLatestVersion) return;
    const trimmed = instructionsDraft.trim();
    if (trimmed.length < 10 || trimmed.length > 2000) {
      setError('Hướng dẫn công việc cần từ 10 đến 2.000 ký tự.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request(
        `${apiBase}/${task.id}`,
        { version: task.version, instructions: trimmed },
        true,
        'PATCH',
      );
      setNotice('Đã cập nhật hướng dẫn công việc.');
      setEditingInstructions(false);
      await queryClient.invalidateQueries({ queryKey: ['staff-tasks'] });
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        setConflictVersion(task.version);
        return;
      }
      setError(
        cause instanceof ApiError ? cause.message : 'Chưa cập nhật được hướng dẫn công việc.',
      );
    } finally {
      setBusy(false);
    }
  }
  const canCancelOpenTask =
    !readOnly &&
    isManager &&
    (role === 'SELLER' || role === 'OPERATIONS_MANAGER') &&
    ['ASSIGNED', 'IN_PROGRESS'].includes(task.status);
  const reviewingRemoval =
    isManager &&
    role === 'OPERATIONS_MANAGER' &&
    task.kind === 'KIOSK_REMOVAL' &&
    task.status === 'SUBMITTED';
  const choices =
    readOnly || (canCancelOpenTask && !showCancellation)
      ? []
      : isManager
        ? task.status === 'SUBMITTED'
          ? qualityTask
            ? []
            : task.kind === 'KIOSK_REMOVAL'
              ? ['IN_PROGRESS', 'CANCELLED']
              : ['COMPLETED', 'IN_PROGRESS', 'CANCELLED']
          : ['ASSIGNED', 'IN_PROGRESS'].includes(task.status)
            ? ['CANCELLED']
            : []
        : isWorker
          ? task.status === 'ASSIGNED'
            ? ['IN_PROGRESS']
            : task.status === 'IN_PROGRESS' &&
                !(isTechnician && task.kind === 'INCIDENT') &&
                !waitingForInventory &&
                !waitingForQuality
              ? ['SUBMITTED']
              : []
          : [];
  const selectedTransition = useWatch({
    control: form.control,
    name: 'status',
    defaultValue: choices[0] ?? '',
  });
  async function refreshTask() {
    setBusy(true);
    setError('');
    try {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['staff-tasks'] }, { throwOnError: true }),
        queryClient.invalidateQueries({ queryKey: ['staff-inventory-maintenance', task.id] }),
        queryClient.invalidateQueries({
          queryKey: ['repair-readiness', actorId, apiBase, task.id],
        }),
        queryClient.invalidateQueries(
          { queryKey: ['staff-detail', task.id] },
          { throwOnError: true },
        ),
      ]);
      setUncertain(false);
      setConflictVersion(null);
      setNotice('Đã tải lại công việc. Kiểm tra trạng thái và hướng dẫn trước khi tiếp tục.');
    } catch {
      setError('Chưa tải được công việc. Kiểm tra kết nối rồi thử lại.');
    } finally {
      setBusy(false);
    }
  }

  async function submit(values: { report: string; status: string }) {
    if (
      busy ||
      uncertain ||
      needsLatestVersion ||
      !choices.includes(values.status) ||
      (values.status === 'COMPLETED' && approvalBlocked)
    )
      return;
    setBusy(true);
    setError('');
    setNotice('');
    setConflictVersion(null);
    try {
      await request(`${apiBase}/${task.id}/transition`, { ...values, version: task.version });
      form.reset();
      setNotice(
        values.status === 'COMPLETED'
          ? 'Đã xác nhận hoàn thành công việc.'
          : 'Đã cập nhật công việc.',
      );
      onTransition?.({ id: task.id, kioskName: task.kioskName, status: values.status });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['staff-tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['staff-inventory-maintenance', task.id] }),
        queryClient.invalidateQueries({
          queryKey: ['repair-readiness', actorId, apiBase, task.id],
        }),
        queryClient.invalidateQueries({ queryKey: ['assignment-incidents'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-incidents'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-incident'] }),
        queryClient.invalidateQueries({ queryKey: ['staff-detail', task.id] }),
      ]);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409 && cause.code?.startsWith('REPAIR_')) {
        setUncertain(true);
        setError(cause.message);
        void queryClient.invalidateQueries({
          queryKey: ['repair-readiness', actorId, apiBase, task.id],
        });
        return;
      }
      if (isTechnician && cause instanceof ApiError && cause.status === 409) {
        setConflictVersion(task.version);
        return;
      }
      if (
        reviewingIncident &&
        values.status === 'COMPLETED' &&
        cause instanceof ApiError &&
        cause.status === 409
      ) {
        setUncertain(true);
        setError(
          cause instanceof ApiError && cause.message
            ? cause.message
            : 'Chưa duyệt được báo cáo. Tải lại công việc và kiểm tra kết quả xác minh tại tủ trước khi duyệt lại.',
        );
        void queryClient.invalidateQueries({
          queryKey: ['repair-readiness', actorId, apiBase, task.id],
        });
        return;
      }
      const ambiguous = !(cause instanceof ApiError) || cause.status >= 500 || cause.status === 409;
      setUncertain(ambiguous);
      setError(
        ambiguous
          ? cause instanceof ApiError && cause.status >= 500
            ? `Máy chủ trả lỗi HTTP ${cause.status}. Chưa xác nhận được trạng thái mới; tải lại công việc trước khi thao tác tiếp.`
            : 'Chưa xác nhận được trạng thái mới. Tải lại danh sách để kiểm tra trước khi thao tác tiếp.'
          : cause.message,
      );
    } finally {
      setBusy(false);
    }
  }
  const quickTemplates = isTechnician
    ? task.kind === 'KIOSK_REMOVAL'
      ? task.status === 'ASSIGNED'
        ? ['Đã nhận việc tháo dỡ kiosk', 'Đã có mặt tại điểm đặt để tháo dỡ kiosk'].map(
            (value) => ({ label: value, value }),
          )
        : task.status === 'IN_PROGRESS'
          ? [
              'Đã tháo dỡ, kiểm kê thiết bị và thu hồi kiosk đầy đủ',
              'Đã ngắt nguồn, tháo dỡ và bàn giao mặt bằng',
            ].map((value) => ({ label: value, value }))
          : []
      : task.status === 'ASSIGNED'
        ? ['Đã nhận việc kiểm tra sự cố tại tủ', 'Đã có mặt tại kiosk để kiểm tra sự cố'].map(
            (value) => ({ label: value, value }),
          )
        : []
    : !staffDelivery || qualityTask
      ? []
      : task.status === 'ASSIGNED'
        ? [
            {
              label: `Bắt đầu ${deliveryTitle.toLocaleLowerCase('vi-VN')}`,
              value: `Bắt đầu ${deliveryTitle.toLocaleLowerCase('vi-VN')}`,
            },
            { label: 'Đã có mặt tại kiosk', value: 'Đã có mặt tại kiosk' },
          ]
        : task.status === 'IN_PROGRESS'
          ? [
              { label: 'Đã nạp hoa đủ', value: 'Đã nạp hoa và kiểm tra đầy đủ' },
              {
                label: 'Các ô hoạt động tốt',
                value: 'Đã nạp hoa xong, các ô hoạt động tốt',
              },
            ]
          : [];

  const technicianDrawer = isTechnician && initiallyOpen;
  const incidentPanel = task.kind === 'INCIDENT' && technicianDrawer;
  const submittedReport = task.status === 'SUBMITTED' || task.status === 'COMPLETED';
  const history = repairDetails.data?.history ?? [];
  const submittedEvent = history.find(
    (event) => event.toStatus === 'SUBMITTED' && event.report === task.report,
  );
  const assignmentEvent = history.find((event) => event.action === 'STAFF_TASK_ASSIGNED');
  const incidentReference = task.incidentId || task.id;
  const instructionLines =
    task.instructions
      ?.split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean) ?? [];
  async function copyKioskAddress() {
    try {
      await navigator.clipboard.writeText(task.address);
      setAddressCopyStatus('Đã sao chép địa chỉ.');
    } catch {
      setAddressCopyStatus('Bạn có thể chọn và sao chép địa chỉ trực tiếp.');
    }
  }
  const managerCancelling = role === 'OPERATIONS_MANAGER' && canCancelOpenTask;
  const singleChoiceWorker =
    compactStaff || ((isTechnician || managerCancelling) && choices.length === 1);

  const transitionForm = (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) =>
        submit(singleChoiceWorker ? { ...values, status: choices[0] } : values),
      )}
      className="staff-transition-form"
      data-cancelling={managerCancelling || undefined}
    >
      {!compactStaff && (
        <>
          <div className="staff-transition-header">
            <h4>
              {canCancelOpenTask
                ? 'Hủy công việc'
                : startingDelivery || (isTechnician && task.status === 'ASSIGNED')
                  ? 'Bắt đầu xử lý công việc'
                  : reviewingIncident
                    ? 'Nghiệm thu'
                    : role === 'SELLER' && task.status === 'SUBMITTED'
                      ? 'Duyệt báo cáo'
                      : isTechnician
                        ? 'Gửi báo cáo công việc'
                        : 'Cập nhật tiến độ & Báo cáo'}
            </h4>
          </div>
          {!singleChoiceWorker && (
            <div className="staff-form-group">
              <label htmlFor={`action-${task.id}`}>
                {reviewingIncident || (role === 'SELLER' && task.status === 'SUBMITTED')
                  ? 'Kết quả xét duyệt'
                  : 'Bước tiếp theo'}
              </label>
              <Select
                id={`action-${task.id}`}
                {...form.register('status', { required: true })}
                disabled={busy || uncertain}
              >
                {choices.map((choice) => (
                  <option key={choice} value={choice}>
                    {choice === 'IN_PROGRESS' && isManager
                      ? reviewingIncident
                        ? 'Yêu cầu bổ sung'
                        : 'Yêu cầu kiểm tra lại'
                      : choice === 'COMPLETED' && reviewingIncident
                        ? 'Phê duyệt báo cáo'
                        : choice === 'CANCELLED'
                          ? 'Hủy công việc'
                          : TASK_STATUS_LABELS[choice]}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </>
      )}
      <div className="staff-form-group">
        <label htmlFor={`report-${task.id}`}>
          {compactStaff
            ? startingDelivery
              ? 'Ghi chú khi bắt đầu'
              : 'Kết quả công việc'
            : canCancelOpenTask
              ? 'Lý do hủy'
              : role === 'SELLER'
                ? 'Nội dung phản hồi'
                : reviewingIncident
                  ? 'Ghi chú nghiệm thu'
                  : 'Nội dung cập nhật'}
          {(role === 'SELLER' || isTechnician) && (
            <span className="task-required" aria-hidden="true">
              {' '}
              *
            </span>
          )}
        </label>
        {quickTemplates.length > 0 && (
          <div className="staff-quick-templates" aria-label="Gợi ý nội dung">
            <span className="staff-quick-label">Gợi ý nhanh:</span>
            <div className="staff-quick-chips">
              {quickTemplates.map((template) => (
                <button
                  key={template.value}
                  type="button"
                  className="staff-chip-btn"
                  onClick={() => form.setValue('report', template.value, { shouldValidate: true })}
                >
                  {template.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <textarea
          id={`report-${task.id}`}
          maxLength={2000}
          rows={reviewingIncident ? 2 : 3}
          placeholder={
            canCancelOpenTask
              ? 'Nhập lý do hủy (ít nhất 10 ký tự)…'
              : 'Nhập nội dung (ít nhất 10 ký tự)…'
          }
          {...form.register('report', {
            validate: (value) => (value?.trim().length ?? 0) >= 10 || 'Mô tả ít nhất 10 ký tự.',
          })}
          aria-invalid={Boolean(reportError)}
          aria-describedby={reportError ? `report-error-${task.id}` : undefined}
          disabled={busy}
        />
        {reportError && (
          <p id={`report-error-${task.id}`} className="error" role="alert">
            {reportError}
          </p>
        )}
      </div>
      <Button
        type="submit"
        disabled={
          busy ||
          uncertain ||
          needsLatestVersion ||
          (selectedTransition === 'COMPLETED' && approvalBlocked)
        }
        className="staff-submit-btn"
      >
        {busy
          ? 'Đang cập nhật…'
          : canCancelOpenTask
            ? 'Xác nhận hủy'
            : isTechnician
              ? task.status === 'ASSIGNED'
                ? 'Bắt đầu xử lý'
                : 'Gửi báo cáo'
              : startingDelivery
                ? 'Bắt đầu'
                : canWorkOnInventory
                  ? 'Gửi báo cáo'
                  : reviewingIncident
                    ? selectedTransition === 'COMPLETED'
                      ? 'Phê duyệt báo cáo'
                      : selectedTransition === 'IN_PROGRESS'
                        ? 'Yêu cầu bổ sung'
                        : 'Xác nhận hủy'
                    : role === 'SELLER' && task.status === 'SUBMITTED'
                      ? selectedTransition === 'IN_PROGRESS'
                        ? 'Yêu cầu làm lại'
                        : selectedTransition === 'CANCELLED'
                          ? 'Xác nhận hủy'
                          : 'Duyệt báo cáo'
                      : 'Xác nhận cập nhật'}
      </Button>
    </form>
  );

  const assignmentAdjustments = (
    <>
      {canReassign &&
        task.kind !== 'KIOSK_REMOVAL' &&
        ['ASSIGNED', 'IN_PROGRESS'].includes(task.status) && (
          <StaffReassignment
            taskId={task.id}
            version={task.version}
            assigneeId={task.assigneeId}
            assigneeName={task.assigneeName}
            apiBase={apiBase}
            directoryEndpoint={directoryEndpoint}
            actorId={actorId}
            sellerId={sellerId}
            role={role}
          />
        )}
      {canEditInstructions && (
        <details
          className="staff-instructions-editor"
          open={editingInstructions}
          onToggle={(e) => setEditingInstructions(e.currentTarget.open)}
        >
          <summary>Sửa hướng dẫn công việc</summary>
          {isManager && role === 'OPERATIONS_MANAGER' && (
            <p>
              Bổ sung yêu cầu kiểm tra cho kỹ thuật viên đang phụ trách; không tạo công việc mới.
            </p>
          )}
          {editingInstructions && (
            <form onSubmit={(e) => void saveInstructions(e)} noValidate>
              <label htmlFor={`edit-instructions-${task.id}`}>
                {role === 'SELLER' ? 'Hướng dẫn công việc' : 'Hướng dẫn công việc (10–2.000 ký tự)'}
                {role === 'SELLER' && (
                  <span className="task-required" aria-hidden="true">
                    {' '}
                    *
                  </span>
                )}
              </label>
              <textarea
                id={`edit-instructions-${task.id}`}
                rows={3}
                minLength={10}
                maxLength={2000}
                disabled={busy}
                value={instructionsDraft}
                onChange={(e) => setInstructionsDraft(e.target.value)}
              />
              <Button
                type="submit"
                variant="outline"
                disabled={
                  busy || uncertain || needsLatestVersion || instructionsDraft.trim().length < 10
                }
              >
                {busy ? 'Đang lưu…' : 'Lưu hướng dẫn'}
              </Button>
            </form>
          )}
        </details>
      )}
    </>
  );
  const taskEvidence = (
    <StaffEvidence
      key={`${task.id}:${task.version}:${actorId}`}
      taskId={task.id}
      version={task.version}
      apiBase={apiBase}
      actorId={actorId}
      sellerId={sellerId}
      role={role}
      mode={mode}
      admin={!isWorker}
      taskStatus={task.status}
      active={isWorker && task.status === 'IN_PROGRESS'}
      defaultOpen={
        reviewingIncident ||
        (technicianDrawer && task.status !== 'ASSIGNED' && task.status !== 'CANCELLED')
      }
    />
  );

  const technicianDetailsSection = (
    <StaffTaskDetails
      taskId={task.id}
      version={task.version}
      apiBase={apiBase}
      admin={!isWorker}
      readOnly={readOnly}
      actorId={actorId}
      sellerId={sellerId}
      role={role}
      initiallyExpanded={technicianDrawer && submittedReport}
    />
  );

  const technicianIncidentSection =
    isTechnician &&
    actorId &&
    task.kind === 'INCIDENT' &&
    (!needsRepairContext || repairDetails.isSuccess) ? (
      <StaffIncidentResolution
        taskId={task.id}
        actorId={actorId}
        sellerId={sellerId}
        role={role}
        version={task.version}
        active={task.status === 'IN_PROGRESS'}
        slotRepair={slotRepair}
        defaultOpen={technicianDrawer && task.status === 'IN_PROGRESS'}
        onRefresh={refreshTask}
        apiBase={apiBase}
      />
    ) : null;

  const latestReport = task.report &&
    !(
      (compactStaff || technicianDrawer) &&
      (task.status === 'IN_PROGRESS' || task.status === 'SUBMITTED' || task.status === 'COMPLETED')
    ) && (
      <div className="staff-latest-report">
        <strong>
          {task.status === 'IN_PROGRESS' ? 'Cập nhật gần nhất:' : 'Báo cáo gần nhất:'}
        </strong>{' '}
        <p>{task.report}</p>
      </div>
    );

  // Managers following an open job see facts first; cancelling is the last thing in the panel.
  const managerMonitor = role === 'OPERATIONS_MANAGER' && !reviewingIncident;
  const cancelAction = canCancelOpenTask && (
    <div className="staff-cancel-actions">
      {role !== 'SELLER' && role !== 'OPERATIONS_MANAGER' && (
        <p>
          {task.status === 'ASSIGNED' ? 'Chờ nhân viên bắt đầu.' : 'Đang thực hiện · Chờ báo cáo.'}
        </p>
      )}
      <Button
        type="button"
        variant="outline"
        aria-expanded={showCancellation}
        disabled={busy || uncertain || needsLatestVersion}
        onClick={() => {
          setShowCancellation(!showCancellation);
          form.reset();
        }}
      >
        {showCancellation ? 'Đóng form hủy' : 'Hủy công việc'}
      </Button>
    </div>
  );
  const openTransitionForm =
    choices.length > 0 &&
    role !== 'SELLER' &&
    !needsRepairContext &&
    !(compactStaff && canWorkOnInventory) &&
    transitionForm;

  const taskContent = (
    <>
      {checkRepairReadiness && taskOpen && repairDetails.data?.slotCode && (
        <RepairReadinessPanel
          taskId={task.id}
          apiBase={apiBase}
          actorId={actorId}
          version={task.version}
        />
      )}
      {technicianDrawer && slotRepair && taskOpen && repairDetails.data.slotStatus === 'FAULT' && (
        <TechnicianRepairAccess taskId={task.id} slotCode={repairDetails.data.slotCode} />
      )}
      {qualityTask && staffDelivery && (
        <div className="staff-stocking-section">
          {quality.isPending ? (
            <p role="status">Đang tải phản ánh liên quan…</p>
          ) : quality.isError ? (
            <>
              <p role="alert">Chưa tải được phản ánh của công việc.</p>
              <IconActionButton
                variant="outline"
                onClick={() => void quality.refetch()}
                action="reload"
                label="Tải lại phản ánh"
              />
            </>
          ) : (
            <QualityComplaintDetails
              detail={quality.data}
              scope="staff"
              hideTaskContext
              onPage={setQualityEvidencePage}
            />
          )}
        </div>
      )}
      {canWorkOnInventory && actorId && (!qualityTask || inventory.data || inventory.isError) && (
        <div className="staff-stocking-section">
          {inventory.data && !compactStaff && (
            <div className="staff-stocking-header">
              <h3>Thao tác tại tủ</h3>
            </div>
          )}
          {inventory.isPending && <p role="status">Đang tải thao tác được giao…</p>}
          {inventory.data && (
            <StaffInventoryMaintenance
              taskId={task.id}
              scope={inventory.data}
              useKioskCode={qualityTask}
            />
          )}
          {inventory.isError && (
            <p role="alert">
              Chưa tải được thao tác được giao
              {inventory.error instanceof ApiError ? ` (HTTP ${inventory.error.status})` : ''}.{' '}
              <IconActionButton
                type="button"
                variant="outline"
                onClick={() => void inventory.refetch()}
                action="reload"
                label="Tải lại"
              />
            </p>
          )}
          {!qualityTask && inventory.data === null && (
            <StaffPreorderFulfillment taskId={task.id} actorId={actorId} active />
          )}
          {!qualityTask &&
            inventory.data === null &&
            preorderPreview.isSuccess &&
            preorderPreview.data.preorders.length === 0 && (
              <StaffStock
                taskId={task.id}
                actorId={actorId}
                sellerId={sellerId}
                role={role}
                active={task.status === 'IN_PROGRESS'}
                apiBase={apiBase}
              />
            )}
        </div>
      )}
      {!managerMonitor && cancelAction}
      {!managerMonitor && openTransitionForm}
      {!managerMonitor && latestReport}
      {qualityTask && role === 'SELLER' && (
        <div className="seller-quality-review-action">
          <a className="button" href="/seller/complaints">
            Duyệt / trả báo cáo <span aria-hidden="true">→</span>
          </a>
        </div>
      )}
      {role === 'SELLER' && choices.length > 0 && !needsRepairContext && transitionForm}
      <div className="staff-secondary-details">
        {taskEvidence}
        {technicianDrawer && technicianIncidentSection}
        {compactStaff && canWorkOnInventory && choices.length > 0 && !needsRepairContext && (
          <details className="staff-report-disclosure">
            <summary>Viết báo cáo</summary>
            {transitionForm}
          </details>
        )}
        {technicianDetailsSection}
        {isManager && role === 'OPERATIONS_MANAGER'
          ? (canEditInstructions ||
              (canReassign &&
                task.kind !== 'KIOSK_REMOVAL' &&
                ['ASSIGNED', 'IN_PROGRESS'].includes(task.status))) && (
              <details className="manager-task-adjustments">
                <summary>Điều chỉnh phân công</summary>
                {assignmentAdjustments}
              </details>
            )
          : assignmentAdjustments}
      </div>
      {managerMonitor && cancelAction}
      {managerMonitor && openTransitionForm}
      {needsRepairContext && taskOpen && repairDetails.isPending && (
        <p role="status">Đang kiểm tra ô tủ của công việc…</p>
      )}
      {needsRepairContext && taskOpen && repairDetails.isError && (
        <div>
          <p role="alert">Chưa kiểm tra được ô tủ. Tải lại trước khi gửi báo cáo.</p>
          <IconActionButton
            type="button"
            variant="outline"
            onClick={() => void repairDetails.refetch()}
            action="reload"
            label="Tải lại thông tin ô tủ"
          />
        </div>
      )}
      {!technicianDrawer && slotRepair && taskOpen && repairDetails.data.slotStatus === 'FAULT' && (
        <TechnicianRepairAccess taskId={task.id} slotCode={repairDetails.data.slotCode} />
      )}
      {!technicianDrawer && technicianIncidentSection}
      {conflictVersion !== null &&
        (needsLatestVersion ? (
          <div>
            <p role="alert">Công việc đã thay đổi. Tải lại để xem hướng dẫn và trạng thái mới.</p>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void refreshTask()}
            >
              {busy ? 'Đang tải…' : 'Tải hướng dẫn mới'}
            </Button>
          </div>
        ) : (
          <p role="status">Đã tải công việc mới nhất. Kiểm tra hướng dẫn trước khi gửi lại.</p>
        ))}
      {reviewingRemoval && (
        <p>
          Chờ duyệt báo cáo tại <a href="/operations/terminations">Chấm dứt thuê kiosk</a>.
        </p>
      )}
    </>
  );
  const taskDestination = (
    <div className={`staff-task-destination-card${isTechnician ? 'technician-destination' : ''}`}>
      {incidentPanel && (
        <dl className="incident-panel-summary">
          <div>
            <dt>{task.incidentId ? 'Mã sự cố' : 'Mã công việc'}</dt>
            <dd>
              <abbr title={incidentReference}>{incidentReference.slice(0, 8)}</abbr>
            </dd>
          </div>
          <div>
            <dt>Kỹ thuật viên phụ trách</dt>
            <dd>{task.assigneeName || 'Chưa phân công'}</dd>
          </div>
          {task.createdAt && (
            <div>
              <dt>Thời gian tạo</dt>
              <dd>
                <time dateTime={task.createdAt}>{formatTaskDate(task.createdAt)}</time>
              </dd>
            </div>
          )}
        </dl>
      )}
      <div className="staff-destination-row">
        <p className="staff-destination-address">
          <MapPin size={16} aria-hidden="true" />
          <span className="staff-destination-text">
            <span>{task.address || 'Chưa cập nhật địa chỉ kiosk'}</span>
            {task.shopName && !compactStaff ? (
              <span className="staff-destination-shop">{task.shopName}</span>
            ) : null}
          </span>
        </p>
        {isTechnician &&
          task.address &&
          !(technicianDrawer && task.address.trim().toLowerCase() === 'trong kho') && (
            <a
              className="tech-maps-link"
              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(task.address)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Chỉ đường đến kiosk
            </a>
          )}
      </div>
      {incidentPanel && task.address && (
        <div className="incident-address-actions">
          <Button type="button" variant="outline" onClick={() => void copyKioskAddress()}>
            Sao chép địa chỉ
          </Button>
          {addressCopyStatus && <span role="status">{addressCopyStatus}</span>}
        </div>
      )}
      {incidentPanel && repairDetails.data?.slotCode && (
        <p className="technician-assigned-slot">
          Mã ô tủ cần kiểm tra <strong>{repairDetails.data.slotCode}</strong>
        </p>
      )}
      {task.instructions && (
        <div
          className="staff-instructions-callout"
          data-preview={compactStaff && !staffOpen ? 'true' : undefined}
        >
          <div className="staff-instructions-head">
            <Store size={14} aria-hidden="true" />
            <strong>
              {task.kind === 'INCIDENT' || task.kind === 'KIOSK_REMOVAL'
                ? 'Hướng dẫn từ quản lý:'
                : 'Ghi chú từ shop:'}
            </strong>
          </div>
          {incidentPanel && assignmentEvent && (
            <p className="incident-assignment-meta">
              {assignmentEvent.actorName && <span>{assignmentEvent.actorName} · </span>}
              <time dateTime={assignmentEvent.createdAt}>
                {formatTaskDate(assignmentEvent.createdAt)}
              </time>
            </p>
          )}
          {incidentPanel && instructionLines.length > 1 ? (
            <ul className="incident-instructions-list">
              {instructionLines.map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ul>
          ) : (
            <p>{task.instructions}</p>
          )}
        </div>
      )}
      {blocker && (
        <p className="staff-task-blocker">
          <strong>Chưa thể thao tác:</strong> {blocker}
        </p>
      )}
    </div>
  );
  const managerSummary = (
    <dl className="manager-task-summary">
      <div>
        <dt>Kỹ thuật viên</dt>
        <dd>{task.assigneeName || 'Chưa phân công'}</dd>
      </div>
      <div>
        <dt>Địa điểm</dt>
        <dd>
          {task.address || 'Chưa có địa chỉ'}
          {task.shopName && <span>{task.shopName}</span>}
          {reviewingIncident && task.address && (
            <span className="manager-address-actions">
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(task.address)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Chỉ đường
              </a>
              <button type="button" onClick={() => void copyKioskAddress()}>
                Sao chép
              </button>
              {addressCopyStatus && <span role="status">{addressCopyStatus}</span>}
            </span>
          )}
        </dd>
      </div>
      {reviewingIncident && (
        <div>
          <dt>Mã sự cố</dt>
          <dd title={incidentReference}>{incidentCode(incidentReference)}</dd>
        </div>
      )}
      {reviewingIncident && repairDetails.data?.slotCode && (
        <div>
          <dt>Ô cần kiểm tra</dt>
          <dd>{repairDetails.data.slotCode}</dd>
        </div>
      )}
      {task.instructions && (
        <div data-wide>
          <dt>Hướng dẫn</dt>
          <dd>{task.instructions}</dd>
        </div>
      )}
      {task.report && !reviewingIncident && (
        <div data-wide>
          <dt>{task.status === 'IN_PROGRESS' ? 'Cập nhật mới nhất' : 'Báo cáo'}</dt>
          <dd>{task.report}</dd>
        </div>
      )}
      {blocker && (
        <div data-wide>
          <dt>Chưa thể thao tác</dt>
          <dd>{blocker}</dd>
        </div>
      )}
    </dl>
  );
  const taskDetails = reviewingIncident ? (
    <ManagerTaskReview
      task={task}
      apiBase={apiBase}
      actorId={actorId}
      sellerId={sellerId}
      role={role}
      readOnly={readOnly}
      evidence={taskEvidence}
      summary={managerSummary}
      decision={choices.length > 0 ? transitionForm : null}
      showReadiness={taskOpen && reviewRequiresSlotCheck}
      readinessError={repairDetails.isError}
      onRetryReadiness={() => void repairDetails.refetch()}
      checkingReadiness={repairDetails.isPending}
    />
  ) : (
    <>
      {managerMonitor ? managerSummary : !isTechnician && !panelOnly && taskDestination}
      {compactStaff ? (
        <>
          {!panelOnly && (
            <Button
              type="button"
              variant={
                !staffOpen && (task.status === 'ASSIGNED' || task.status === 'IN_PROGRESS')
                  ? 'default'
                  : 'outline'
              }
              className="staff-task-open"
              aria-expanded={staffOpen}
              aria-controls={`staff-body-${task.id}`}
              onClick={onToggleStaff}
            >
              {staffOpen ? 'Thu gọn' : startingDelivery ? 'Mở công việc' : nextLabel}
              <ChevronDown size={16} aria-hidden="true" />
            </Button>
          )}
          {staffOpen && (
            <SidePanel
              title={`${deliveryTitle} · ${task.kioskName}`}
              className="staff-work-panel"
              onClose={() => onToggleStaff?.()}
              headerActions={
                <span className="staff-task-label" data-status={task.status}>
                  {TASK_STATUS_LABELS[task.status] || task.status}
                </span>
              }
            >
              <div id={`staff-body-${task.id}`} className="staff-task-body">
                <div className="staff-work-panel-summary">{taskDestination}</div>
                {inventory.data && !canWorkOnInventory && (
                  <StaffOperationFlowers scope={inventory.data} />
                )}
                {(task.status === 'SUBMITTED' || task.status === 'COMPLETED') && (
                  <div className="staff-work-outcome" data-status={task.status}>
                    <p className="staff-work-outcome-title">
                      {task.status === 'SUBMITTED'
                        ? 'Báo cáo đã gửi và đang chờ chủ shop duyệt.'
                        : 'Chủ shop đã xác nhận hoàn thành công việc.'}
                    </p>
                    {task.report && (
                      <p className="staff-work-outcome-report">
                        <span>Báo cáo gần nhất:</span> {task.report}
                      </p>
                    )}
                  </div>
                )}
                {taskContent}
                {error && <p role="alert">{error}</p>}
                {uncertain && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void refreshTask()}
                  >
                    Kiểm tra trạng thái mới nhất
                  </Button>
                )}
              </div>
            </SidePanel>
          )}
        </>
      ) : technicianDrawer ? (
        <div className="technician-drawer-body">
          {taskDestination}
          {(task.status === 'SUBMITTED' || task.status === 'COMPLETED') && (
            <section
              className="staff-work-outcome incident-report"
              data-status={task.status}
              aria-label="Báo cáo công việc"
            >
              <h3>
                {task.status === 'SUBMITTED'
                  ? 'Nội dung báo cáo gửi duyệt'
                  : 'Kết quả công việc đã duyệt'}
              </h3>
              {submittedEvent && (
                <time dateTime={submittedEvent.createdAt}>
                  Gửi lúc {formatTaskDate(submittedEvent.createdAt)}
                </time>
              )}
              {task.report && <p className="staff-work-outcome-report">{task.report}</p>}
              {!task.report && <p>Chưa có nội dung báo cáo.</p>}
            </section>
          )}
          <div className="staff-task-body">{taskContent}</div>
        </div>
      ) : isTechnician ? (
        <details
          className="technician-task-body"
          onToggle={(event) => {
            setTaskOpen(event.currentTarget.open);
            onOpenChange?.(task.id, event.currentTarget.open);
          }}
        >
          <summary>
            {nextLabel}
            <span className="sr-only"> · {task.kioskName}</span>
          </summary>
          <p className="technician-next-step">
            {TASK_WORKER_NEXT_STEPS[task.status] || 'Kiểm tra trạng thái công việc.'}
          </p>
          {taskDestination}
          {taskContent}
        </details>
      ) : (
        <div className="staff-task-body">{taskContent}</div>
      )}
    </>
  );
  if (compactStaff && panelOnly) return taskDetails;
  return (
    <article
      ref={cardRef}
      hidden={hidden}
      className={
        compactStaff ? 'staff-task-card staff-task-compact' : 'staff-task-card member-empty'
      }
      aria-labelledby={technicianDrawer ? undefined : `task-${task.id}`}
    >
      {!technicianDrawer && (
        <div className="staff-task-heading">
          <div>
            <CardTitle id={`task-${task.id}`}>
              {task.kind === 'INCIDENT'
                ? 'Kiểm tra sự cố'
                : task.kind === 'KIOSK_REMOVAL'
                  ? 'Tháo dỡ kiosk'
                  : deliveryTitle}{' '}
              {!(role === 'SELLER' && initiallyOpen) && <>· {task.kioskName}</>}
            </CardTitle>
            {!isTechnician && !compactStaff && role !== 'OPERATIONS_MANAGER' && (
              <p className="staff-assignee-text">
                Người thực hiện: <strong>{task.assigneeName}</strong>
              </p>
            )}
          </div>
          <span className="staff-task-label" data-status={task.status}>
            {TASK_STATUS_LABELS[task.status] || task.status}
          </span>
        </div>
      )}
      {showIncidentOutcome && !technicianDrawer && (
        <p className="manager-incident-outcome" role="status">
          {repairDetails.data?.incident
            ? `Sự cố: ${TASK_DETAIL_STATES[repairDetails.data.incident.status] || repairDetails.data.incident.status}`
            : repairDetails.isError
              ? 'Chưa tải được trạng thái sự cố.'
              : repairDetails.isPending
                ? 'Đang kiểm tra trạng thái sự cố…'
                : 'Chưa có thông tin trạng thái sự cố.'}
        </p>
      )}
      {!initiallyOpen &&
      ((isManager && role === 'OPERATIONS_MANAGER') || (role === 'ADMIN' && readOnly)) ? (
        <details
          className="manager-task-details"
          onToggle={(event) => {
            setTaskOpen(event.currentTarget.open);
            onOpenChange?.(task.id, event.currentTarget.open);
          }}
        >
          <summary>
            {role === 'ADMIN'
              ? 'Xem báo cáo'
              : task.status === 'SUBMITTED'
                ? 'Kiểm tra báo cáo'
                : 'Xem chi tiết'}
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          {taskDetails}
        </details>
      ) : (
        taskDetails
      )}
      {error && <p role="alert">{error}</p>}
      {uncertain && (
        <Button type="button" variant="outline" disabled={busy} onClick={() => void refreshTask()}>
          {busy ? 'Đang kiểm tra trạng thái…' : 'Kiểm tra lại trạng thái công việc'}
        </Button>
      )}
      {notice && <p role="status">{notice}</p>}
    </article>
  );
}
