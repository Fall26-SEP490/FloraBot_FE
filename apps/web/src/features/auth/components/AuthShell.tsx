import type { ReactNode } from 'react';
import '../styles/auth.css';
import Link from 'next/link';
import { Flower2 } from '@florabot/ui';
import bouquet from '../../../../../../packages/ui/assets/flowers/pastelBouquet-960.webp';

export interface AuthShellProps {
  children: ReactNode;
  mode: 'login' | 'register' | 'forgot' | 'reset' | 'staff';
}

export default function AuthShell({ children, mode }: AuthShellProps) {
  const staff = mode === 'staff';
  return (
    <div className="auth-page">
      <main id="main" className="auth-layout">
        <section className="auth-form-panel" aria-labelledby="auth-title">
          {(mode === 'forgot' || mode === 'reset') && (
            <Link className="auth-back" href="/dang-nhap">
              Trở về đăng nhập
            </Link>
          )}
          {children}
        </section>
        <aside
          className="auth-garden"
          aria-label={staff ? 'Vận hành FloraBot' : 'Cùng FloraBot gửi thương'}
        >
          <img src={bouquet} alt="" width={960} height={960} />
          <div className="auth-garden-copy">
            <span className="auth-garden-brand">
              <Flower2 aria-hidden="true" size={18} strokeWidth={1.8} />
              <span>FloraBot</span>
            </span>
            <h2>{staff ? 'Cùng chăm chút từng bó hoa.' : 'Gửi thương bằng hoa.'}</h2>
          </div>
        </aside>
      </main>
    </div>
  );
}
