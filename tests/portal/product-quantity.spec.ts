import { chooseOption } from '../fixtures/select';
import { expect, test, type Page } from '@playwright/test';

const sellerId = '20000000-0000-0000-0000-000000000001';
const kioskId = '40000000-0000-0000-0000-000000000001';
const productId = '30000000-0000-0000-0000-000000000001';
const slotId = '40000000-0000-0000-0001-000000000001';

test('Stock product picker searches without accents and selects within one control', async ({
  page,
}, testInfo) => {
  await fixture(page);
  await page.route('**/api/me/products', (route) =>
    route.fulfill({
      json: [
        {
          id: productId,
          name: 'Bó hoa hồng đỏ',
          status: 'ACTIVE',
          price: 350000,
          quantity: 5,
          tags: [],
        },
        {
          id: 'empty-product',
          name: 'Bó hoa hồng trắng',
          status: 'ACTIVE',
          price: 250000,
          quantity: 0,
          tags: [],
        },
      ],
    }),
  );
  await page.goto('/seller/stock');
  await page.getByRole('button', { name: 'Xem chi tiết ô A01', exact: true }).click();
  const picker = page.getByRole('combobox', { name: 'Mẫu hoa', exact: true });
  await picker.fill('hong');
  await expect(page.getByRole('option', { name: /hồng đỏ/ })).toBeVisible();
  await expect(page.getByRole('option', { name: /hồng trắng/ })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await page.getByRole('option', { name: /hồng trắng/ }).click({ force: true });
  await expect(picker).toHaveValue('hong');
  await picker.press('ArrowDown');
  await picker.press('Enter');
  await expect(picker).toHaveValue('Bó hoa hồng đỏ');
  await expect(page.getByRole('listbox', { name: 'Mẫu hoa tại shop' })).toHaveCount(0);
  await picker.fill('khongtimthay');
  await expect(page.getByText('Không tìm thấy mẫu hoa phù hợp.')).toBeVisible();
  await picker.fill('hong');
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page
      .getByRole('dialog')
      .screenshot({ path: testInfo.outputPath(`stock-picker-${width}.png`) });
  }
  await picker.click();
  await expect(page.getByRole('listbox', { name: 'Mẫu hoa tại shop' })).toBeVisible();
  await picker.press('Escape');
  await expect(page.getByRole('dialog')).toBeVisible();
});

for (const width of [390, 1440]) {
  test(`Created draft stays visible after twelve older drafts at ${width}`, async ({ page }) => {
    const state = await fixture(page);
    await page.setViewportSize({ width, height: 844 });
    const old = Array.from({ length: 12 }, (_, i) => ({
      id: `old-${i}`,
      name: `Mẫu cũ ${i}`,
      status: 'DRAFT',
      price: 120000,
      tags: [],
    }));
    await page.route('**/api/me/products*', (route) =>
      route.request().method() !== 'GET'
        ? route.fallback()
        : route.fulfill({
            json: [
              ...old,
              ...(state.writes.length
                ? [{ id: productId, name: 'Hoa mới', status: 'DRAFT', price: 350000, tags: [] }]
                : []),
            ],
          }),
    );
    await page.goto('/seller/products');
    await page.getByRole('button', { name: 'Thêm mẫu hoa', exact: true }).click();
    const form = page.getByRole('form', { name: 'Thêm mẫu hoa mới' });
    await form.getByRole('button', { name: 'Hoa hồng', exact: true }).click();
    await form.getByRole('button', { name: 'Hồng', exact: true }).click();
    await form.getByLabel('Tên mẫu hoa', { exact: true }).fill('Hoa mới');
    await form.getByLabel('Giá bán (VNĐ)', { exact: true }).fill('350000');
    for (const dimension of ['Dài (cm)', 'Rộng (cm)', 'Cao (cm)']) {
      await form.getByLabel(dimension, { exact: true }).fill('30');
    }
    await form.locator('button[type="submit"]').click();
    const panel = page.getByRole('dialog', { name: 'Hoa mới', exact: true });
    await expect(panel).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Đóng hộp thoại', exact: true })).toBeFocused();
  });
}

