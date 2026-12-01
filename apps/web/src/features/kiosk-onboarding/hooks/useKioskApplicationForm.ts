import { useCallback, useEffect, useState } from 'react';
import { fetchGoongAddressAtPoint } from '../../kiosk-location/kiosk-location.api';
import { parseAndValidateCoordinate } from '../../installations/installations.utils';
import type { CreateKioskApplicationRequest } from '../../installations/installations.types';
import type { KioskLocationSource } from '../onboarding.types';
import { validateKioskApplicationDraft } from '../onboarding.utils';

export function useKioskApplicationForm(pricingVersion = 0, additional = false) {
  const [walkInSlots, setWalkInSlots] = useState(1);
  const [preorderSlots, setPreorderSlots] = useState(0);
  const [shopName, setShopName] = useState('');
  const [phone, setPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [installationAddress, setInstallationAddress] = useState('');
  const [addressSelected, setAddressSelected] = useState(false);
  const [addressEditedAfterSelect, setAddressEditedAfterSelect] = useState(false);
  const [locationSource, setLocationSource] = useState<KioskLocationSource>('none');
  const [pinRevision, setPinRevision] = useState(0);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [latInput, setLatInput] = useState('');
  const [lonInput, setLonInput] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankHolder, setBankHolder] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const handleAddressChange = useCallback(
    (val: string) => {
      setInstallationAddress(val);
      if (addressSelected || latitude !== null || longitude !== null) {
        setAddressEditedAfterSelect(true);
      }
      setAddressSelected(false);
      setLatitude(null);
      setLongitude(null);
      setLatInput('');
      setLonInput('');
      setLocationSource('none');
      setFormErrors((prev) => {
        if (!prev.installationAddress && !prev.coordinates) return prev;
        const next = { ...prev };
        delete next.installationAddress;
        delete next.coordinates;
        return next;
      });
    },
    [addressSelected, latitude, longitude],
  );

  const handleSuggestionSelect = useCallback((address: string, lat: number, lon: number) => {
    const roundedLat = Number(lat.toFixed(6));
    const roundedLon = Number(lon.toFixed(6));
    setInstallationAddress(address);
    setAddressSelected(true);
    setAddressEditedAfterSelect(false);
    setLatitude(roundedLat);
    setLongitude(roundedLon);
    setLatInput(roundedLat.toFixed(6));
    setLonInput(roundedLon.toFixed(6));
    setLocationSource('suggestion');
    setFormErrors((prev) => {
      const next = { ...prev };
      delete next.installationAddress;
      delete next.coordinates;
      return next;
    });
  }, []);

  const handleLocationSelect = useCallback((lat: number, lon: number) => {
    const roundedLat = Number(lat.toFixed(6));
    const roundedLon = Number(lon.toFixed(6));
    setLatitude(roundedLat);
    setLongitude(roundedLon);
    setLatInput(roundedLat.toFixed(6));
    setLonInput(roundedLon.toFixed(6));
    setLocationSource('map');
    setPinRevision((previous) => previous + 1);
    setInstallationAddress('');
    setAddressSelected(false);
    setFormErrors((prev) => {
      const next = { ...prev };
      delete next.coordinates;
      return next;
    });
  }, []);

  const handleGpsLocationSelect = useCallback((lat: number, lon: number) => {
    const roundedLat = Number(lat.toFixed(6));
    const roundedLon = Number(lon.toFixed(6));
    setLatitude(roundedLat);
    setLongitude(roundedLon);
    setLatInput(roundedLat.toFixed(6));
    setLonInput(roundedLon.toFixed(6));
    setLocationSource('gps');
    setPinRevision((previous) => previous + 1);
    setInstallationAddress('');
    setAddressSelected(false);
    setFormErrors((prev) => {
      const next = { ...prev };
      delete next.coordinates;
      return next;
    });
  }, []);

  useEffect(() => {
    if (
      (locationSource !== 'map' && locationSource !== 'gps') ||
      latitude === null ||
      longitude === null
    )
      return;
    const controller = new AbortController();
    void fetchGoongAddressAtPoint(latitude, longitude, controller.signal)
      .then((address) => {
        if (controller.signal.aborted) return;
        setInstallationAddress(address);
        setAddressSelected(true);
        setAddressEditedAfterSelect(false);
        setFormErrors((previous) => {
          const next = { ...previous };
          delete next.installationAddress;
          return next;
        });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setFormErrors((previous) => ({
            ...previous,
            installationAddress:
              'Chưa lấy được địa chỉ tại ghim. Nhập địa chỉ hoặc chọn lại vị trí.',
          }));
      });
    return () => controller.abort();
  }, [latitude, longitude, locationSource, pinRevision]);

  const handleLatInputChange = (val: string) => {
    setLatInput(val);
    const parsed = parseAndValidateCoordinate(val, 'lat');
    if (parsed.valid && parsed.value !== null) {
      setLatitude(parsed.value);
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next.coordinates;
        return next;
      });
    } else {
      // Invalidate immediately so stale coordinate is NEVER submitted!
      setLatitude(null);
    }
  };

  const handleLonInputChange = (val: string) => {
    setLonInput(val);
    const parsed = parseAndValidateCoordinate(val, 'lon');
    if (parsed.valid && parsed.value !== null) {
      setLongitude(parsed.value);
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next.coordinates;
        return next;
      });
    } else {
      // Invalidate immediately so stale coordinate is NEVER submitted!
      setLongitude(null);
    }
  };

  const validation = validateKioskApplicationDraft({
    walkInSlots,
    preorderSlots,
    pricingVersion,
    additional,
    shopName,
    phone,
    contactEmail,
    installationAddress,
    latInput,
    lonInput,
    bankName,
    bankHolder,
    bankAccountNumber,
  });

  const validateAndGetPayload = (): CreateKioskApplicationRequest | null => {
    setFormErrors(validation.errors);
    return validation.sanitizedPayload;
  };

  const clearFieldError = (field: string) => {
    setFormErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  return {
    walkInSlots,
    setWalkInSlots,
    preorderSlots,
    setPreorderSlots,
    shopName,
    setShopName,
    phone,
    setPhone,
    contactEmail,
    setContactEmail,
    installationAddress,
    setInstallationAddress,
    addressSelected,
    addressEditedAfterSelect,
    locationSource,
    latitude,
    longitude,
    latInput,
    lonInput,
    bankName,
    setBankName,
    bankHolder,
    setBankHolder,
    bankAccountNumber,
    setBankAccountNumber,
    formErrors,
    validationErrors: validation.errors,
    clearFieldError,
    handleAddressChange,
    handleSuggestionSelect,
    handleLocationSelect,
    handleGpsLocationSelect,
    handleLatInputChange,
    handleLonInputChange,
    validateAndGetPayload,
  };
}
