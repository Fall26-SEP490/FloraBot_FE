import { Button } from '@florabot/ui';
import type { ReactNode } from 'react';
import type { ActiveTaskRole, Task } from '../task-management.types';
import StaffTaskDetails from './StaffTaskDetails';
import RepairReadinessPanel from './RepairReadinessPanel';
import styles from './manager-review.module.css';

export default function ManagerTaskReview({
  task,
  apiBase,
  actorId,
  sellerId,
  role,
  readOnly,
  evidence,
  location,
  decision,
  showReadiness,
  readinessError,
  checkingReadiness,
  onRetryReadiness,
}: {
  task: Task;
  apiBase: string;
  actorId?: string;
  sellerId?: string | null;
  role: ActiveTaskRole;
  readOnly: boolean;
  evidence: ReactNode;
  location: ReactNode;
  decision: ReactNode;
  showReadiness: boolean;
  readinessError: boolean;
  checkingReadiness: boolean;
  onRetryReadiness: () => void;
}) {
  return (
    <div className={styles.review}>
      <div className={styles.overview}>
        <section className={styles.report} aria-label="Báo cáo kỹ thuật viên">
          <h4>Nội dung báo cáo gửi duyệt</h4>
          <p>{task.report || 'Chưa có nội dung báo cáo.'}</p>
        </section>
        <div className={styles.evidence}>{evidence}</div>
        <details className={styles.context}>
          <summary>Địa điểm & hướng dẫn</summary>
          {location}
        </details>
        <div className={styles.history}>
          <StaffTaskDetails
            taskId={task.id}
            version={task.version}
            apiBase={apiBase}
            admin
            readOnly={readOnly}
            actorId={actorId}
            sellerId={sellerId}
            role={role}
            initiallyExpanded
          />
        </div>
      </div>
      <div className={styles.decision}>
        <h4 className={styles.decisionTitle}>Quyết định nghiệm thu</h4>
        {checkingReadiness && <p role="status">Đang kiểm tra thông tin sự cố…</p>}
        {readinessError && (
          <div>
            <p role="alert">Chưa tải được thông tin để nghiệm thu.</p>
            <Button type="button" variant="outline" onClick={onRetryReadiness}>
              Tải lại thông tin sự cố
            </Button>
          </div>
        )}
        {showReadiness && (
          <RepairReadinessPanel
            taskId={task.id}
            apiBase={apiBase}
            actorId={actorId}
            version={task.version}
            phase="review"
          />
        )}
        {decision}
      </div>
    </div>
  );
}
