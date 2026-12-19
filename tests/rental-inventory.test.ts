import { describe, it, expect } from 'vitest';
import {
  groupInventory,
  inventorySection,
  rentalInventory,
} from '../apps/web/src/features/installations/rental-inventory';
import type { ManagerKioskRentalInventory } from '../apps/web/src/features/installations/installations.types';
import type { Board } from '../apps/web/src/features/kiosk-rentals/rental-board.api';
const kiosk = {
  id: 'k1',
  name: 'Kiosk',
  code: 'K1',
  status: 'OFFLINE',
  totalSlots: 4,
  walkInSlots: 4,
  preorderSlots: 0,
  rentalStatus: 'UNRENTED',
  annualRentalPrice: null,
  canEdit: false,
  availableForRent: false,
} as ManagerKioskRentalInventory;
function board(state = 'STOCK', enabled = true): Board {
  return {
    types: [{ id: 'type1', name: 'Tủ 4 ô', slots: 4, fee: 20000, enabled, available: 1 }],
    units: [{ id: 'k1', typeId: 'type1', name: 'Kiosk', code: 'K1', state, nextFee: 20000 }],
    requests: [],
    configured: true,
  };
}
describe('Manager rental inventory uses the type stock board', () => {
  it('joins by unit ID and shows current type fee even when legacy offer fields are empty', () => {
    expect(rentalInventory([kiosk], board())[0]).toMatchObject({
      rentalTypeId: 'type1',
      rentalTypeName: 'Tủ 4 ô',
      typeAnnualFee: 20000,
      rentalStatus: 'STOCK',
      typeAvailable: true,
      canEdit: false,
    });
  });
  it.each(['RESERVED', 'RENTED', 'INSPECTION', 'REPAIR', 'RETIRED'])(
    'uses warehouse state %s',
    (state) => {
      expect(rentalInventory([kiosk], board(state))[0]).toMatchObject({
        rentalStatus: state,
        typeAvailable: false,
      });
    },
  );
  it('does not offer disabled types despite available physical stock', () => {
    expect(rentalInventory([kiosk], board('STOCK', false))[0].typeAvailable).toBe(false);
  });
  it('preserves a real assigned lease or reservation over a stale stock snapshot', () => {
    for (const status of ['RENTED', 'RESERVED'])
      expect(rentalInventory([{ ...kiosk, rentalStatus: status }], board())[0]).toMatchObject({
        rentalStatus: status,
        typeAvailable: false,
      });
  });
  it('does not assign types to legacy kiosks by slot count', () => {
    expect(rentalInventory([{ ...kiosk, id: 'old' }], board())[0]).toMatchObject({
      rentalTypeId: null,
      typeAnnualFee: null,
      rentalStatus: 'UNRENTED',
    });
  });
  it('does not overwrite original contract or physical prices', () => {
    const [value] = rentalInventory(
      [{ ...kiosk, rentalStatus: 'RENTED', annualRentalPrice: 15000 }],
      board('RENTED'),
    );
    expect(value.annualRentalPrice).toBe(15000);
    expect(value.typeAnnualFee).toBe(20000);
  });
  it('marks a disabled typed kiosk as retired even with a stale stock board', () => {
    expect(rentalInventory([{ ...kiosk, status: 'DISABLED' }], board())[0]).toMatchObject({
      rentalStatus: 'RETIRED',
      typeAvailable: false,
    });
  });
  it('retains legacy values without inventing a current type quote', () => {
    expect(rentalInventory([{ ...kiosk, annualRentalPrice: 50000 }], undefined)[0]).toMatchObject({
      rentalTypeId: null,
      typeAnnualFee: null,
      annualRentalPrice: 50000,
      typeAvailable: false,
    });
  });
});

it('groups by rental type, keeps legacy units apart and counts available stock only', () => {
  const plans = board();
  plans.units.push({ ...plans.units[0], id: 'k2', state: 'REPAIR' });
  const units = rentalInventory([kiosk, { ...kiosk, id: 'k2' }, { ...kiosk, id: 'old' }], plans);
  const groups = groupInventory(units);
  expect(groups.size).toBe(2);
  expect(groups.get('type1')).toMatchObject({ available: 1, inspection: 1, rented: 0 });
  expect(groups.get('legacy-4')?.items[0].id).toBe('old');
  expect(
    groupInventory(rentalInventory([kiosk], board('STOCK', false))).get('type1')?.available,
  ).toBe(0);
});

it('keeps renamed rentals, reservations and repairs out of 300 warehouse units', () => {
  const plans = board();
  const items = Array.from({ length: 300 }, (_, i) => ({
    ...kiosk,
    id: String(i),
    name: i < 10 ? 'Tên shop mới' : 'Tủ kho',
    rentalStatus: i < 10 ? 'RENTED' : i < 15 ? 'RESERVED' : 'UNRENTED',
  }));
  plans.units = items.map((item, i) => ({
    ...plans.units[0],
    id: item.id,
    state: i >= 15 && i < 20 ? 'INSPECTION' : 'STOCK',
  }));
  const inventory = rentalInventory(items, plans);
  const stock = inventory.filter((item) => inventorySection(item) === 'stock');
  expect(groupInventory(stock).get('type1')?.items).toHaveLength(280);
  expect(inventory.filter((item) => inventorySection(item) === 'rented')).toHaveLength(10);
  expect(inventory.filter((item) => inventorySection(item) === 'reserved')).toHaveLength(5);
  expect(inventory.filter((item) => inventorySection(item) === 'repair')).toHaveLength(5);
  expect(stock.some((item) => item.name === 'Tên shop mới')).toBe(false);
});
it('separates legacy stock, maintenance and archived kiosks', () => {
  expect(
    rentalInventory([
      kiosk,
      { ...kiosk, status: 'MAINTENANCE' },
      { ...kiosk, status: 'DISABLED' },
    ]).map(inventorySection),
  ).toEqual(['stock', 'repair', 'other']);
});
