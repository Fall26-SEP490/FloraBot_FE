import { request } from '@/shared/lib/api';
export type Plan = {
  id: string;
  name: string;
  slots: number;
  fee: number;
  available: number;
  enabled: boolean;
  image?: string;
  description?: string;
};
export type Unit = {
  areaId?: string | null;
  id: string;
  name: string;
  code: string;
  typeId: string;
  state: string;
  slots?: number;
  managedByMe?: boolean;
  nextFee?: number | null;
};
export type CreatedStock = { id: string; ids?: string[] };
export type Booking = {
  areaId?: string | null;
  id: string;
  shop: string;
  typeId: string;
  typeName: string;
  name: string;
  phone: string;
  address: string;
  lat?: number | null;
  lng?: number | null;
  region?: string | null;
  note: string;
  walk: number;
  state: string;
  reason: string;
  status: string;
  deadline: string;
  applicationId?: string;
};
export type LeaseAcceptance = {
  requestId: string;
  version: string;
  acceptedAt: string;
  shop: string;
  phone: string;
  address: string;
  name: string | null;
  typeName: string;
  slots: number;
  walk: number;
  fee: number;
};
export type Area = {
  id: string;
  name: string;
  managerId?: string | null;
  technicians?: string[];
  stock: Record<string, number>;
};
export type Board = {
  areas?: Area[];
  staff?: { id: string; name: string; role: string }[];
  regional?: boolean;
  unrouted?: { id: string; shop: string; address: string }[];
  acceptances?: LeaseAcceptance[];
  types: Plan[];
  units: Unit[];
  requests: Booking[];
  configured: boolean;
};

type BoardPage = Board &
  Partial<
    Record<'unitsHasMore' | 'typesHasMore' | 'requestsHasMore' | 'acceptancesHasMore', boolean>
  >;

export async function readRentalBoard(
  fetchPage: (page: number) => Promise<BoardPage>,
): Promise<Board> {
  const board = await fetchPage(1);
  const merged = {
    ...board,
    types: [...board.types],
    units: [...board.units],
    requests: [...board.requests],
    acceptances: [...(board.acceptances ?? [])],
  };
  let next = board;
  for (
    let page = 2;
    next.unitsHasMore || next.requestsHasMore || next.acceptancesHasMore || next.typesHasMore;
    page++
  ) {
    if (page > 1000) throw new Error('Chưa tải hết danh sách thuê tủ.');
    next = await fetchPage(page);
    merged.types.push(...next.types);
    merged.units.push(...next.units);
    merged.requests.push(...next.requests);
    merged.acceptances.push(...(next.acceptances ?? []));
  }
  return merged;
}

export function rentalBoardQuery(actor: string) {
  return {
    queryKey: ['rental-board', actor],
    queryFn: () =>
      readRentalBoard((page) =>
        request<BoardPage>('/kiosk-rentals?page=' + page + '&pageSize=100'),
      ),
    refetchInterval: 30000,
  };
}

export const rentalStateLabels: Record<string, string> = {
  STOCK: 'Trong kho',
  RESERVED: 'Đang giữ chỗ',
  RENTED: 'Đã cho thuê',
  REPAIR: 'Bảo trì',
  INSPECTION: 'Chờ kiểm tra',
  RETIRED: 'Ngừng dùng',
};
