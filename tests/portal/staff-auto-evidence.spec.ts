import { expect, test } from '@playwright/test';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
for (const width of [390, 1440]) {
  test(`Staff selects an image once, retries upload and automatically attaches at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 960 });
    let uploads = 0;
    const attached: { id: string; version: number; reference: string }[] = [];
    await page.route('**/hub/**', (route) => route.abort());
    await page.route('**/api/**', (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path === '/api/auth/me')
        return route.fulfill({
          json: { id: 'staff', name: 'Nhân viên Hoa', role: 'SELLER_STAFF', sellerId: 'shop' },
        });
      if (path === '/api/staff/tasks')
        return route.fulfill({
          json: {
            items: [
              {
                id: 'task',
                kind: 'DELIVERY',
                status: 'IN_PROGRESS',
                version: 7,
                kioskId: 'kiosk',
                kioskName: 'Kiosk HCM 12',
                address: '12 Nguyễn Huệ, TP.HCM',
                instructions: 'Nạp hoa đúng ô được giao.',
                report: null,
              },
            ],
            hasMore: false,
            page: 1,
          },
        });
      if (path.endsWith('/inventory-maintenance')) return route.fulfill({ status: 404 });
      if (path.endsWith('/preorders')) return route.fulfill({ json: { slots: [], preorders: [] } });
      if (path.endsWith('/stock'))
        return route.fulfill({ json: { slots: [], products: [], actions: [] } });
      if (path.endsWith('/evidence/upload')) {
        uploads++;
        if (uploads === 1)
          return route.fulfill({ status: 503, json: { detail: 'Chưa tải được ảnh. Thử lại.' } });
        return route.fulfill({ json: { reference: 'evidence:v1:fixture' } });
      }
      if (path.endsWith('/evidence') && request.method() === 'POST') {
        attached.push(request.postDataJSON());
        return route.fulfill({ json: { id: attached.at(-1)!.id } });
      }
      if (path.endsWith('/evidence'))
        return route.fulfill({
          json: {
            items: attached.map((a) => ({ id: a.id, createdAt: '2026-12-03T07:00:00Z' })),
            hasMore: false,
            page: 1,
          },
        });
      if (path.includes('/evidence/'))
        return route.fulfill({ contentType: 'image/png', body: png });
      return route.fulfill({ json: [] });
    });
    await page.goto('/staff');
    await page.getByRole('button', { name: 'Xem công việc tại Kiosk HCM 12' }).click();
    const evidence = page.locator('.staff-evidence');
    await evidence.locator('summary').click();
    const input = evidence.getByLabel('Ảnh minh chứng', { exact: true });
    await input.setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('invalid'),
    });
    await expect(evidence.getByRole('alert')).toContainText('Chọn ảnh PNG');
    expect(uploads).toBe(0);
    await input.setInputFiles({ name: 'hoa.png', mimeType: 'image/png', buffer: png });
    await expect(evidence.getByRole('alert')).toContainText('Chưa tải được ảnh. Thử lại.');
    expect(attached).toHaveLength(0);
    await evidence.getByRole('button', { name: 'Thử tải lại', exact: true }).click();
    await expect(evidence.getByText('Đã gắn ảnh vào công việc.', { exact: true })).toBeVisible();
    await expect(evidence.getByRole('button', { name: 'Xem lớn ảnh minh chứng 1' })).toBeVisible();
    await expect(
      evidence.getByRole('button', { name: 'Gắn ảnh vào công việc', exact: true }),
    ).toHaveCount(0);
    expect(uploads).toBe(2);
    expect(attached).toHaveLength(1);
    expect(attached[0]).toMatchObject({ version: 7, reference: 'evidence:v1:fixture' });
    expect(
      await page.evaluate(() =>
        Object.keys(sessionStorage).filter((k) => k.startsWith('florabot-staff-evidence:')),
      ),
    ).toEqual([]);
  });
}
