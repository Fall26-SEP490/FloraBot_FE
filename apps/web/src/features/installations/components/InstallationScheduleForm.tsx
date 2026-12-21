import Link from 'next/link';
import Select from '@/shared/components/Select';
import { useEffect, useId, useState } from 'react';
import VietnamDateInput from '@/shared/components/VietnamDateInput';
import { Button, ClipboardList } from '@florabot/ui';
import type { UseQueryResult } from '@tanstack/react-query';
import type { AccountDirectoryItem } from '../../account-management/account-management.types';
import type { EligibleKioskResponse, KioskApplicationResponse } from '../installations.types';
import { earliestInstallationStart } from '../installations.utils';

const installationTimes = [
  ...Array.from({ length: 96 }, (_, index) =>
    [Math.floor(index / 4), (index % 4) * 15]
      .map((value) => String(value).padStart(2, '0'))
      .join(':'),
  ),
  '23:59',
];

interface InstallationScheduleFormProps {
  appDetail: KioskApplicationResponse;
  selectedTechId: string;
  onSelectTechId: (id: string) => void;
  selectedKioskId: string;
  onSelectKioskId: (id: string) => void;
  scheduledDate: string;
  onScheduledDateChange: (date: string) => void;
  timeWindow: string;
  onTimeWindowChange: (time: string) => void;
  activeTechnicians: AccountDirectoryItem[];
  techniciansQuery: UseQueryResult<AccountDirectoryItem[], Error>;
  eligibleKiosks: EligibleKioskResponse[];
  eligibleKiosksQuery: UseQueryResult<EligibleKioskResponse[], Error>;
  onSubmit: () => void;
  isPending: boolean;
}

