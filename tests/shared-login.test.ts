import { afterEach, expect, it, vi } from 'vitest';
import { loginWithEmail } from '../apps/web/src/features/auth/auth.api';

afterEach(() => vi.unstubAllGlobals());

const credentials = { email: 'user@example.test', password: 'Test-password-123' };

function stubLogin(...replies: [status: number, body: object][]) {
  const fetchMock = vi.fn();
  for (const [status, body] of replies)
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetchMock);
  return () => fetchMock.mock.calls.map(([url]) => url as string);
}

it('signs members in without calling the operations endpoint', async () => {
  const calls = stubLogin([200, { role: 'SELLER' }]);
  await expect(loginWithEmail(credentials)).resolves.toMatchObject({ role: 'SELLER' });
  expect(calls()).toEqual(['/api/auth/login']);
});

it('tries operations once when the member endpoint rejects the account', async () => {
  const calls = stubLogin([401, {}], [200, { role: 'ADMIN' }]);
  await expect(loginWithEmail(credentials)).resolves.toMatchObject({ role: 'ADMIN' });
  expect(calls()).toEqual(['/api/auth/login', '/api/auth/admin/login']);
});

it('shows one generic error when both endpoints reject the credentials', async () => {
  const calls = stubLogin([401, {}], [401, {}]);
  await expect(loginWithEmail(credentials)).rejects.toMatchObject({
    status: 401,
    message: 'Email hoặc mật khẩu chưa đúng, hoặc phiên đã hết hạn.',
  });
  expect(calls()).toHaveLength(2);
});

it.each([400, 429, 503])('does not try operations after status %i', async (status) => {
  const calls = stubLogin([status, {}]);
  await expect(loginWithEmail(credentials)).rejects.toMatchObject({ status });
  expect(calls()).toEqual(['/api/auth/login']);
});
