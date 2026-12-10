import { useState } from 'react';
import { validateKioskRentalContact } from '../onboarding.utils';

export function useKioskApplicationForm(additional: boolean) {
  const [shopName, setShopName] = useState('');
  const [phone, setPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankHolder, setBankHolder] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const { errors, contact } = validateKioskRentalContact({
    additional,
    shopName,
    phone,
    contactEmail,
    bankName,
    bankHolder,
    bankAccountNumber,
  });
  return {
    shopName,
    setShopName,
    phone,
    setPhone,
    contactEmail,
    setContactEmail,
    bankName,
    setBankName,
    bankHolder,
    setBankHolder,
    bankAccountNumber,
    setBankAccountNumber,
    formErrors,
    clearFieldError: (key: string) => setFormErrors((previous) => ({ ...previous, [key]: '' })),
    validateAndGetPayload: (kioskId: string) => {
      setFormErrors(errors);
      return Object.keys(errors).length ? null : { kioskId, ...contact };
    },
  };
}
