import { test, expect } from '@playwright/test';

for (const [width, sensor, offline] of [
  [1440, false, false],
  [390, false, false],
  [1440, true, false],
  [390, false, true],
] as const) {
  test(`stock modal selects a product and handles ${offline ? 'offline blocking' : sensor ? 'verified sensors' : 'first load'} at ${width}px`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(90_000);
    const kiosk = '10000000-0000-0000-0000-000000000001';
    const slot = '20000000-0000-0000-0000-000000000001';
    const product = '30000000-0000-0000-0000-000000000001';
    const writes: { path: string; body: Record<string, unknown> }[] = [];
    const assignmentWrites: Record<string, unknown>[] = [];
    const cancellationWrites: Record<string, unknown>[] = [];
    let maintenance: Record<string, unknown> | null = null;
    let checks = 0;
    let activeReads = 0;
    let capabilityWrites = 0;
    const partial = !sensor && width === 390;
    let inventoryTask: {
      id: unknown;
      action: string;
      status: string;
      version: number;
      canCancel: boolean;
    } | null = null;
    await page.setViewportSize({ width, height: 960 });
    await page.route('**/api/**', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('/sensor-capabilities')) {
        capabilityWrites++;
        return route.fulfill({ status: 400 });
      }
      if (path === '/api/auth/me')
        return route.fulfill({
          json: {
            id: 'fill-user',
            name: 'Shop',
            role: 'SELLER',
            sellerId: 'fill-shop',
            sellerStatus: 'ACTIVE',
          },
        });
      if (path === '/api/sellers/fill-shop/kiosks')
        return route.fulfill({
          json: [{ id: kiosk, code: 'K01', name: 'Kiosk', status: offline ? 'OFFLINE' : 'ONLINE' }],
        });
      if (path === `/api/me/kiosks/${kiosk}/slots`)
        return route.fulfill({
          json: [
            {
              id: slot,
              kioskId: kiosk,
              slotCode: 'S01',
              zone: 'WALK_IN',
              status:
                maintenance?.stage === 'Completed'
                  ? 'STOCKED'
                  : maintenance
                    ? 'LOCKED'
                    : 'RENTED_EMPTY',
              bouquetId: maintenance?.stage === 'Completed' ? 'loaded' : null,
              sensorEnabled: sensor || partial || maintenance?.stage === 'Completed',
              sensorReady: sensor || (!partial && maintenance?.stage === 'Completed'),
              maintenanceStage: maintenance?.stage ?? null,
              doorState: 'CLOSED',
              inventoryTask,
            },
          ],
        });
      if (path === `/api/me/kiosks/${kiosk}/slot-layout`)
        return route.fulfill({
          json: {
            revision: 'stock-layout',
            blocked: null,
            slots: [{ id: slot, code: 'S01', zone: 'WALK_IN', reason: null }],
          },
        });
      if (path === '/api/me/products')
        return route.fulfill({
          json: [
            {
              id: product,
              name: 'Hoa hồng',
              price: 350000,
              quantity: 1,
              status: 'ACTIVE',
              shelfLifeHours: 24,
            },
          ],
        });
      if (path.endsWith('/active')) {
        activeReads++;
        return maintenance ? route.fulfill({ json: maintenance }) : route.fulfill({ status: 204 });
      }
      if (maintenance && path.endsWith(`/maintenance-sessions/${maintenance.id}/check`)) {
        expect(route.request().method()).toBe('POST');
        checks++;
        if (checks === 2) maintenance.stage = 'Completed';
        return route.fulfill({ json: maintenance });
      }
      if (maintenance && path.endsWith(`/maintenance-sessions/${maintenance.id}`))
        return route.fulfill({ json: maintenance });
      if (path === '/api/sellers/fill-shop/staff')
        return route.fulfill({ json: [{ id: 'staff-1', name: 'Nhân viên A' }] });
      if (path.includes('/photos'))
        return route.fulfill({ json: { items: [], page: 1, hasMore: false } });
      if (path === '/api/me/inventory-tasks' && route.request().method() === 'POST') {
        assignmentWrites.push(route.request().postDataJSON());
        inventoryTask = {
          id: assignmentWrites.at(-1)?.id,
          action: 'LOAD',
          status: 'ASSIGNED',
          version: 1,
          canCancel: true,
        };
        return route.fulfill({ json: { id: inventoryTask.id, version: inventoryTask.version } });
      }
      if (
        inventoryTask &&
        path === `/api/sellers/fill-shop/staff-tasks/${inventoryTask.id}/transition`
      ) {
        cancellationWrites.push(route.request().postDataJSON());
        inventoryTask = null;
        return route.fulfill({ json: { id: assignmentWrites[0].id, version: 2 } });
      }
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON();
        writes.push({ path, body });
        if (path === '/api/me/maintenance-open') {
          if (partial && writes.length === 1) {
            return route.fulfill({
              status: 409,
              json: { detail: 'Chưa có dữ liệu cửa đóng và ô trống.' },
            });
          }
          maintenance = {
            id: body.sessionId,
            stage: 'AwaitLoading',
            action: 'LOAD',
            slotId: slot,
            kioskId: kiosk,
            substate: 'Initial',
            currentCmdId: 'load-command',
            availableActions: ['check', 'report-issue'],
            expiresAt: new Date(Date.now() + 600000).toISOString(),
          };
          return route.fulfill({ json: maintenance });
        }
        return route.fulfill({ status: 404 });
      }
      return route.fulfill({ json: [] });
    });
    await page.goto('/seller/stock');
    await page.getByRole('button', { name: 'Xem chi tiết ô S01', exact: true }).click();
    const modal = page.getByRole('dialog', { name: 'Nạp hoa vào ô S01', exact: true });
    const submit = modal.getByRole('button', {
      name: 'Mở ô và nạp hoa',
      exact: true,
    });
    await expect(submit).toBeDisabled();
    const picker = modal.getByRole('combobox', { name: 'Mẫu hoa', exact: true });
    expect((await picker.boundingBox())!.height).toBeLessThanOrEqual(48);
    await picker.click();
    await page.getByRole('option', { name: /^Hoa hồng .*Còn 1 bó$/ }).click();
    await page.screenshot({ path: testInfo.outputPath(`stock-fill-${width}.png`) });
    if (offline) {
      await expect(submit).toBeDisabled();
      await expect(
        modal.getByText('Kiosk đang ngoại tuyến. Chờ tủ kết nối lại để nạp hoa.', { exact: true }),
      ).toBeVisible();
      expect(writes).toEqual([]);
      return;
    }
    if (sensor) {
      await modal.getByRole('tab', { name: 'Giao nhân viên', exact: true }).click();
      await expect(modal.getByRole('button', { name: 'Giao việc', exact: true })).toBeVisible();
      await expect(submit).toBeHidden();
      await expect(modal.getByLabel('Hướng dẫn nhân viên', { exact: true })).toHaveCount(0);
      await modal.getByRole('combobox', { name: 'Nhân viên', exact: true }).click();
      await page.getByRole('option', { name: 'Nhân viên A', exact: true }).click();
      await modal.getByRole('combobox', { name: 'Mẫu hoa', exact: true }).click();
      await page.getByRole('option', { name: 'Hoa hồng', exact: true }).click();
      await page.screenshot({ path: testInfo.outputPath('stock-assign.png') });
      await modal.getByRole('button', { name: 'Giao việc', exact: true }).click();
      const cancel = modal.getByRole('button', { name: 'Hủy công việc', exact: true });
      await expect(cancel).toBeEnabled();
      await expect(submit).toBeHidden();
      await expect(modal.getByRole('tab', { name: 'Giao nhân viên', exact: true })).toBeHidden();
      expect(assignmentWrites).toHaveLength(1);
      expect(assignmentWrites[0]).toMatchObject({
        assigneeId: 'staff-1',
        action: 'LOAD',
        slotId: slot,
        kioskId: kiosk,
        productId: product,
        expectedBouquetId: null,
      });
      expect(assignmentWrites[0]).not.toHaveProperty('instructions');
      await cancel.click();
      await modal.getByLabel('Lý do hủy (ít nhất 10 ký tự)').fill('Shop đổi kế hoạch nạp.');
      await modal.getByRole('button', { name: 'Xác nhận hủy công việc', exact: true }).click();
      await modal.getByRole('tab', { name: 'Tự thao tác tại tủ', exact: true }).click();
      await expect(picker).toHaveValue('Hoa hồng');
      expect(cancellationWrites).toEqual([
        { status: 'CANCELLED', version: 1, report: 'Shop đổi kế hoạch nạp.' },
      ]);
      expect(writes).toEqual([]);
      await expect(modal.getByText('Ghi chú nạp hoa', { exact: true })).toHaveCount(0);
    }
    await expect(submit).toBeEnabled();
    await expect(modal.getByText(/Cấu hình cảm biến|Bật giám sát|Ô chưa đủ cảm biến/)).toHaveCount(
      0,
    );
    await expect(modal.getByRole('tab', { name: 'Giao nhân viên' })).toBeVisible();
    await expect(modal.getByText('Hạn bán 24 giờ từ lúc nạp', { exact: true })).toBeVisible();
    await expect(modal.locator('.stock-slot-support')).not.toHaveAttribute('open', '');
    expect(await modal.locator('select[size]').count()).toBe(0);
    await page.screenshot({ path: test.info().outputPath(`fill-${width}-${sensor}.png`) });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await submit.click();
    if (partial) {
      await expect(modal.getByRole('alert')).toContainText('Chưa có dữ liệu cửa đóng và ô trống.');
      await expect(submit).toBeEnabled();
      await submit.click();
      await expect.poll(() => writes.length).toBe(2);
      expect(writes[1].body.sessionId).not.toBe(writes[0].body.sessionId);
      writes.shift();
    }
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0].path).toBe('/api/me/maintenance-open');
    expect(writes[0].body).toMatchObject({
      slotId: slot,
      kioskId: kiosk,
      productId: product,
      action: 'LOAD',
      operation: 'START',
      expectedBouquetId: null,
    });
    expect(writes[0].body).not.toHaveProperty('reason');
    await expect(
      page.getByRole('dialog').getByRole('heading', { name: 'Tiến độ thực hiện' }),
    ).toBeVisible();
    const dialog = page.getByRole('dialog');
    const verifying = dialog.getByText('Đang xác minh cảm biến trong lần nạp đầu.');
    if (sensor) {
      await expect(verifying).toHaveCount(0);
      return;
    }
    await expect(verifying).toBeVisible();
    if (!partial) {
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await page.getByRole('button', { name: 'Xem chi tiết ô S01', exact: true }).click();
      await expect(verifying).toBeVisible();
      expect(activeReads).toBeGreaterThan(0);
    }
    await expect(dialog.getByRole('button', { name: 'Mở ô và nạp hoa' })).toHaveCount(0);
    await expect.poll(() => checks, { timeout: 12_000 }).toBeGreaterThanOrEqual(1);
    await expect(dialog.getByText('Đã xác nhận cảm biến và cập nhật ô tủ.')).toHaveCount(0);
    await expect(dialog).toContainText('Đã hoàn tất', { timeout: 12_000 });
    if (partial) {
      await expect(dialog).toContainText('Đang chờ tủ cập nhật trạng thái cảm biến');
      await expect(dialog).not.toContainText('Đã xác nhận cảm biến');
    } else {
      await expect(dialog).toContainText('Đã xác nhận cảm biến và cập nhật ô tủ.');
    }
    expect(checks).toBe(2);
    expect(writes).toHaveLength(1);
    expect(capabilityWrites).toBe(0);
  });
}
