import type { CreateKioskApplicationRequest } from '../installations/installations.types';

export type KioskLocationSource = 'none' | 'suggestion' | 'map' | 'gps';

export interface KioskApplicationFormDraft {
  walkInSlots: number;
  preorderSlots: number;
  pricingVersion: number;
  additional?: boolean;
  shopName: string;
  phone: string;
  contactEmail: string;
  installationAddress: string;
  latInput: string;
  lonInput: string;
  bankName: string;
  bankHolder: string;
  bankAccountNumber: string;
}

export interface KioskValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
  sanitizedPayload:
    | (Omit<CreateKioskApplicationRequest, 'kioskId'> & {
        walkInSlots: number;
        preorderSlots: number;
        pricingVersion: number;
        installationAddress: string;
        latitude: number;
        longitude: number;
      })
    | null;
}
