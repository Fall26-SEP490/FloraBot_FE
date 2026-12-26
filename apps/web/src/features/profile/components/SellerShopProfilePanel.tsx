'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@florabot/ui';
import { queryClient, type Session } from '@/shared/lib/api';
import { sellerShopProfileQuery, updateSellerShopProfile } from '../seller-shop-profile.api';
import {
  buildSellerShopProfilePatch,
  sellerShopProfileErrorMessage,
} from '../seller-shop-profile.utils';

export function SellerShopProfilePanel({ session }: { session: Session }) {
  const [open, setOpen] = useState(
    () => typeof window !== 'undefined' && window.location.hash === '#seller-shop-heading',
  );
  const [shopNameDraft, setShopNameDraft] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [contactEmailDraft, setContactEmailDraft] = useState<string | null>(null);
  const [addressDraft, setAddressDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash === '#seller-shop-heading') setOpen(true);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const shopOptions = sellerShopProfileQuery(session);
  const shopQuery = useQuery({
    ...shopOptions,
    enabled: open && shopOptions.enabled,
  });

  const shopName = shopNameDraft ?? shopQuery.data?.shopName ?? '';
  const phone = phoneDraft ?? shopQuery.data?.phone ?? '';
  const contactEmail = contactEmailDraft ?? shopQuery.data?.contactEmail ?? '';
  const address = addressDraft ?? shopQuery.data?.address ?? '';
  const hasDraft =
    shopNameDraft !== null ||
    phoneDraft !== null ||
    contactEmailDraft !== null ||
    addressDraft !== null;

  async function handleSaveShop(event: React.FormEvent) {
    event.preventDefault();
    if (saving || !shopQuery.data) return;

    const result = buildSellerShopProfilePatch(shopQuery.data, {
      shopName,
      phone,
      contactEmail,
      address,
    });
    if (result.kind === 'error') {
      setNotice('');
      setError(result.message);
      return;
    }
    if (result.kind === 'unchanged') {
      setError('');
      setNotice('Không có thay đổi để lưu.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    try {
      const updated = await updateSellerShopProfile(result.payload);
      await queryClient.cancelQueries({ queryKey: shopOptions.queryKey, exact: true });
      queryClient.setQueryData(shopOptions.queryKey, updated);
      setShopNameDraft(null);
      setPhoneDraft(null);
      setContactEmailDraft(null);
      setAddressDraft(null);
      setNotice('Đã cập nhật hồ sơ cửa hàng.');
    } catch (cause) {
      setError(sellerShopProfileErrorMessage(cause, 'Chưa lưu được hồ sơ cửa hàng.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="seller-shop-heading" className="profile-section">
      <div className="profile-section-heading">
        <h2 id="seller-shop-heading">Hồ sơ cửa hàng</h2>
        {session.sellerId && (
          <p>
            <Link id="shop-bank-heading" href="/seller/commerce#shop-bank-heading">
              Quản lý tài khoản nhận hoàn phí của shop
            </Link>
          </p>
        )}
      </div>
      <details
        className="profile-security-disclosure"
        data-profile-disclosure="seller-shop"
        open={open}
        onToggle={(e) => setOpen(e.currentTarget.open)}
      >
        <summary>Xem và cập nhật thông tin cửa hàng</summary>
        {open && (
          <div className="profile-disclosure-body">
            {!shopOptions.enabled && <p>Tài khoản chưa có cửa hàng liên kết.</p>}
            {shopOptions.enabled && shopQuery.isPending && (
              <p role="status">Đang tải thông tin cửa hàng…</p>
            )}
            {shopQuery.isError && (
              <p role="alert" className="profile-status-message profile-status-error">
                {sellerShopProfileErrorMessage(
                  shopQuery.error,
                  'Chưa tải được thông tin cửa hàng.',
                )}
              </p>
            )}
            {shopQuery.data && (
              <form className="profile-form" onSubmit={(e) => void handleSaveShop(e)} noValidate>
                <div className="profile-form-group">
                  <label htmlFor="shop-profile-name">
                    Tên cửa hàng <span className="profile-required">*</span>
                  </label>
                  <input
                    id="shop-profile-name"
                    type="text"
                    maxLength={120}
                    value={shopName}
                    disabled={saving}
                    onChange={(e) => {
                      setShopNameDraft(e.target.value);
                      if (error) setError('');
                      if (notice) setNotice('');
                    }}
                  />
                </div>
                <div className="profile-form-group">
                  <label htmlFor="shop-profile-phone">Số điện thoại cửa hàng</label>
                  <input
                    id="shop-profile-phone"
                    type="tel"
                    maxLength={20}
                    placeholder="0901234567"
                    value={phone}
                    disabled={saving}
                    onChange={(e) => {
                      setPhoneDraft(e.target.value);
                      if (error) setError('');
                      if (notice) setNotice('');
                    }}
                  />
                </div>
                <div className="profile-form-group">
                  <label htmlFor="shop-profile-email">Email liên hệ cửa hàng</label>
                  <input
                    id="shop-profile-email"
                    type="email"
                    maxLength={254}
                    value={contactEmail}
                    disabled={saving}
                    aria-describedby="shop-profile-email-hint"
                    onChange={(e) => {
                      setContactEmailDraft(e.target.value);
                      if (error) setError('');
                      if (notice) setNotice('');
                    }}
                  />
                  <p id="shop-profile-email-hint" className="profile-form-hint">
                    Để đổi email cửa hàng, hãy xác minh email mới ở mục Email liên hệ nhận thông báo
                    phía trên trước.
                  </p>
                </div>
                <div className="profile-form-group">
                  <label htmlFor="shop-profile-address">Địa chỉ shop</label>
                  <textarea
                    id="shop-profile-address"
                    rows={2}
                    maxLength={300}
                    value={address}
                    disabled={saving}
                    onChange={(e) => {
                      setAddressDraft(e.target.value);
                      if (error) setError('');
                      if (notice) setNotice('');
                    }}
                  />
                </div>
                {(error || notice) && (
                  <p
                    role={error ? 'alert' : 'status'}
                    className={`profile-status-message ${error ? 'profile-status-error' : 'profile-status-success'}`}
                  >
                    {error || notice}
                  </p>
                )}
                <div className="profile-actions">
                  <Button type="submit" disabled={saving}>
                    {saving ? 'Đang lưu…' : 'Lưu hồ sơ cửa hàng'}
                  </Button>
                  {hasDraft && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={saving}
                      onClick={() => {
                        setShopNameDraft(null);
                        setPhoneDraft(null);
                        setContactEmailDraft(null);
                        setAddressDraft(null);
                        setError('');
                        setNotice('');
                      }}
                    >
                      Hủy thay đổi
                    </Button>
                  )}
                </div>
              </form>
            )}
          </div>
        )}
      </details>
      <div className="profile-shop-owner-card">
        <h3>Chủ shop</h3>
        <a className="profile-shop-owner-link" href="#basic-info-heading">
          Sửa thông tin chủ shop
        </a>
      </div>
    </section>
  );
}

export default SellerShopProfilePanel;
