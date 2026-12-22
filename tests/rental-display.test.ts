import { expect, it } from 'vitest';
import { managerTerminationStatus } from '../apps/web/src/features/kiosk-management/termination-progress';
import { hidePreviousRental } from '../apps/web/src/features/kiosk-onboarding/previous-application';
import { shopPackageName } from '../apps/web/src/features/account-management/shop-package';

it('separates submitted reports from other accepted terminations', () => {
  const submitted = { status: 'ACCEPTED', removalTaskStatus: 'SUBMITTED' };
  expect(managerTerminationStatus(submitted)).toBe('AWAITING_MANAGER_CONFIRMATION');
  expect(managerTerminationStatus({ ...submitted, status: 'COMPLETED' })).toBe('COMPLETED');
  expect(managerTerminationStatus({ ...submitted, removalTaskStatus: 'IN_PROGRESS' })).toBe(
    'ACCEPTED',
  );
});

it('keeps unresolved payments accessible on cancelled applications', () => {
  const app = { status: 'CANCELLED', paymentId: 'txn' };
  for (const paymentStatus of ['CANCELLED', 'FAILED', 'EXPIRED']) {
    expect(hidePreviousRental({ ...app, paymentStatus })).toBe(true);
  }
  expect(hidePreviousRental({ status: 'CANCELLED' })).toBe(true);
  for (const paymentStatus of [null, 'PENDING', 'SUCCEEDED']) {
    expect(hidePreviousRental({ ...app, paymentStatus })).toBe(false);
  }
  expect(hidePreviousRental({ status: 'REFUND_PENDING' })).toBe(false);
});

it('shows the kiosk code without internal package identifiers', () => {
  const id = '01d28ceb-9ce7-7427-a47c-860debc8c70c';
  expect(shopPackageName('Kiosk offer FB-4-ABD76A0B ' + id)).toBe('Thuê kiosk FB-4-ABD76A0B');
  expect(shopPackageName('Kiosk pricing ' + id)).toBe('Giá thuê theo kiosk');
  expect(shopPackageName('Trial')).toBe('Trial');
});
