import type { Metadata } from 'next';
import PortalClient from '../../portal-client';

export const metadata: Metadata = { title: 'Lịch sử công việc | FloraBot' };

export default function Page() {
  return <PortalClient screen="staff" section="history" />;
}
