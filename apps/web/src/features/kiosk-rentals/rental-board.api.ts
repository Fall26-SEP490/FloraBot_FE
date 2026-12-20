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
  id: string;
  name: string;
  code: string;
  typeId: string;
  state: string;
  managedByMe?: boolean;
  nextFee?: number | null;
};
export type CreatedStock = { id: string; ids?: string[] };
export type Booking = {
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
export type Board = {
  acceptances?: LeaseAcceptance[];
  types: Plan[];
  units: Unit[];
  requests: Booking[];
  configured: boolean;
};

export function rentalBoardQuery(actor: string) {
  return {
    queryKey: ['rental-board', actor],
    queryFn: () => request<Board>('/kiosk-rentals'),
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
