export type BikeCategory = 'Cruiser' | 'Scooter' | 'Touring' | 'Electric' | 'Sport';

export type PlanType = '6h' | '12h' | '24h' | 'multi_day';

export type Currency = 'INR' | 'USD';

export type PaymentMethod = 'upi' | 'card' | 'netbanking' | 'pay_at_pickup';

export type PaymentStatus = 'paid' | 'pending_pickup' | 'refunded';

export type BookingStatus = 'reserved' | 'confirmed' | 'active' | 'completed' | 'cancelled';

export interface BikeRateCard {
  inr6h: number;
  inr12h: number;
  inr24h: number;
  inrDeposit: number;
  inrExtraKm: number;
  includedKm6h: number;
  includedKm12h: number;
  includedKm24h: number;
}

export interface Bike {
  id: string;
  name: string;
  category: BikeCategory;
  transmission: 'Manual' | 'Automatic';
  engineLabel: string;
  fuelOrBattery: string;
  seatHeight: string;
  weight: string;
  tagline: string;
  imageUrl: string;
  imageAlt: string;
  availableUnits: number;
  helmetsIncluded: number;
  rates: BikeRateCard;
}

export interface AddonOption {
  id: string;
  label: string;
  description: string;
  inrPrice: number;
  perDay: boolean;
}

export interface PriceBreakdown {
  durationHours: number;
  durationDays: number;
  includedKm: number;
  extraKmRate: number;
  baseAmount: number;
  discountRate: number;
  discountAmount: number;
  addonsAmount: number;
  taxableSubtotal: number;
  taxAmount: number;
  securityDeposit: number;
  totalPayable: number;
}

export interface BookingRecord {
  id: string;
  bookingCode: string;
  userId: string;
  bikeId: string;
  bikeName: string;
  bikeCategory: BikeCategory;
  planType: PlanType;
  durationHours: number;
  durationDays: number;
  pickupAt: string;
  returnAt: string;
  pickupHub: string;
  currency: Currency;
  includedKm: number;
  extraKmRate: number;
  baseAmount: number;
  discountAmount: number;
  addonsAmount: number;
  taxAmount: number;
  securityDeposit: number;
  totalPayable: number;
  amountPaid: number;
  amountDue: number;
  addons: string[];
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference: string;
  status: BookingStatus;
  customerName: string;
  customerPhone: string;
  emergencyContact: string;
  licenseNumber: string;
  licenseState: string;
  licenseExpiry: string;
  licenseFrontCaptured: boolean;
  licenseBackCaptured: boolean;
  licenseMediaKey: string;
  selfieCaptured: boolean;
  selfieConfirmedMatch: boolean;
  selfieCapturedAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VerificationMediaSet {
  licenseFrontDataUrl?: string;
  licenseBackDataUrl?: string;
  selfieDataUrl?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  preferredCurrency: Currency;
  createdAt?: unknown;
  updatedAt?: unknown;
}
