import { useState } from 'react';
import { validateKioskRentalContact } from '../onboarding.utils';

export function useKioskApplicationForm(additional: boolean) {
  const [shopName, setShopName] = useState('');
  const [phone, setPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const { errors, contact } = validateKioskRentalContact({
    additional,
    shopName,
    phone,
    contactEmail,
  });
  return {
    shopName,
    setShopName,
    phone,
    setPhone,
    contactEmail,
    setContactEmail,
    formErrors,
    clearFieldError: (key: string) => setFormErrors((previous) => ({ ...previous, [key]: '' })),
    validateAndGetPayload: (kioskId: string) => {
      setFormErrors(errors);
      return Object.keys(errors).length ? null : { kioskId, ...contact };
    },
  };
}
