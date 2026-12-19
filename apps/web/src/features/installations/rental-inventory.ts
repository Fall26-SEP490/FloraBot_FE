import type { ManagerKioskRentalInventory } from './installations.types';
import type { Board } from '../kiosk-rentals/rental-board.api';

export function rentalInventory(kiosks: ManagerKioskRentalInventory[], board?: Board) {
  const units = new Map((board?.units ?? []).map((unit) => [unit.id, unit]));
  const types = new Map((board?.types ?? []).map((type) => [type.id, type]));
  return kiosks.map((kiosk) => {
    const unit = units.get(kiosk.id),
      type = unit ? types.get(unit.typeId) : undefined;
    const legacyStatus =
      kiosk.rentalStatus ??
      (kiosk.status === 'DISABLED' ? 'ARCHIVED' : kiosk.availableForRent ? 'UNRENTED' : 'UNKNOWN');
    const status =
      kiosk.status === 'DISABLED' || unit?.state === 'RETIRED'
        ? unit
          ? 'RETIRED'
          : 'ARCHIVED'
        : legacyStatus === 'RENTED' || legacyStatus === 'RESERVED'
          ? legacyStatus
          : (unit?.state ?? legacyStatus);
    const enabled = !!type?.enabled;
    const fee = type?.fee ?? unit?.nextFee ?? null;
    return {
      ...kiosk,
      rentalStatus: status,
      managedByMe: unit?.managedByMe,
      rentalTypeId: unit?.typeId ?? null,
      rentalTypeName: type?.name ?? null,
      typeAnnualFee: fee,
      typeEnabled: enabled,
      typeAvailable: !!unit && status === 'STOCK' && enabled,
      canEdit:
        !unit && kiosk.status !== 'DISABLED' && (kiosk.canEdit ?? kiosk.availableForRent === true),
    };
  });
}

type Item = ReturnType<typeof rentalInventory>[number];
export function inventorySection(item: Pick<Item, 'rentalStatus' | 'status'>) {
  switch (item.rentalStatus) {
    case 'RENTED':
      return 'rented';
    case 'RESERVED':
      return 'reserved';
    case 'INSPECTION':
    case 'REPAIR':
      return 'repair';
    case 'STOCK':
    case 'UNRENTED':
      return item.status === 'MAINTENANCE' ? 'repair' : 'stock';
    default:
      return 'other';
  }
}

export function groupInventory(items: Item[]) {
  const groups = new Map<
    string,
    { label: string; items: Item[]; available: number; rented: number; inspection: number }
  >();
  for (const item of items) {
    const key = item.rentalTypeId ?? 'legacy-' + item.totalSlots;
    const group = groups.get(key) ?? {
      label: item.rentalTypeName || (item.rentalTypeId ? 'Loại tủ' : 'Chưa phân loại'),
      items: [] as Item[],
      available: 0,
      rented: 0,
      inspection: 0,
    };
    group.items.push(item);
    if (item.typeAvailable || (item.rentalStatus === 'UNRENTED' && item.availableForRent))
      group.available++;
    if (item.rentalStatus === 'RENTED') group.rented++;
    if (['INSPECTION', 'REPAIR'].includes(item.rentalStatus)) group.inspection++;
    groups.set(key, group);
  }
  return groups;
}