async function fixture(page: Page, tags: string[] = [], heightCm = 35) {
  const state = { quantity: 5, writes: [] as Record<string, unknown>[], stockAttempts: 0 };
  await page.route('**/hub/**', (route) => route.abort());
  await page.route('**/api/**', (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === '/api/auth/me')
      return route.fulfill({
        json: {
          id: 'quantity-seller',
          name: 'Shop test',
          role: 'SELLER',
          sellerId,
          sellerStatus: 'ACTIVE',
          packageExpiresAt: '2099-01-01',
        },
      });
    if (path.endsWith('/kiosks'))
      return route.fulfill({ json: [{ id: kioskId, name: 'Tủ test', code: 'K01' }] });
    if (path.endsWith('/slots'))
      return route.fulfill({
        json: [
          {
            id: slotId,
            kioskId,
            slotCode: 'A01',
            status: 'RENTED_EMPTY',
            zone: 'WALK_IN',
            bouquetId: null,
            kioskName: 'Tủ test',
          },
        ],
      });
    if (path === '/api/me/flows/stock_bouquet') {
      state.stockAttempts++;
      state.quantity = 0;
      return route.fulfill({ status: 409, json: { detail: 'Không đủ tồn tại shop.' } });
    }
    if (path === '/api/me/products' && req.method() === 'GET')
      return route.fulfill({
        json: [
          {
            id: productId,
            name: 'Hoa test',
            description: 'Mẫu hoa test',
            price: 350000,
            tags,
            status: 'ACTIVE',
            inventoryKind: 'ARTIFICIAL',
            lengthCm: 30,
            widthCm: 20,
            heightCm,
            quantity: state.quantity,
          },
        ],
      });
    if (path === '/api/me/products' || path === `/api/sellers/${sellerId}/products/${productId}`) {
      const body = req.postDataJSON();
      state.writes.push(body);
      if (body.quantity !== undefined) state.quantity = body.quantity;
      return route.fulfill({
        status: req.method() === 'POST' ? 201 : 200,
        json: { id: productId },
      });
    }
    return route.fulfill({ json: { items: [], page: 1, hasMore: false } });
  });
  return state;
}

test('Packaging dimensions reject oversized edits and keep the last valid value', async ({
  page,
}) => {
  const state = await fixture(page, [], 1000);
  await page.goto('/seller/products');
  await page.locator('.product-order-summary').click();
  await page.getByRole('button', { name: 'Chỉnh sửa thông tin', exact: true }).click();
  const form = page.getByRole('form', { name: 'Chỉnh sửa thông tin Hoa test' });
  const save = form.getByRole('button', { name: 'Lưu chi tiết mẫu hoa' });
  await save.click();
  await expect(form.getByLabel('Cao (cm)')).toHaveAttribute('aria-invalid', 'true');
  await expect(form.getByRole('alert')).toHaveText('Giá trị tối đa là 35.');
  expect(state.writes).toHaveLength(0);
  for (const [label, limit] of [
    ['Dài', 30],
    ['Rộng', 30],
    ['Cao', 35],
  ] as const) {
    const field = form.getByLabel(`${label} (cm)`, { exact: true });
    await expect(field).toHaveAttribute('max', String(limit));
    await field.clear();
    await field.fill('1000');
    await expect(field).toHaveValue('');
    await field.pressSequentially(String(limit));
    await field.press('0');
    await expect(field).toHaveValue(String(limit));
    await field.fill(String(limit + 0.01));
    await expect(field).toHaveValue(String(limit));
    await field.fill('20.25');
    await field.fill('1000');
    await expect(field).toHaveValue('20.25');
    await field.fill(String(limit));
  }
  await save.click();
  await expect.poll(() => state.writes.length).toBe(1);
  expect(state.writes[0]).toMatchObject({ lengthCm: 30, widthCm: 30, heightCm: 35 });
});

test('Creating a product validates shop quantity and sends the absolute count', async ({
  page,
}) => {
  const state = await fixture(page);
  await page.route('**/api/sellers/*/kiosks', (route) => route.fulfill({ json: [] }));
  await page.goto('/seller/products');
  await page.getByRole('button', { name: 'Thêm mẫu hoa', exact: true }).click();
  const form = page.getByRole('form', { name: 'Thêm mẫu hoa mới' });
  const rose = form.getByRole('button', { name: 'Hoa hồng', exact: true });
  const tulip = form.getByRole('button', { name: 'Tulip', exact: true });
  await rose.click();
  await tulip.click();
  await expect(rose).toHaveAttribute('aria-pressed', 'true');
  await expect(tulip).toHaveAttribute('aria-pressed', 'true');
  await tulip.press('Space');
  await expect(tulip).toHaveAttribute('aria-pressed', 'false');
  await form.getByRole('button', { name: 'Hồng', exact: true }).click();
  await form.getByLabel('Tên mẫu hoa', { exact: true }).fill('Hoa mới');
  await form.getByLabel('Giá bán (VNĐ)', { exact: true }).fill('350000');
  await form.getByLabel('Dài (cm)', { exact: true }).fill('30');
  await form.getByLabel('Rộng (cm)', { exact: true }).fill('20');
  await form.getByLabel('Cao (cm)', { exact: true }).fill('35');
  for (const label of ['Dài (cm)', 'Rộng (cm)', 'Cao (cm)']) {
    await form.getByLabel(label, { exact: true }).fill('1000');
  }
  const count = form.getByLabel('Tồn bó tại shop', { exact: true });
  await expect(count).toHaveValue('0');
  for (const value of ['-1', '1.5', '2147483648']) {
    await count.fill(value);
    await form.locator('button[type="submit"]').click();
    await expect(count).toHaveAttribute('aria-invalid', 'true');
    expect(state.writes).toHaveLength(0);
  }
  const extras = form.getByText('Thông tin bổ sung', { exact: false });
  await expect(form.getByLabel('Mô tả sản phẩm')).toBeHidden();
  await extras.click();
  await form.getByLabel('Mô tả sản phẩm').fill('Bó hồng lụa màu hồng.');
  await count.fill('8');
  await form.locator('button[type="submit"]').click();
  await expect.poll(() => state.writes.length).toBe(1);
  expect(state.writes[0]).toMatchObject({
    quantity: 8,
    lengthCm: 30,
    widthCm: 20,
    heightCm: 35,
    description: 'Bó hồng lụa màu hồng.',
    tags: ['flower:rose', 'color:pink'],
  });
  expect(state.writes[0]).not.toHaveProperty('kioskId');
});

