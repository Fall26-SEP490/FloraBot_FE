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
