'use client';

import IconActionButton from '@/shared/components/IconActionButton';
import Select from '@/shared/components/Select';
import { catalogOriginPath } from '../catalog.navigation';
import VietnamDateInput from '@/shared/components/VietnamDateInput';
import { vietnamDate } from '@/shared/lib/vietnam-date';
import { pickupTimeAllowed, validPickupTime as isValidPickupTime } from '../pickup-time';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  Check,
  ChevronDown,
  MapPin,
  Minus,
  Plus,
  Package,
  ShieldCheck,
} from '@florabot/ui';
import { ApiError, queryClient, request, sessionQuery } from '@/shared/lib/api';
import type { CatalogItem, CatalogResponse } from '../catalog.types';
import { formatPrice, isPreorder, isPreorderSoldOut, isWalkIn } from '../catalog.utils';
import type { components } from '../../../../../../packages/contracts/src/generated/api';
import { fetchPublicKiosks } from '../../kiosk-location/kiosk-location.api';
import { isValidLatitude, isValidLongitude } from '../../kiosk-location/kiosk-location.utils';
import { useCatalogOrigin } from '../hooks/useCatalogOrigin';

type AvailabilityResponse = components['schemas']['KioskPreorderAvailabilityResponse'];
type AccessoryInput = components['schemas']['PreorderAccessoryInput'];
type AccessoryCatalog = components['schemas']['PreorderAccessoryCatalogItem'][];

const briefSuggestions = [
  { label: 'Sinh nhật', text: 'Tặng sinh nhật, hoa tông pastel' },
  { label: 'Kỷ niệm', text: 'Kỷ niệm ngày cưới, hoa hồng đỏ' },
  { label: 'Khai trương', text: 'Chúc mừng khai trương, hoa màu tươi sáng' },
  { label: 'Tặng gia đình', text: 'Tặng gia đình, hoa tông ấm' },
];

function isoDay(value: string) {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(value)) return '';
  const [day, month, year] = value.split('/').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    : '';
}

function distanceOrder(lat: number, lon: number, origin: GeolocationCoordinates) {
  const rad = Math.PI / 180;
  return (
    Math.sin(((lat - origin.latitude) * rad) / 2) ** 2 +
    Math.cos(lat * rad) *
      Math.cos(origin.latitude * rad) *
      Math.sin(((lon - origin.longitude) * rad) / 2) ** 2
  );
}

interface FlowerRequestFormProps {
  item: CatalogItem;
  onOpenChat?: () => void;
  openingChat?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  onBusyChange?: (busy: boolean) => void;
  onUncertainChange?: (uncertain: boolean) => void;
}

