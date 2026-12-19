import { Check } from '@florabot/ui';
import { formatDateVN } from '../../installations/installations.utils';
import type { KioskApplicationResponse } from '../../installations/installations.types';

interface ApplicationTimelineProps {
  status: KioskApplicationResponse['status'];
  scheduledDate?: string | null;
}

type StepState = 'done' | 'current' | 'pending';

interface TimelineStepItem {
  number: number;
  title: string;
  sub: string;
  state: StepState;
}

export function ApplicationTimeline({ status, scheduledDate }: ApplicationTimelineProps) {
  const isRefundFlow = status === 'REFUND_PENDING' || status === 'REFUNDED';

  const isAfterReview = [
    'CONFIRMED',
    'SCHEDULED',
    'INSTALLING',
    'AWAITING_HANDOVER',
    'ACTIVE',
  ].includes(status);
  const isAfterSchedule = ['INSTALLING', 'AWAITING_HANDOVER', 'ACTIVE'].includes(status);
  const isAfterInstall = ['AWAITING_HANDOVER', 'ACTIVE'].includes(status);

  const steps: TimelineStepItem[] = isRefundFlow
    ? [
        {
          number: 1,
          title: 'Thanh toán',
          sub: 'Đã nộp',
          state: 'done',
        },
        {
          number: 2,
          title: 'Duyệt hoàn tiền',
          sub: status === 'REFUNDED' ? 'Đã duyệt' : 'Đang xử lý',
          state: status === 'REFUNDED' ? 'done' : 'current',
        },
        {
          number: 3,
          title: 'Chuyển khoản hoàn',
          sub: status === 'REFUNDED' ? 'Đã hoàn tiền' : 'Chờ chuyển khoản',
          state: status === 'REFUNDED' ? 'done' : 'pending',
        },
      ]
    : [
        {
          number: 1,
          title: 'Thanh toán',
          sub: status === 'AWAITING_PAYMENT' ? 'Chờ nộp' : 'Đã nộp',
          state: status === 'AWAITING_PAYMENT' ? 'current' : 'done',
        },
        {
          number: 2,
          title: 'Xác nhận',
          sub: isAfterReview ? 'Đã duyệt' : 'Chờ gọi',
          state:
            status === 'PAID_REVIEW' || status === 'UNDER_REVIEW'
              ? 'current'
              : isAfterReview
                ? 'done'
                : 'pending',
        },
        {
          number: 3,
          title: 'Lên lịch',
          sub: scheduledDate ? formatDateVN(scheduledDate) : 'Chờ lịch',
          state:
            status === 'CONFIRMED' || status === 'SCHEDULED'
              ? 'current'
              : isAfterSchedule
                ? 'done'
                : 'pending',
        },
        {
          number: 4,
          title: 'Lắp đặt',
          sub: status === 'INSTALLING' ? 'Đang lắp' : isAfterInstall ? 'Đã xong' : 'Chờ lắp',
          state: status === 'INSTALLING' ? 'current' : isAfterInstall ? 'done' : 'pending',
        },
        {
          number: 5,
          title: 'Bàn giao',
          sub:
            status === 'ACTIVE'
              ? 'Hoàn tất'
              : status === 'AWAITING_HANDOVER'
                ? 'Đang duyệt'
                : 'Chờ duyệt',
          state:
            status === 'AWAITING_HANDOVER' ? 'current' : status === 'ACTIVE' ? 'done' : 'pending',
        },
      ];

  return (
    <nav
      className="kiosk-timeline ue-timeline"
      aria-label={isRefundFlow ? 'Tiến độ hoàn tiền' : 'Tiến độ xử lý hồ sơ'}
    >
      <ol className="timeline-steps">
        {steps.map((step) => {
          const stateClass =
            step.state === 'current'
              ? 'is-current'
              : step.state === 'done'
                ? 'is-done'
                : 'is-pending';
          return (
            <li
              key={step.number}
              className={`timeline-step ${stateClass}`}
              aria-current={step.state === 'current' ? 'step' : undefined}
            >
              <div className="step-marker" aria-hidden="true">
                {step.state === 'done' ? <Check size={14} strokeWidth={2.5} /> : step.number}
              </div>
              <div className="step-content">
                <span className="step-title">{step.title}</span>
                <span className="step-sub">{step.sub}</span>
              </div>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