for (const width of [390, 1440]) {
  test(`Metadata footer stays flush with the modal while scrolling at ${width}`, async ({
    page,
  }) => {
    await fixture(page, ['flower:rose', 'color:red']);
    await page.setViewportSize({ width, height: 720 });
    await page.goto('/seller/products');
    await page.locator('.product-order-summary').click();
    await page.getByRole('button', { name: 'Chỉnh sửa thông tin', exact: true }).click();
    const modal = page.getByRole('dialog', { name: 'Chỉnh sửa Hoa test', exact: true });
    const scroller = modal.locator('.product-edit-section');
    const footer = modal.locator('.form-actions');
    const modalBox = await modal.boundingBox();
    const fieldBox = await modal.getByLabel('Tên mẫu hoa', { exact: true }).boundingBox();
    expect(fieldBox!.x - modalBox!.x).toBeGreaterThanOrEqual(16);
    for (const top of [0, 200, 10000, 0]) {
      await scroller.evaluate((el, top) => {
        el.scrollTop = top;
      }, top);
      const box = await modal.boundingBox();
      const actions = await footer.boundingBox();
      expect(Math.abs(box!.y + box!.height - actions!.y - actions!.height)).toBeLessThanOrEqual(2);
    }
    await modal.screenshot({ path: `test-results/product-edit-footer-${width}.png` });
  });
}

test('Metadata edits preserve concurrent stock deductions and explicit zero resets stock', async ({
  page,
}) => {
  const state = await fixture(page);
  await page.goto('/seller/products');
  await page.locator('.product-order-summary').click();
  await page.getByRole('button', { name: 'Chỉnh sửa thông tin', exact: true }).click();
  let form = page.getByRole('form', { name: 'Chỉnh sửa thông tin Hoa test' });
  await expect(form.getByLabel('Tồn bó tại shop', { exact: true })).toHaveValue('5');
  state.quantity = 4;
  await form.getByRole('button', { name: 'Lưu chi tiết mẫu hoa', exact: true }).click();
  await expect.poll(() => state.writes.length).toBe(1);
  expect(state.writes[0]).not.toHaveProperty('quantity');
  expect(state.quantity).toBe(4);
  await expect(page.getByRole('dialog', { name: 'Chỉnh sửa Hoa test', exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Chỉnh sửa thông tin', exact: true }).click();
  form = page.getByRole('form', { name: 'Chỉnh sửa thông tin Hoa test' });
  await expect(form.getByLabel('Tồn bó tại shop', { exact: true })).toHaveValue('4');
  await form.getByLabel('Tồn bó tại shop', { exact: true }).fill('0');
  await form.getByRole('button', { name: 'Lưu chi tiết mẫu hoa', exact: true }).click();
  await expect.poll(() => state.writes.length).toBe(2);
  expect(state.writes[1].quantity).toBe(0);
  expect(state.writes[1]).not.toHaveProperty('kioskId');
});

test('Legacy flower labels preselect their type and save as canonical tags', async ({ page }) => {
  const state = await fixture(page, ['hoa hồng', 'color:pink', 'quà tặng']);
  await page.goto('/seller/products');
  await page.locator('.product-order-summary').click();
  await page.getByRole('button', { name: 'Chỉnh sửa thông tin', exact: true }).click();
  const form = page.getByRole('form', { name: 'Chỉnh sửa thông tin Hoa test' });
  await expect(form.getByRole('button', { name: 'Hoa hồng', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(form.getByLabel('Từ khóa tìm kiếm')).toHaveValue('quà tặng');
  await form.getByRole('button', { name: 'Lưu chi tiết mẫu hoa', exact: true }).click();
  await expect.poll(() => state.writes.length).toBe(1);
  expect(state.writes[0].tags).toEqual(['flower:rose', 'color:pink', 'quà tặng']);
});

test('Stock conflict reloads quantity and prevents another attempt with depleted stock', async ({
  page,
}) => {
  const state = await fixture(page);
  await page.goto('/seller/stock');
  await chooseOption(page.locator('#stock-slot'), slotId);
  await chooseOption(page.locator('#stock-product'), productId);
  await page.getByRole('button', { name: 'Nạp hoa vào ô', exact: true }).click();
  await expect(page.locator('#stock-fill [role="alert"]')).toContainText('Không đủ tồn tại shop.');
  await expect(page.locator(`#stock-product option[value="${productId}"]`)).toContainText('0 bó');
  await expect(page.getByRole('button', { name: 'Nạp hoa vào ô', exact: true })).toBeDisabled();
  expect(state.stockAttempts).toBe(1);
});
