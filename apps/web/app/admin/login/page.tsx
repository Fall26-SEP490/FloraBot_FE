import { redirect } from 'next/navigation';

// Kept for existing bookmarks: every role signs in at /dang-nhap.
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ returnUrl?: string | string[] }>;
}) {
  const { returnUrl } = await searchParams;
  redirect(
    typeof returnUrl === 'string'
      ? `/dang-nhap?returnUrl=${encodeURIComponent(returnUrl)}`
      : '/dang-nhap',
  );
}