export function InstallationScheduleForm({
  appDetail,
  selectedTechId,
  onSelectTechId,
  selectedKioskId,
  onSelectKioskId,
  scheduledDate,
  onScheduledDateChange,
  timeWindow,
  onTimeWindowChange,
  activeTechnicians,
  techniciansQuery,
  eligibleKiosks,
  eligibleKiosksQuery,
  onSubmit,
  isPending,
}: InstallationScheduleFormProps) {
  const techSelectId = useId();
  const kioskSelectId = useId();
  const scheduleDateId = useId();
  const timeWindowId = useId();
  const [earliestStart, setEarliestStart] = useState(earliestInstallationStart);
  useEffect(() => {
    const timer = window.setInterval(() => setEarliestStart(earliestInstallationStart()), 5_000);
    return () => window.clearInterval(timer);
  }, []);

  const [savedStart = '', savedEnd = ''] = timeWindow.split(' - ');
  const earliestDate = earliestStart.slice(0, 10);
  const canChooseTime = scheduledDate >= earliestDate;
  const getTimeChoices = (saved: string) =>
    installationTimes.includes(saved) || !saved
      ? installationTimes
      : [...installationTimes, saved].sort();
  const startChoices = canChooseTime
    ? getTimeChoices(savedStart).filter(
        (time) => time < '23:59' && scheduledDate + 'T' + time >= earliestStart,
      )
    : [];
  const startTime = startChoices.includes(savedStart) ? savedStart : '';
  const endChoices = startTime ? getTimeChoices(savedEnd).filter((time) => time > startTime) : [];
  const endTime = endChoices.includes(savedEnd) ? savedEnd : '';
  const reservedKioskId = appDetail.assignedKioskId;
  const kioskStillAvailable =
    eligibleKiosks.some((kiosk) => kiosk.id === selectedKioskId) ||
    (!!reservedKioskId && reservedKioskId === selectedKioskId);

  return (
    <div className="operations-action-card installation-schedule">
      <span className="installation-eyebrow">Bước 02 · Phân công</span>
      <div className="installation-schedule-header">
        <h3>Xếp lịch lắp đặt</h3>
        {appDetail.status === 'CONFIRMED' && !reservedKioskId && (
          <Link className="button button-outline" href="/operations/kiosks">
            Xem tủ trong kho
          </Link>
        )}
      </div>
      <p>
        {reservedKioskId
          ? 'Hồ sơ đã có tủ. Chọn kỹ thuật viên và thời gian lắp đặt.'
          : `Chọn kỹ thuật viên và tủ trống có đủ ${appDetail.totalSlots} ô theo hồ sơ.`}
      </p>

      <div className="form-fields-grid-2 installation-schedule-fields">
        <div className="kiosk-form-field">
          <label htmlFor={techSelectId}>Kỹ thuật viên phụ trách</label>
          <Select
            id={techSelectId}
            value={selectedTechId}
            onChange={(e) => onSelectTechId(e.target.value)}
          >
            <option value="">-- Chọn kỹ thuật viên --</option>
            {activeTechnicians.map((t) => (
              <option key={t.id} value={t.id}>
                {t.fullName} ({t.phone || t.email})
              </option>
            ))}
          </Select>
          {techniciansQuery.isError && (
            <p role="alert" className="kiosk-field-error">
              Không tải được kỹ thuật viên.{' '}
              <button type="button" onClick={() => void techniciansQuery.refetch()}>
                Thử lại
              </button>
            </p>
          )}
          {techniciansQuery.isPending && <small role="status">Đang tải kỹ thuật viên…</small>}
          {techniciansQuery.isSuccess && activeTechnicians.length === 0 && (
            <small className="kiosk-field-error">
              Không có kỹ thuật viên ACTIVE nào. Vui lòng kích hoạt trong mục Kỹ thuật viên.
            </small>
          )}
        </div>

        <div className="kiosk-form-field">
          {reservedKioskId ? (
            <>
              <span id={kioskSelectId} className="installation-assigned-kiosk-label">
                Tủ kiosk cấp phát
              </span>
              <div
                role="group"
                aria-labelledby={kioskSelectId}
                className="installation-assigned-kiosk"
              >
                {appDetail.assignedKioskCode ||
                  eligibleKiosks.find((kiosk) => kiosk.id === reservedKioskId)?.code ||
                  reservedKioskId}
              </div>
            </>
          ) : (
            <>
              <label htmlFor={kioskSelectId}>Tủ kiosk cấp phát</label>
              <Select
                id={kioskSelectId}
                value={kioskStillAvailable ? selectedKioskId : ''}
                onChange={(e) => onSelectKioskId(e.target.value)}
              >
                <option value="">-- Chọn tủ kiosk phù hợp --</option>
                {eligibleKiosks.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.code} - {k.name} ({k.slotCount} ô: {k.walkInSlots} bán sẵn ·{' '}
                    {k.preorderSlots} đặt trước) [{k.status}]
                  </option>
                ))}
              </Select>
            </>
          )}
          {!reservedKioskId &&
            selectedKioskId &&
            !kioskStillAvailable &&
            eligibleKiosksQuery.isSuccess && (
              <small role="status">
                Tủ đã chọn không còn khả dụng. Vui lòng chọn lại tủ trước khi lưu.
              </small>
            )}
          {!reservedKioskId && eligibleKiosksQuery.isError && (
            <p role="alert" className="kiosk-field-error">
              Không tải được tủ khả dụng.{' '}
              <button type="button" onClick={() => void eligibleKiosksQuery.refetch()}>
                Thử lại
              </button>
            </p>
          )}
          {!reservedKioskId && eligibleKiosksQuery.isPending && (
            <small role="status">Đang tải tủ phù hợp…</small>
          )}
          {eligibleKiosksQuery.isSuccess &&
            eligibleKiosks.length === 0 &&
            !appDetail.assignedKioskId && (
              <small className="kiosk-field-error">
                Chưa có tủ phù hợp với {appDetail.totalSlots} ô. Bạn có thể chuẩn bị tủ trong Danh
                sách tủ.
              </small>
            )}
        </div>

        <div className="kiosk-form-field">
          <label htmlFor={scheduleDateId}>Ngày dự kiến lắp đặt</label>
          <VietnamDateInput
            id={scheduleDateId}
            label="Ngày dự kiến lắp đặt"
            value={scheduledDate}
            min={earliestDate}
            onValueChange={onScheduledDateChange}
          />
        </div>
        <div className="kiosk-form-field">
          <span id={timeWindowId} className="installation-time-label">
            Khung giờ
          </span>
          <div className="installation-time-range" role="group" aria-labelledby={timeWindowId}>
            <Select
              aria-label="Giờ bắt đầu"
              value={startTime}
              disabled={startChoices.length === 0}
              onChange={(event) => {
                const start = event.target.value;
                const end = endTime > start ? endTime : '';
                onTimeWindowChange(start + ' - ' + end);
              }}
            >
              <option value="">Bắt đầu</option>
              {startChoices.map((time) => (
                <option key={time} value={time}>
                  {time}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Giờ kết thúc"
              value={endTime}
              disabled={!startTime}
              onChange={(event) => onTimeWindowChange(startTime + ' - ' + event.target.value)}
            >
              <option value="">Kết thúc</option>
              {endChoices.map((time) => (
                <option key={time} value={time}>
                  {time}
                </option>
              ))}
            </Select>
          </div>
          <small>
            Giờ Việt Nam{canChooseTime && !startChoices.length && ' · Chọn ngày khác để xếp lịch'}
          </small>
        </div>
      </div>

      <div className="installation-schedule-footer">
        <p className="installation-field-note">
          Tủ OFFLINE vẫn có thể được phân công trước khi lắp đặt và kết nối.
        </p>
        <Button
          onClick={onSubmit}
          disabled={
            isPending ||
            !startTime ||
            !endTime ||
            !kioskStillAvailable ||
            techniciansQuery.isPending ||
            techniciansQuery.isError ||
            (!reservedKioskId && (eligibleKiosksQuery.isPending || eligibleKiosksQuery.isError))
          }
        >
          <ClipboardList size={18} aria-hidden="true" />
          {isPending ? 'Đang lưu...' : 'Lưu lịch & Phân công'}
        </Button>
      </div>
    </div>
  );
}
