import type { Bike, Currency, PlanType, PriceBreakdown } from '../types/rental';
import { ADDON_OPTIONS } from '../data/fleet';

export const USD_EXCHANGE_RATE = 84;
export const TAX_RATE = 0.18;

export function convertFromInr(inrAmount: number, currency: Currency): number {
  if (currency === 'INR') {
    return Math.round(inrAmount);
  }
  return Math.max(1, Math.round(inrAmount / USD_EXCHANGE_RATE));
}

export function formatMoney(amount: number, currency: Currency): string {
  const rounded = Math.round(amount);
  if (currency === 'INR') {
    return `₹${rounded.toLocaleString('en-IN')}`;
  }
  return `$${rounded.toLocaleString('en-US')}`;
}

export function getPlanLabel(planType: PlanType, multiDays = 2): string {
  switch (planType) {
    case '6h':
      return '6 Hours';
    case '12h':
      return '12 Hours';
    case '24h':
      return '1 Day (24h)';
    case 'multi_day':
      return `${multiDays} Days`;
  }
}

export function getMultiDayDiscountRate(days: number): number {
  if (days >= 7) return 0.18;
  if (days >= 3) return 0.1;
  return 0;
}

export function getPlanBaseInr(bike: Bike, planType: PlanType, multiDays: number): number {
  switch (planType) {
    case '6h':
      return bike.rates.inr6h;
    case '12h':
      return bike.rates.inr12h;
    case '24h':
      return bike.rates.inr24h;
    case 'multi_day':
      return bike.rates.inr24h * Math.max(2, Math.min(14, multiDays));
  }
}

export function calculatePriceBreakdown(
  bike: Bike,
  planType: PlanType,
  multiDays: number,
  selectedAddonIds: string[],
  currency: Currency,
): PriceBreakdown {
  const clampedDays = planType === 'multi_day' ? Math.max(2, Math.min(14, multiDays)) : 0;
  const durationHours =
    planType === '6h'
      ? 6
      : planType === '12h'
        ? 12
        : planType === '24h'
          ? 24
          : clampedDays * 24;

  const includedKm =
    planType === '6h'
      ? bike.rates.includedKm6h
      : planType === '12h'
        ? bike.rates.includedKm12h
        : planType === '24h'
          ? bike.rates.includedKm24h
          : bike.rates.includedKm24h * clampedDays;

  const baseInr = getPlanBaseInr(bike, planType, clampedDays);
  const discountRate = planType === 'multi_day' ? getMultiDayDiscountRate(clampedDays) : 0;
  const discountInr = Math.round(baseInr * discountRate);

  const dayMultiplier = planType === 'multi_day' ? clampedDays : 1;
  const addonsInr = selectedAddonIds.reduce((sum, id) => {
    const addon = ADDON_OPTIONS.find((item) => item.id === id);
    if (!addon) return sum;
    return sum + addon.inrPrice * (addon.perDay ? dayMultiplier : 1);
  }, 0);

  const taxableInr = Math.max(0, baseInr - discountInr + addonsInr);
  const taxInr = Math.round(taxableInr * TAX_RATE);
  const depositInr = bike.rates.inrDeposit;

  const baseAmount = convertFromInr(baseInr, currency);
  const discountAmount = discountInr > 0 ? convertFromInr(discountInr, currency) : 0;
  const addonsAmount = addonsInr > 0 ? convertFromInr(addonsInr, currency) : 0;
  const taxableSubtotal = Math.max(0, baseAmount - discountAmount + addonsAmount);
  const taxAmount = Math.round(taxableSubtotal * TAX_RATE);
  const securityDeposit = convertFromInr(depositInr, currency);
  const totalPayable = taxableSubtotal + taxAmount + securityDeposit;
  const extraKmRate = currency === 'INR' ? bike.rates.inrExtraKm : Number((bike.rates.inrExtraKm / USD_EXCHANGE_RATE).toFixed(2));

  // Suppress unused variable notice for taxInr used to document INR parity
  void taxInr;

  return {
    durationHours,
    durationDays: clampedDays,
    includedKm,
    extraKmRate,
    baseAmount,
    discountRate,
    discountAmount,
    addonsAmount,
    taxableSubtotal,
    taxAmount,
    securityDeposit,
    totalPayable,
  };
}

export function computeReturnIso(pickupDateLocal: string, durationHours: number): string {
  const baseDate = new Date(pickupDateLocal);
  if (Number.isNaN(baseDate.getTime())) {
    const fallback = new Date(Date.now() + durationHours * 3600 * 1000);
    return fallback.toISOString();
  }
  const returnDate = new Date(baseDate.getTime() + durationHours * 3600 * 1000);
  return returnDate.toISOString();
}

export function formatDateTimeLabel(isoOrLocal: string): string {
  const d = new Date(isoOrLocal);
  if (Number.isNaN(d.getTime())) return isoOrLocal;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function getDefaultPickupLocalInput(): string {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function generateBookingCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `RL-${suffix}`;
}

export function isValidPhone(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length >= 7 && trimmed.length <= 20 && /^[0-9+\-\s()]+$/.test(trimmed);
}

export function isValidLicenseNumber(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length >= 5 && trimmed.length <= 32 && /^[A-Za-z0-9\-\s]+$/.test(trimmed);
}

export function isLicenseExpiryValid(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const expiry = new Date(`${dateStr}T23:59:59`);
  if (Number.isNaN(expiry.getTime())) return false;
  return expiry.getTime() >= Date.now();
}