export function FlowerRequestForm({
  item,
  onOpenChat,
  openingChat,
  onDirtyChange,
  onBusyChange,
  onUncertainChange,
}: FlowerRequestFormProps) {
  const session = useQuery(sessionQuery);
  const [chosenKioskId, setChosenKioskId] = useState('');
  const kiosks = useQuery({
    queryKey: ['catalog-pickup-kiosks', item.productId, item.sellerId],
    enabled: !item.isDemoSample && isPreorder(item),
    refetchInterval: 60_000,
    queryFn: async () => {
      const matches = new Map<string, CatalogItem>();
      let page = 1;
      let hasMore = true;
      while (hasMore && page <= 100) {
        const result = await request<CatalogResponse>(
          `/shop/catalog?page=${page}&search=${encodeURIComponent(item.name)}`,
        );
        for (const entry of result.items) {
          if (
            entry.productId === item.productId &&
            entry.sellerId === item.sellerId &&
            isPreorder(entry)
          ) {
            matches.set(entry.kioskId, entry);
          }
        }
        hasMore = result.hasMore;
        page++;
      }
      if (hasMore) throw new Error('Danh sách tủ nhận quá dài; chưa tải hết.');
      return [...matches.values()];
    },
  });

  const [pickupDay, setPickupDay] = useState('');
  const [pickupTime, setPickupTime] = useState('');
  const pickupISO = isoDay(pickupDay);
  const pickup = pickupISO && pickupTime ? `${pickupISO}T${pickupTime}` : '';
  const pickupDateForEstimate = pickup ? new Date(`${pickup}:00+07:00`) : null;
  const candidateKiosks = (kiosks.data ?? []).filter((entry) => !isPreorderSoldOut(entry));
  const kioskAvailability = useQuery({
    queryKey: [
      'catalog-kiosk-availability',
      item.productId,
      item.sellerId,
      candidateKiosks.map((k) => k.kioskId).sort(),
      pickup,
    ],
    enabled: candidateKiosks.length > 0,
    queryFn: async () => {
      const checks = await Promise.allSettled(
        candidateKiosks.map(async (entry) => {
          const resp = await request<AvailabilityResponse>(
            `/kiosks/${entry.kioskId}/preorder-availability` +
              (pickupDateForEstimate && isValidPickupTime(pickupDateForEstimate)
                ? `?pickupAt=${encodeURIComponent(pickupDateForEstimate.toISOString())}`
                : ''),
          );
          return { entry, resp };
        }),
      );
      if (checks.length > 0 && checks.every((check) => check.status === 'rejected'))
        throw new Error('Chưa kiểm tra được sức chứa tại các tủ nhận.');
      const available: CatalogItem[] = [];
      for (const result of checks) {
        if (result.status === 'fulfilled' && result.value.resp?.available === true) {
          available.push(result.value.entry);
        }
      }
      return available;
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  const automaticOrigin = useCatalogOrigin(candidateKiosks.length > 1);
  const [manualOrigin, setOrigin] = useState<GeolocationCoordinates | null>(null);
  const origin = manualOrigin ?? automaticOrigin.data ?? null;
  const [locationPending, setLocationPending] = useState(false);
  const [locationError, setLocationError] = useState('');
  const directory = useQuery({
    queryKey: ['public-kiosks'],
    queryFn: fetchPublicKiosks,
    enabled: origin !== null,
    staleTime: 60_000,
  });
  const coordinates = new Map(directory.data?.map((kiosk) => [kiosk.id, kiosk]));
  function distance(entry: CatalogItem) {
    const point = coordinates.get(entry.kioskId);
    return origin && point && isValidLatitude(point.latitude) && isValidLongitude(point.longitude)
      ? distanceOrder(point.latitude, point.longitude, origin)
      : Number.POSITIVE_INFINITY;
  }
  function distanceLabel(entry: CatalogItem) {
    const value = distance(entry);
    if (!Number.isFinite(value)) return '';
    const km = 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(value)));
    return km < 1
      ? `Khoảng ${Math.max(10, Math.round((km * 1000) / 10) * 10)} m`
      : `Khoảng ${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(km)} km`;
  }
  const eligibleKiosks = [...(kioskAvailability.data ?? [])].sort((a, b) => {
    const first = distance(a);
    const second = distance(b);
    return first === second ? a.kioskName.localeCompare(b.kioskName, 'vi') : first - second;
  });
  const kioskListLoading =
    kiosks.isPending || (candidateKiosks.length > 0 && kioskAvailability.isPending);
  const kioskListError = kiosks.isError || kioskAvailability.isError;
  const noKiosksAvailable = !kioskListLoading && !kioskListError && eligibleKiosks.length === 0;
  const nearestKiosk =
    origin && !locationPending && !locationError && directory.isSuccess
      ? eligibleKiosks.find((entry) => Number.isFinite(distance(entry)))
      : undefined;

  const selectedKiosk = chosenKioskId
    ? eligibleKiosks.find((entry) => entry.kioskId === chosenKioskId)
    : eligibleKiosks.length === 1
      ? eligibleKiosks[0]
      : nearestKiosk;
  const kioskId = selectedKiosk?.kioskId ?? '';
  const [accessorySelection, setAccessorySelection] = useState<{
    sellerId: string;
    items: AccessoryInput[];
  }>({ sellerId: item.sellerId, items: [] });
  const selectedAccessories =
    accessorySelection.sellerId === item.sellerId ? accessorySelection.items : [];
  function chooseKiosk(nextKioskId: string) {
    if (nextKioskId === kioskId) return;
    setChosenKioskId(nextKioskId);
    setError('');
  }
  const accessories = useQuery({
    queryKey: ['preorder-accessories', item.sellerId],
    enabled: Boolean(
      item.sellerId && !item.isDemoSample && isPreorder(item) && session.data?.role === 'CUSTOMER',
    ),
    queryFn: async () => {
      const catalog = await request<AccessoryCatalog>(
        `/member/sellers/${item.sellerId}/catalog/accessories`,
      );
      if (!Array.isArray(catalog)) throw new Error('Danh sách phụ kiện không hợp lệ.');
      return catalog;
    },
    refetchOnMount: 'always',
    retry: false,
  });
  const invalidAccessories = selectedAccessories.some(({ accessoryId, quantity }) => {
    const entry = accessories.data?.find(({ id }) => id === accessoryId);
    return !entry || Number(quantity) > Number(entry.availableQuantity);
  });
  const accessorySubtotal =
    invalidAccessories || (accessories.isError && selectedAccessories.length)
      ? null
      : selectedAccessories.reduce((sum, { accessoryId, quantity }) => {
          const entry = accessories.data?.find(({ id }) => id === accessoryId);
          return sum + Number(entry?.price) * Number(quantity);
        }, 0);
  function setAccessoryQuantity(accessoryId: string, quantity: number) {
    const other = selectedAccessories.filter((entry) => entry.accessoryId !== accessoryId);
    setAccessorySelection({
      sellerId: item.sellerId,
      items: quantity > 0 ? [...other, { accessoryId, quantity }] : other,
    });
    setError('');
  }
  function refreshKiosks() {
    void kiosks.refetch().then(() => {
      if (candidateKiosks.length > 0) void kioskAvailability.refetch();
    });
  }
  function locate() {
    setLocationError('');
    if (!window.isSecureContext) {
      setLocationError(
        'Trình duyệt cần kết nối HTTPS để lấy vị trí. Bạn vẫn có thể chọn tủ theo tên.',
      );
      return;
    }
    if (!navigator.geolocation) {
      setLocationError('Trình duyệt này không hỗ trợ lấy vị trí. Bạn có thể chọn tủ theo tên.');
      return;
    }
    setLocationPending(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setOrigin(position.coords);
        setLocationPending(false);
        void directory.refetch();
      },
      (cause) => {
        setLocationError(
          cause.code === 1
            ? 'Bạn chưa cho phép truy cập vị trí. Bật quyền vị trí trong trình duyệt rồi thử lại, hoặc chọn tủ theo tên.'
            : cause.code === 3
              ? 'Lấy vị trí quá lâu. Bạn có thể thử lại hoặc chọn tủ theo tên.'
              : 'Chưa xác định được vị trí của bạn. Bật định vị rồi thử lại hoặc chọn tủ theo tên.',
        );
        setLocationPending(false);
      },
      { timeout: 10_000, maximumAge: 30_000 },
    );
  }
  const availability = useQuery({
    queryKey: ['preorder-availability', kioskId, pickup],
    enabled: Boolean(kioskId && pickupDateForEstimate && isValidPickupTime(pickupDateForEstimate)),
    queryFn: () =>
      request<AvailabilityResponse>(
        `/kiosks/${kioskId}/preorder-availability?pickupAt=${encodeURIComponent(new Date(`${pickup}:00+07:00`).toISOString())}`,
      ),
    staleTime: 15_000,
  });
  const [instructions, setInstructions] = useState('');
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [stockConflictKiosk, setStockConflictKiosk] = useState<string | null>(null);
  // A retry of an unconfirmed request can still succeed with its existing request ID.
  const soldOut =
    !uncertain &&
    ((stockConflictKiosk !== null && (!kioskId || stockConflictKiosk === kioskId)) ||
      isPreorderSoldOut(selectedKiosk ?? item));
  const [error, setError] = useState('');
  const [pickupError, setPickupError] = useState('');
  const [briefError, setBriefError] = useState('');
  const pickupRef = useRef<HTMLButtonElement>(null);
  const [calendarNow, setCalendarNow] = useState(Date.now);
  useEffect(() => {
    const update = () => setCalendarNow(Date.now());
    const timer = window.setInterval(update, 30_000);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, []);
  const currentPickupError =
    pickupError ||
    (pickup && !pickupTimeAllowed(pickupISO, pickupTime, calendarNow)
      ? 'Giờ nhận phải sau ít nhất 1 giờ và trong 30 ngày kể từ lúc đặt.'
      : '');
  const timeRef = useRef<HTMLSelectElement>(null);
  const briefRef = useRef<HTMLTextAreaElement>(null);
  const [done, setDone] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const dirty =
    !done &&
    Boolean(pickupDay || pickupTime || instructions || chosenKioskId || selectedAccessories.length);
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);
  useEffect(() => {
    onUncertainChange?.(uncertain);
  }, [uncertain, onUncertainChange]);

  // Keep the same request identity and payload after a network timeout.
  const pending = useRef<{
    id: string;
    kind: 'CUSTOM';
    productId: string;
    kioskId: string;
    pickupAt: string;
    instructions: string;
    accessories: AccessoryInput[];
  } | null>(null);
  const sending = useRef(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (sending.current || !isPreorder(item) || item.isDemoSample || soldOut) return;
    setError('');
    setPickupError('');
    setBriefError('');
    if (!pending.current) {
      if (!selectedKiosk || kioskListLoading || kioskListError) {
        setError('Chưa xác minh được tủ nhận hoa. Hãy tải lại danh sách tủ.');
        return;
      }
      if (invalidAccessories || (accessories.isError && selectedAccessories.length)) {
        setError('Kiểm tra lại phụ kiện đã chọn hoặc bỏ phụ kiện để tiếp tục.');
        return;
      }
      const pickupDate = new Date(`${pickup}:00+07:00`);
      if (!isValidPickupTime(pickupDate)) {
        setPickupError('Giờ nhận phải sau ít nhất 1 giờ và trong 30 ngày kể từ lúc đặt.');
        if (pickupDay && !pickupTime) timeRef.current?.focus();
        else pickupRef.current?.focus();
        return;
      }
      if (availability.data && availability.data.available === false) {
        setError(availability.data.message || 'Tủ nhận hiện không còn sức chứa đặt trước.');
        return;
      }
      const brief = instructions.trim();
      if (brief.length < 10 || brief.length > 2000) {
        setBriefError('Nhập mong muốn từ 10 đến 2.000 ký tự để shop báo giá.');
        briefRef.current?.focus();
        return;
      }

      pending.current = {
        id: crypto.randomUUID(),
        kind: 'CUSTOM',
        productId: item.productId,
        kioskId: selectedKiosk.kioskId,
        pickupAt: pickupDate.toISOString(),
        instructions: brief,
        accessories: selectedAccessories,
      };
    }
    sending.current = true;
    setBusy(true);

    try {
      await request('/member/preorders', pending.current);
      setSubmittedId(pending.current.id);
      setDone(true);
      await queryClient.invalidateQueries({ queryKey: ['web-orders'] });
    } catch (cause) {
      if (
        cause instanceof ApiError &&
        cause.status === 409 &&
        cause.code === 'PREORDER_PRODUCT_OUT_OF_STOCK'
      ) {
        setStockConflictKiosk(pending.current?.kioskId ?? kioskId);
        void Promise.all([
          queryClient.invalidateQueries({ queryKey: ['web-catalog'] }),
          queryClient.invalidateQueries({ queryKey: ['web-catalog-detail', item.productId] }),
          queryClient.invalidateQueries({ queryKey: ['landing-catalog-preview'] }),
          queryClient.invalidateQueries({
            queryKey: ['catalog-pickup-kiosks', item.productId, item.sellerId],
          }),
          queryClient.invalidateQueries({
            queryKey: ['catalog-kiosk-availability', item.productId, item.sellerId],
          }),
        ]);
      } else {
        if (
          cause instanceof ApiError &&
          cause.status === 409 &&
          pending.current?.accessories?.length
        ) {
          void accessories.refetch();
        }
        setError(
          cause instanceof ApiError
            ? cause.code === 'PREORDER_ACCESSORY_NOT_IN_SHOP'
              ? 'Phụ kiện đã chọn không còn thuộc kho shop. Kiểm tra lại hoặc chọn chỉ đặt hoa.'
              : cause.message
            : 'Chưa xác nhận được kết quả. Kiểm tra tài khoản hoặc gửi lại cùng yêu cầu.',
        );
      }
      if (
        cause instanceof ApiError &&
        cause.status >= 400 &&
        cause.status < 500 &&
        cause.status !== 408
      ) {
        pending.current = null;
        setUncertain(false);
      } else {
        setUncertain(true);
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  if (!isPreorder(item)) {
    return (
      <div className="flower-request-notice">
        <p role="note">
          {isWalkIn(item) ? 'Chỉ mua tại kiosk' : 'Chưa xác định hình thức mua'}: {item.kioskName} —{' '}
          {item.address}
        </p>
      </div>
    );
  }

  if (done) {
    return (
      <div role="status" className="flower-request-done">
        <div className="flower-request-done-icon" aria-hidden="true">
          <Check size={20} />
        </div>
        <h3>Đã nhận yêu cầu của bạn</h3>
        <p>Shop sẽ kiểm tra yêu cầu, báo giá và xác nhận lịch nhận hoa.</p>
        <Link
          href={`/tai-khoan${submittedId ? `?requestId=${encodeURIComponent(submittedId)}` : ''}#web-orders`}
        >
          Xem yêu cầu vừa gửi
        </Link>
      </div>
    );
  }

  if (item.isDemoSample) {
    return (
      <div className="flower-request-notice">
        <p role="note">
          Mẫu minh họa để xem giao diện. Không tạo đơn, thanh toán hoặc tin nhắn cho mẫu này.
        </p>
      </div>
    );
  }

  if (!session.data) {
    const params = new URLSearchParams({ order: '1' });
    const from = catalogOriginPath(new URL(window.location.href));
    if (from !== '/dat-hoa') params.set('from', from);
    if (item.zone) params.set('zone', item.zone);
    const returnUrl = `/dat-hoa/${encodeURIComponent(item.productId)}/${encodeURIComponent(item.kioskId)}?${params}`;
    const authQuery = `?returnUrl=${encodeURIComponent(returnUrl)}`;
    return (
      <div className="flower-request-guest-card">
        <div className="flower-request-guest-content">
          <h3 className="flower-request-guest-title">Đăng nhập để đặt hoa</h3>
          <p className="flower-request-guest-desc">Nhận báo giá và trao đổi yêu cầu với shop.</p>
          <div className="flower-request-guest-trust-list">
            <div className="flower-request-trust-item">
              <ShieldCheck size={16} className="flower-request-trust-icon" aria-hidden="true" />
              <span>Chỉ thanh toán sau khi đồng ý báo giá.</span>
            </div>
          </div>
          <Link
            className="button button-primary flower-request-guest-login-btn"
            href={`/dang-nhap${authQuery}`}
          >
            Đăng nhập
          </Link>
          <Link
            className="button button-outline flower-request-register-link"
            href={`/dang-ky${authQuery}`}
          >
            Tạo tài khoản
          </Link>
        </div>
      </div>
    );
  }

  if (session.data.role !== 'CUSTOMER') {
    return (
      <div className="flower-request-notice">
        <p>Hãy dùng tài khoản thành viên để mua hoa. Tài khoản hiện tại dành cho vận hành.</p>
      </div>
    );
  }

  return (
    <form className="flower-request-form" noValidate onSubmit={(event) => void submit(event)}>
      <div className="flower-request-scroll">
        <p className="flower-request-intro-note">
          <ShieldCheck size={15} aria-hidden="true" />
          Shop báo giá trước khi bạn thanh toán.
        </p>
        <fieldset disabled={busy || uncertain}>
          <legend className="sr-only">Đặt trước, shop chuẩn bị theo yêu cầu</legend>
          <div className="flower-request-field">
            <label htmlFor={`kiosk-${item.productId}`}>Tủ nhận hoa</label>
            <div className="flower-request-kiosk-picker">
              <Select
                id={`kiosk-${item.productId}`}
                value={selectedKiosk?.kioskId ?? ''}
                disabled={kioskListLoading || kioskListError || noKiosksAvailable}
                onChange={(event) => chooseKiosk(event.target.value)}
                required
              >
                <option value="" disabled>
                  {noKiosksAvailable ? 'Không có tủ nhận khả dụng' : 'Chọn tủ nhận hoa'}
                </option>
                {eligibleKiosks.map((entry) => (
                  <option key={entry.kioskId} value={entry.kioskId}>
                    {entry.kioskName}
                    {origin && distanceLabel(entry) ? `: ${distanceLabel(entry)}` : ''}
                  </option>
                ))}
              </Select>
              {eligibleKiosks.length > 1 && !kioskListError && (
                <Button
                  type="button"
                  variant="outline"
                  className="flower-request-locate-btn"
                  aria-label="Tìm tủ gần tôi"
                  title={locationPending ? 'Đang lấy vị trí…' : 'Tìm tủ gần tôi'}
                  onClick={locate}
                  disabled={
                    automaticOrigin.isFetching ||
                    locationPending ||
                    (Boolean(origin) && directory.isFetching)
                  }
                >
                  <MapPin size={18} aria-hidden="true" />
                </Button>
              )}
            </div>
            {kioskListLoading && <p role="status">Đang kiểm tra tủ nhận khả dụng…</p>}
            {kioskListError && (
              <p role="alert">Chưa tải được danh sách tủ nhận. Vui lòng thử lại.</p>
            )}
            {noKiosksAvailable && (
              <p role="alert">Tất cả tủ nhận hiện không khả dụng. Thử tải lại sau.</p>
            )}
            {(kioskListError || noKiosksAvailable) && (
              <IconActionButton
                type="button"
                variant="outline"
                onClick={refreshKiosks}
                action="reload"
                label="Tải lại tủ nhận"
              />
            )}
            {selectedKiosk?.address && (
              <div className="flower-request-kiosk-tools">
                {selectedKiosk?.address && (
                  <p className="flower-request-kiosk-address">
                    <MapPin size={16} aria-hidden="true" />
                    <span>{selectedKiosk.address}</span>
                  </p>
                )}
              </div>
            )}
            {locationError && <p role="status">{locationError}</p>}
            {!locationError && origin && directory.isError && (
              <p role="status">
                Đã lấy được vị trí, nhưng chưa tải được tọa độ tủ. Bấm “Tìm tủ gần tôi” để thử lại.
              </p>
            )}
            {!locationError &&
              origin &&
              directory.isSuccess &&
              !locationPending &&
              !nearestKiosk && (
                <p role="status">
                  Các tủ khả dụng chưa có tọa độ để so khoảng cách. Bạn có thể chọn theo tên.
                </p>
              )}
            {nearestKiosk && nearestKiosk.kioskId !== kioskId && !directory.isFetching && (
              <div className="flower-request-nearest">
                <MapPin size={18} aria-hidden="true" />
                <p role="status">
                  <span
                    className={
                      nearestKiosk.kioskId === kioskId ? 'flower-request-nearest-label' : 'sr-only'
                    }
                  >
                    {nearestKiosk.kioskId === kioskId
                      ? 'Đã chọn tủ gần nhất'
                      : 'Tủ nhận gần nhất của shop'}
                  </span>
                  <strong>{nearestKiosk.kioskName}</strong>
                  <span title="Khoảng cách đường chim bay từ vị trí của bạn">
                    {distanceLabel(nearestKiosk)}
                  </span>
                </p>
                {nearestKiosk.kioskId !== kioskId && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => chooseKiosk(nearestKiosk.kioskId)}
                  >
                    Chọn tủ này
                  </Button>
                )}
              </div>
            )}
            {nearestKiosk && nearestKiosk.kioskId === kioskId && !directory.isFetching && (
              <p role="status" className="flower-request-location-selected">
                Đã chọn tủ gần nhất
              </p>
            )}
          </div>
          <div className="flower-request-field">
            <div className="flower-request-date-fields">
              <div>
                <label htmlFor={`pickup-${item.productId}`}>Ngày nhận hoa</label>
                <VietnamDateInput
                  id={`pickup-${item.productId}`}
                  triggerRef={pickupRef}
                  label="Ngày nhận hoa"
                  required
                  value={pickupISO}
                  min={vietnamDate(new Date(calendarNow))}
                  max={vietnamDate(new Date(calendarNow + 30 * 86400000))}
                  onValueChange={(value) => {
                    setPickupDay(value.split('-').reverse().join('/'));
                    if (pickupTime && !pickupTimeAllowed(value, pickupTime)) {
                      setPickupTime('');
                      setPickupError('Chọn lại giờ nhận phù hợp.');
                    } else setPickupError('');
                  }}
                  invalid={Boolean(currentPickupError)}
                  describedBy={
                    currentPickupError
                      ? `pickup-error-${item.productId}`
                      : `pickup-hint-${item.productId}`
                  }
                />
              </div>
              <div>
                <label htmlFor={`pickup-time-${item.productId}`}>Giờ nhận hoa</label>
                <Select
                  id={`pickup-time-${item.productId}`}
                  ref={timeRef}
                  aria-label="Giờ nhận hoa"
                  required
                  disabled={!pickupISO}
                  value={pickupTime}
                  onChange={(event) => {
                    setPickupTime(event.target.value);
                    setPickupError('');
                  }}
                  aria-invalid={Boolean(currentPickupError)}
                  aria-describedby={
                    currentPickupError
                      ? `pickup-error-${item.productId}`
                      : `pickup-hint-${item.productId}`
                  }
                >
                  <option value="" disabled hidden>
                    {pickupISO ? 'Chọn giờ' : 'Chọn ngày trước'}
                  </option>
                  {Array.from({ length: 48 }, (_, index) => {
                    const time = `${String(Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`;
                    return (
                      <option
                        key={time}
                        value={time}
                        disabled={!pickupTimeAllowed(pickupISO, time, calendarNow)}
                      >
                        {time}
                      </option>
                    );
                  })}
                </Select>
              </div>
            </div>
            <div className="flower-request-feedback">
              <p
                id={`${currentPickupError ? 'pickup-error' : 'pickup-hint'}-${item.productId}`}
                role={
                  currentPickupError || availability.data?.available === false ? 'alert' : 'status'
                }
                className={
                  currentPickupError || availability.data?.available === false
                    ? 'flower-request-field-error'
                    : 'quiet'
                }
              >
                {currentPickupError ||
                  (availability.isFetching
                    ? 'Đang kiểm tra chỗ trống…'
                    : availability.data?.available === false
                      ? 'Tủ chưa thể nhận lịch này. Chọn tủ hoặc giờ khác.'
                      : availability.isError
                        ? 'Chưa kiểm tra được chỗ trống.'
                        : 'Nhận sau ít nhất 1 giờ, trong 30 ngày.')}
              </p>
            </div>
          </div>
          <div className="flower-request-field">
            <label htmlFor={`brief-${item.productId}`}>Bạn muốn bó hoa như thế nào?</label>
            <textarea
              id={`brief-${item.productId}`}
              ref={briefRef}
              minLength={10}
              maxLength={2000}
              required
              value={instructions}
              onChange={(event) => {
                setInstructions(event.target.value);
                setBriefError('');
              }}
              placeholder="Ví dụ: Hoa hồng pastel, tặng sinh nhật…"
              aria-invalid={Boolean(briefError)}
              aria-describedby={`brief-hint-${item.productId}${briefError ? ` brief-error-${item.productId}` : ''}`}
            />
            {briefError && (
              <p
                className="flower-request-field-error"
                role="alert"
                id={`brief-error-${item.productId}`}
              >
                {briefError}
              </p>
            )}
            <div className="flower-request-quick-tags" role="group" aria-label="Gợi ý nội dung">
              {briefSuggestions.map(({ label, text }) => {
                const added = instructions
                  .toLocaleLowerCase('vi-VN')
                  .includes(text.toLocaleLowerCase('vi-VN'));
                const next = instructions.trim() ? `${instructions.trimEnd()}\n${text}` : text;
                return (
                  <button
                    key={label}
                    type="button"
                    className="quick-tag-btn"
                    aria-disabled={added || next.length > 2000}
                    onClick={() => {
                      if (added || next.length > 2000) return;
                      setInstructions(next);
                      setBriefError('');
                    }}
                  >
                    {added ? (
                      <Check size={14} aria-hidden="true" />
                    ) : (
                      <Plus size={14} aria-hidden="true" />
                    )}
                    {label}
                  </button>
                );
              })}
            </div>
            <p className="quiet sr-only" id={`brief-hint-${item.productId}`}>
              Nhập từ 10 đến 2.000 ký tự.
            </p>
          </div>
          {item.sellerId &&
            (!accessories.isSuccess ||
              Boolean(accessories.data?.length) ||
              selectedAccessories.length > 0) && (
              <details
                className="flower-request-field flower-request-accessories"
                open={invalidAccessories || undefined}
                role="region"
                aria-label="Phụ kiện kèm hoa"
              >
                <summary className="flower-request-accessory-title">
                  <Package size={18} aria-hidden="true" />
                  Phụ kiện{' '}
                  <span>
                    {selectedAccessories.length
                      ? `Đã chọn ${selectedAccessories.reduce((total, entry) => total + Number(entry.quantity), 0)}`
                      : 'Tùy chọn'}
                  </span>
                  <ChevronDown
                    size={16}
                    className="flower-request-accessory-chevron"
                    aria-hidden="true"
                  />
                </summary>
                {accessories.isPending ? (
                  <p role="status">Đang tải phụ kiện của shop…</p>
                ) : accessories.isError ? (
                  <>
                    <p role="status">
                      Chưa tải được phụ kiện. Bạn có thể thử lại hoặc chỉ đặt hoa.
                    </p>
                    <IconActionButton
                      type="button"
                      variant="outline"
                      onClick={() => void accessories.refetch()}
                      action="reload"
                      label="Tải lại phụ kiện"
                    />
                  </>
                ) : accessories.data?.length ? (
                  <>
                    <div className="preorder-accessory-options">
                      {accessories.data.map((entry) => {
                        const available = Math.min(2_147_483_647, Number(entry.availableQuantity));
                        const quantity = Number(
                          selectedAccessories.find(({ accessoryId }) => accessoryId === entry.id)
                            ?.quantity ?? 0,
                        );
                        const atLimit =
                          quantity >= available ||
                          (quantity === 0 && selectedAccessories.length >= 20);
                        return (
                          <div key={entry.id} className="preorder-accessory-option">
                            <span>
                              <strong>{entry.name}</strong>
                              <small>{formatPrice(Number(entry.price))} đ</small>
                              {quantity > 0 && quantity === available && (
                                <small>Đã chọn hết số lượng có sẵn</small>
                              )}
                            </span>
                            <div
                              className={`preorder-accessory-stepper ${quantity > 0 ? 'has-quantity' : ''}`}
                            >
                              {quantity > 0 && (
                                <Button
                                  key="decrease"
                                  type="button"
                                  variant="outline"
                                  aria-label={`Giảm số lượng ${entry.name}`}
                                  onClick={(event) => {
                                    if (quantity === 1) {
                                      event.currentTarget.parentElement
                                        ?.querySelector<HTMLButtonElement>('[data-increase]')
                                        ?.focus({ preventScroll: true });
                                    }
                                    setAccessoryQuantity(entry.id, quantity - 1);
                                  }}
                                >
                                  <Minus size={16} aria-hidden="true" />
                                </Button>
                              )}
                              {quantity > 0 && (
                                <output key="quantity" aria-label={`Số lượng ${entry.name}`}>
                                  {quantity}
                                </output>
                              )}
                              <Button
                                key="increase"
                                type="button"
                                variant="outline"
                                data-increase=""
                                aria-label={
                                  quantity > 0
                                    ? `Tăng số lượng ${entry.name}`
                                    : available > 0
                                      ? `Thêm ${entry.name}`
                                      : `${entry.name} hết hàng`
                                }
                                aria-disabled={atLimit}
                                onClick={() => {
                                  if (!atLimit) setAccessoryQuantity(entry.id, quantity + 1);
                                }}
                              >
                                {(quantity > 0 || available > 0) && (
                                  <Plus size={16} aria-hidden="true" />
                                )}
                                {quantity === 0 && (available > 0 ? 'Thêm' : 'Hết hàng')}
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {selectedAccessories.length >= 20 && (
                      <p className="quiet">Đã chọn tối đa 20 loại phụ kiện.</p>
                    )}
                  </>
                ) : (
                  <p className="quiet">Shop hiện không có phụ kiện khả dụng.</p>
                )}
                {invalidAccessories && (
                  <p role="alert">Một số phụ kiện đã đổi tồn kho. Vui lòng kiểm tra lại.</p>
                )}
                {selectedAccessories.length > 0 && (
                  <div className="flower-request-accessory-summary">
                    <p>
                      {accessorySubtotal === null
                        ? 'Chưa tính được tiền phụ kiện'
                        : `Phụ kiện: ${formatPrice(accessorySubtotal)} đ`}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      className="flower-request-clear-accessories"
                      onClick={() => {
                        setAccessorySelection({ sellerId: item.sellerId, items: [] });
                        setError('');
                      }}
                    >
                      Bỏ chọn
                    </Button>
                  </div>
                )}
              </details>
            )}
        </fieldset>
        <p role="alert" className="error">
          {error}
        </p>
      </div>
      {soldOut && (
        <p role="alert" className="flower-request-stock-alert">
          Mẫu hoa đã hết hàng. Bạn có thể nhắn shop hoặc chọn mẫu khác.
        </p>
      )}
      <div className="flower-request-footer">
        {!uncertain && (
          <p id={`request-ready-${item.productId}`} className="sr-only" role="status">
            {!selectedKiosk
              ? kioskListLoading
                ? 'Đang kiểm tra tủ nhận…'
                : 'Chọn tủ nhận hoa để tiếp tục.'
              : !pickupISO || !pickupTime
                ? 'Chọn ngày và giờ bạn muốn nhận hoa.'
                : instructions.trim().length < 10
                  ? 'Nhập mong muốn ít nhất 10 ký tự để shop báo giá.'
                  : invalidAccessories
                    ? 'Kiểm tra lại phụ kiện đã chọn.'
                    : `${selectedKiosk.kioskName}: ${pickupDay}: ${pickupTime}`}
          </p>
        )}
        <div className="flower-request-reference-price">
          <span>{selectedAccessories.length ? 'Tổng tạm tính' : 'Giá tham khảo'}</span>
          <strong aria-live="polite">
            {accessorySubtotal === null
              ? 'Chưa xác định'
              : `${formatPrice(item.price + accessorySubtotal)} đ`}
          </strong>
        </div>
        {onOpenChat && (
          <Button
            variant="outline"
            type="button"
            className="chat-open-btn"
            disabled={openingChat || busy}
            onClick={onOpenChat}
          >
            {openingChat ? 'Đang mở chat…' : 'Nhắn shop'}
          </Button>
        )}
        <Button
          type="submit"
          disabled={
            busy ||
            soldOut ||
            (!uncertain && (!selectedKiosk || kioskListLoading || kioskListError))
          }
          aria-describedby={!uncertain ? `request-ready-${item.productId}` : undefined}
          className="flower-request-submit-btn"
        >
          {busy ? 'Đang gửi…' : uncertain ? 'Gửi lại cùng yêu cầu' : 'Gửi yêu cầu đặt trước'}
        </Button>
      </div>
      {uncertain && !busy && (
        <p className="flower-request-uncertain-link">
          <Link href="/tai-khoan#web-orders">Kiểm tra đơn đặt trước</Link>
        </p>
      )}
    </form>
  );
}
