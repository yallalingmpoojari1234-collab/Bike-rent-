import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CreditCard,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  Bike,
  BookingRecord,
  Currency,
  PaymentMethod,
  PlanType,
} from '../types/rental';
import {
  ADDON_OPTIONS,
  LICENSE_STATES,
  PICKUP_HUBS,
} from '../data/fleet';
import {
  calculatePriceBreakdown,
  computeReturnIso,
  formatDateTimeLabel,
  formatMoney,
  generateBookingCode,
  getDefaultPickupLocalInput,
  getPlanLabel,
  isLicenseExpiryValid,
  isValidLicenseNumber,
  isValidPhone,
} from '../lib/pricing';
import { createBooking, signInWithGoogle } from '../lib/firebase';
import { saveVerificationMedia } from '../lib/mediaStore';
import { CameraCaptureField } from './CameraCaptureField';

interface BookingModalProps {
  bike: Bike;
  initialPlan: PlanType;
  initialMultiDays: number;
  currency: Currency;
  user: User | null;
  onClose: () => void;
  onBookingCreated: (booking: BookingRecord) => void;
  onUserSignedIn: (user: User) => void;
}

type StepNumber = 1 | 2 | 3 | 4;

const STEP_LABELS: { num: StepNumber; label: string }[] = [
  { num: 1, label: 'Schedule' },
  { num: 2, label: 'License' },
  { num: 3, label: 'Selfie' },
  { num: 4, label: 'Payment' },
];

export function BookingModal({
  bike,
  initialPlan,
  initialMultiDays,
  currency,
  user,
  onClose,
  onBookingCreated,
  onUserSignedIn,
}: BookingModalProps) {
  const [step, setStep] = useState<StepNumber>(1);
  const [planType, setPlanType] = useState<PlanType>(initialPlan);
  const [multiDays, setMultiDays] = useState<number>(Math.max(2, initialMultiDays || 2));
  const [pickupLocal, setPickupLocal] = useState<string>(() => getDefaultPickupLocalInput());
  const [pickupHub, setPickupHub] = useState<string>(PICKUP_HUBS[0]);
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);

  // Step 2: Rider details & driving license
  const [customerName, setCustomerName] = useState<string>(user?.displayName || '');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [emergencyContact, setEmergencyContact] = useState<string>('');
  const [licenseNumber, setLicenseNumber] = useState<string>('');
  const [licenseState, setLicenseState] = useState<string>(LICENSE_STATES[0]);
  const [licenseExpiry, setLicenseExpiry] = useState<string>(() => {
    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 3);
    return nextYear.toISOString().slice(0, 10);
  });
  const [licenseFrontDataUrl, setLicenseFrontDataUrl] = useState<string | undefined>(undefined);
  const [licenseBackDataUrl, setLicenseBackDataUrl] = useState<string | undefined>(undefined);

  // Step 3: Live selfie verification
  const [selfieDataUrl, setSelfieDataUrl] = useState<string | undefined>(undefined);
  const [selfieConfirmedMatch, setSelfieConfirmedMatch] = useState<boolean>(false);

  // Step 4: Payment
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [upiHandle, setUpiHandle] = useState<string>('');
  const [cardLastFour, setCardLastFour] = useState<string>('');

  const [stepError, setStepError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const breakdown = useMemo(
    () => calculatePriceBreakdown(bike, planType, multiDays, selectedAddons, currency),
    [bike, planType, multiDays, selectedAddons, currency],
  );

  const returnIso = useMemo(
    () => computeReturnIso(pickupLocal, breakdown.durationHours),
    [pickupLocal, breakdown.durationHours],
  );

  const toggleAddon = (id: string) => {
    setSelectedAddons((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const validateStep = (targetStep: StepNumber): string | null => {
    if (targetStep === 1) {
      const pickupDate = new Date(pickupLocal);
      if (Number.isNaN(pickupDate.getTime())) {
        return 'Select a valid pickup date and time.';
      }
      if (!pickupHub) {
        return 'Select a pickup hub.';
      }
      return null;
    }

    if (targetStep === 2) {
      if (customerName.trim().length < 2) {
        return 'Enter your full name exactly as printed on your driving license.';
      }
      if (!isValidPhone(customerPhone)) {
        return 'Enter a valid mobile number (7–20 digits).';
      }
      if (!isValidPhone(emergencyContact)) {
        return 'Enter a valid emergency contact number (7–20 digits).';
      }
      if (!isValidLicenseNumber(licenseNumber)) {
        return 'Enter a valid driving license number (5–32 letters/digits).';
      }
      if (!isLicenseExpiryValid(licenseExpiry)) {
        return 'Driving license expiry date must be today or a future date.';
      }
      if (!licenseFrontDataUrl) {
        return 'Capture or upload the front photo of your driving license.';
      }
      if (!licenseBackDataUrl) {
        return 'Capture or upload the back photo of your driving license.';
      }
      return null;
    }

    if (targetStep === 3) {
      if (!selfieDataUrl) {
        return 'Take a live selfie or upload a clear selfie photo to verify your identity.';
      }
      if (!selfieConfirmedMatch) {
        return 'Confirm that your selfie matches the driving license holder.';
      }
      return null;
    }

    return null;
  };

  const handleNext = () => {
    const error = validateStep(step);
    if (error) {
      setStepError(error);
      return;
    }
    setStepError(null);
    setStep((prev) => (prev < 4 ? ((prev + 1) as StepNumber) : prev));
  };

  const handleBack = () => {
    setStepError(null);
    setStep((prev) => (prev > 1 ? ((prev - 1) as StepNumber) : prev));
  };

  const handleInlineSignIn = async () => {
    setStepError(null);
    setIsSigningIn(true);
    try {
      const signedInUser = await signInWithGoogle();
      onUserSignedIn(signedInUser);
      if (!customerName.trim() && signedInUser.displayName) {
        setCustomerName(signedInUser.displayName);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled or failed.';
      setStepError(msg);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleConfirmBooking = async () => {
    setStepError(null);
    const err2 = validateStep(2);
    if (err2) {
      setStep(2);
      setStepError(err2);
      return;
    }
    const err3 = validateStep(3);
    if (err3) {
      setStep(3);
      setStepError(err3);
      return;
    }

    if (!user) {
      setStepError('Sign in with Google above to save your verified booking and receipt.');
      return;
    }

    if (paymentMethod === 'upi' && upiHandle.trim().length > 0 && !upiHandle.includes('@')) {
      setStepError('Enter a valid UPI ID (example: name@bank) or leave blank for counter test confirmation.');
      return;
    }

    setIsSubmitting(true);
    try {
      const bookingCode = generateBookingCode();
      const bookingId = `bk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const mediaKey = `media_${bookingId}`;

      await saveVerificationMedia(mediaKey, {
        licenseFrontDataUrl,
        licenseBackDataUrl,
        selfieDataUrl,
      });

      const isPayAtPickup = paymentMethod === 'pay_at_pickup';
      const paymentReference = isPayAtPickup
        ? 'COUNTER-DUE'
        : paymentMethod === 'card' && cardLastFour.trim().length === 4
          ? `CARD-${cardLastFour.trim()}-${bookingCode}`
          : `${paymentMethod.toUpperCase()}-${bookingCode}`;

      const addonLabels = selectedAddons
        .map((id) => ADDON_OPTIONS.find((item) => item.id === id)?.label)
        .filter((label): label is string => Boolean(label))
        .slice(0, 5);

      const pickupIso = new Date(pickupLocal).toISOString();

      const saved = await createBooking(user.uid, bookingId, {
        bookingCode,
        userId: user.uid,
        bikeId: bike.id,
        bikeName: bike.name,
        bikeCategory: bike.category,
        planType,
        durationHours: breakdown.durationHours,
        durationDays: breakdown.durationDays,
        pickupAt: pickupIso,
        returnAt: returnIso,
        pickupHub,
        currency,
        includedKm: breakdown.includedKm,
        extraKmRate: breakdown.extraKmRate,
        baseAmount: breakdown.baseAmount,
        discountAmount: breakdown.discountAmount,
        addonsAmount: breakdown.addonsAmount,
        taxAmount: breakdown.taxAmount,
        securityDeposit: breakdown.securityDeposit,
        totalPayable: breakdown.totalPayable,
        amountPaid: isPayAtPickup ? 0 : breakdown.totalPayable,
        amountDue: isPayAtPickup ? breakdown.totalPayable : 0,
        addons: addonLabels,
        paymentMethod,
        paymentStatus: isPayAtPickup ? 'pending_pickup' : 'paid',
        paymentReference,
        status: isPayAtPickup ? 'reserved' : 'confirmed',
        customerName: customerName.trim().slice(0, 100),
        customerPhone: customerPhone.trim().slice(0, 20),
        emergencyContact: emergencyContact.trim().slice(0, 20),
        licenseNumber: licenseNumber.trim().toUpperCase().slice(0, 32),
        licenseState: licenseState.trim().slice(0, 60),
        licenseExpiry,
        licenseFrontCaptured: true,
        licenseBackCaptured: true,
        licenseMediaKey: mediaKey,
        selfieCaptured: true,
        selfieConfirmedMatch: true,
        selfieCapturedAt: new Date().toISOString(),
      });

      onBookingCreated(saved);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save booking.';
      setStepError(`Booking could not be saved: ${msg}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const planButtons: { id: PlanType; label: string; detail: string }[] = [
    { id: '6h', label: '6 Hours', detail: `${bike.rates.includedKm6h} km` },
    { id: '12h', label: '12 Hours', detail: `${bike.rates.includedKm12h} km` },
    { id: '24h', label: '1 Day (24h)', detail: `${bike.rates.includedKm24h} km` },
    { id: 'multi_day', label: 'Multi-Day', detail: 'Up to 18% off' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="bg-[#F7F8FA] w-full max-w-4xl max-h-[96vh] sm:max-h-[90vh] sm:rounded-xl rounded-t-xl border border-[#E4E7EC] flex flex-col overflow-hidden shadow-xl">
        {/* Modal Header */}
        <div className="bg-white border-b border-[#E4E7EC] px-6 py-4 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2
              id="booking-modal-title"
              className="text-lg font-semibold text-[#111827] tracking-tight"
            >
              Book {bike.name}
            </h2>
            <p className="text-xs text-[#667085] mt-0.5">
              {bike.category} · {bike.transmission} · {getPlanLabel(planType, multiDays)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#4B5563] hover:text-[#111827] hover:bg-[#EFF2F6] rounded-md transition-colors shrink-0"
            aria-label="Close booking dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stepper */}
        <div className="bg-white border-b border-[#E4E7EC] px-6 py-3 shrink-0 overflow-x-auto">
          <ol className="flex items-center gap-6 min-w-max">
            {STEP_LABELS.map((item) => {
              const isActive = step === item.num;
              const isDone = step > item.num;
              return (
                <li key={item.num} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (item.num < step) {
                        setStepError(null);
                        setStep(item.num);
                      }
                    }}
                    disabled={item.num > step}
                    className={`flex items-center gap-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      isActive
                        ? 'text-[#1D4ED8]'
                        : isDone
                          ? 'text-[#111827] hover:text-[#1D4ED8]'
                          : 'text-[#667085] cursor-default'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-[11px] font-mono tabular-nums ${
                        isActive
                          ? 'bg-[#1D4ED8] text-white'
                          : isDone
                            ? 'bg-[#111827] text-white'
                            : 'bg-[#EFF2F6] text-[#667085]'
                      }`}
                    >
                      {isDone ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : item.num}
                    </span>
                    {item.label}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Main Form Column */}
            <div className="lg:col-span-8 space-y-5">
              {step === 1 && (
                <>
                  <div className="bg-white border border-[#E4E7EC] rounded-lg p-5">
                    <h3 className="text-base font-semibold text-[#111827]">
                      1. Choose Rental Duration
                    </h3>
                    <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {planButtons.map((btn) => {
                        const active = planType === btn.id;
                        return (
                          <button
                            key={btn.id}
                            type="button"
                            onClick={() => setPlanType(btn.id)}
                            className={`text-left p-3 rounded-lg border transition-colors ${
                              active
                                ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                                : 'border-[#E4E7EC] bg-white hover:bg-[#F7F8FA]'
                            }`}
                          >
                            <p
                              className={`text-sm font-semibold whitespace-nowrap ${
                                active ? 'text-[#1D4ED8]' : 'text-[#111827]'
                              }`}
                            >
                              {btn.label}
                            </p>
                            <p className="text-xs text-[#667085] mt-0.5 tabular-nums">
                              {btn.detail}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    {planType === 'multi_day' && (
                      <div className="mt-4 pt-4 border-t border-[#E4E7EC] flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-[#111827]">Number of days</p>
                          <p className="text-xs text-[#667085]">
                            3–6 days save 10%. 7–14 days save 18%.
                          </p>
                        </div>
                        <div className="inline-flex items-center border border-[#E4E7EC] rounded-md bg-white">
                          <button
                            type="button"
                            onClick={() => setMultiDays((d) => Math.max(2, d - 1))}
                            className="px-3 py-2 text-sm font-medium text-[#111827] hover:bg-[#F7F8FA]"
                            aria-label="Decrease days"
                          >
                            −
                          </button>
                          <span className="px-4 py-2 text-sm font-mono font-semibold text-[#111827] tabular-nums border-x border-[#E4E7EC]">
                            {multiDays}
                          </span>
                          <button
                            type="button"
                            onClick={() => setMultiDays((d) => Math.min(14, d + 1))}
                            className="px-3 py-2 text-sm font-medium text-[#111827] hover:bg-[#F7F8FA]"
                            aria-label="Increase days"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="bg-white border border-[#E4E7EC] rounded-lg p-5">
                    <h3 className="text-base font-semibold text-[#111827]">
                      2. Pickup & Return Schedule
                    </h3>
                    <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="pickup-datetime"
                          className="block text-xs font-medium text-[#4B5563] mb-1.5"
                        >
                          Pickup Date & Time
                        </label>
                        <input
                          id="pickup-datetime"
                          type="datetime-local"
                          value={pickupLocal}
                          onChange={(e) => setPickupLocal(e.target.value)}
                          className="w-full px-3 py-2.5 text-sm bg-white border border-[#E4E7EC] rounded-md text-[#111827] focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="pickup-hub"
                          className="block text-xs font-medium text-[#4B5563] mb-1.5"
                        >
                          Pickup & Drop-off Hub
                        </label>
                        <select
                          id="pickup-hub"
                          value={pickupHub}
                          onChange={(e) => setPickupHub(e.target.value)}
                          className="w-full px-3 py-2.5 text-sm bg-white border border-[#E4E7EC] rounded-md text-[#111827] focus:outline-none focus:border-[#1D4ED8]"
                        >
                          {PICKUP_HUBS.map((hub) => (
                            <option key={hub} value={hub}>
                              {hub}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <p className="mt-3 text-xs text-[#4B5563] tabular-nums">
                      Scheduled return:{' '}
                      <span className="font-semibold text-[#111827]">
                        {formatDateTimeLabel(returnIso)}
                      </span>{' '}
                      ({breakdown.durationHours} hours total)
                    </p>
                  </div>

                  <div className="bg-white border border-[#E4E7EC] rounded-lg p-5">
                    <h3 className="text-base font-semibold text-[#111827]">
                      3. Optional Gear & Protection
                    </h3>
                    <p className="text-xs text-[#667085] mt-0.5">
                      One rider helmet is already included at no extra cost.
                    </p>
                    <div className="mt-3 divide-y divide-[#E4E7EC]">
                      {ADDON_OPTIONS.map((addon) => {
                        const checked = selectedAddons.includes(addon.id);
                        const unitPrice =
                          currency === 'INR'
                            ? addon.inrPrice
                            : Math.max(1, Math.round(addon.inrPrice / 84));
                        return (
                          <label
                            key={addon.id}
                            className="flex items-start justify-between gap-4 py-3 cursor-pointer"
                          >
                            <span className="flex items-start gap-3">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleAddon(addon.id)}
                                className="mt-1 h-4 w-4 accent-[#1D4ED8]"
                              />
                              <span>
                                <span className="block text-sm font-medium text-[#111827]">
                                  {addon.label}
                                </span>
                                <span className="block text-xs text-[#667085]">
                                  {addon.description}
                                </span>
                              </span>
                            </span>
                            <span className="text-sm font-mono text-[#111827] tabular-nums whitespace-nowrap shrink-0">
                              +{formatMoney(unitPrice, currency)}
                              {addon.perDay ? '/day' : ''}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {step === 2 && (
                <>
                  <div className="bg-white border border-[#E4E7EC] rounded-lg p-5">
                    <h3 className="text-base font-semibold text-[#111827]">
                      Rider & Driving License Details
                    </h3>
                    <p className="text-xs text-[#667085] mt-0.5">
                      Enter details exactly as printed on your valid two-wheeler driving license.
                    </p>

                    <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2">
                        <label
                          htmlFor="customer-name"
                          className="block text-xs font-medium text-[#4B5563] mb-1.5"
                        >
                          Full Name on License
                        </label>
                        <input
                          id="customer-name"
                          type="text"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          maxLength={100}
                          placeholder="e.g. Rohan Sharma"
                          className="w-full px-3 py-2.5 text-sm bg-white border border-[#E4E7EC] rounded-md text-[#111827] focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="customer-phone"
                          className="block text-xs font-medium text-[#4B5563] mb-1.5"
                        >
                          Mobile Number
                        </label>
                        <input
                          id="customer-phone"
                          type="tel"
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          maxLength={20}
                          placeholder="+91 98765 43210"
                          className="w-full px-3 py-2.5 text-sm bg-white border border-[#E4E7EC] rounded-md text-[#111827] font-mono tabular-nums focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="emergency-contact"
                          className="block text-xs font-medium text-[#4B5563] mb-1.5"
                        >
                          Emergency Contact Number
                        </label>
                        <input
                          id="emergency-contact"
                          type="tel"
                          value={emergencyContact}
                          onChange={(e) => setEmergencyContact(e.target.value)}
                          maxLength={20}
                          placeholder="+91 98765 00112"
                          className="w-full px-3 py-2.5 text-sm bg-white border border-[#E4E7EC] rounded-md text-[#111827] font-mono tabular-nums focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="license-number"
                          className="block text-xs font-medium text-[#4B5563] mb-1.5"
                        >
                          Driving License Number
                        </label>
                        <input
                          id="license-number"
                          type="text"
                          value={licenseNumber}
                          onChange={(e) => setLicenseNumber(e.target.value.toUpperCase())}
                          maxLength={32}
                          placeholder="KA01 20210012345"
                          className="w-full px-3 py-2.5 text-sm bg-white border border-[#E4E7EC] rounded-md text-[#111827] font-mono tabular-nums focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="license-state"
                          className="block text-xs font-medium text-[#4B5563] mb-1.5"
                        >
                          Issuing State / Authority
                        </label>
                        <select
                          id="license-state"
                          value={licenseState}
                          onChange={(e) => setLicenseState(e.target.value)}
                          className="w-full px-3 py-2.5 text-sm bg-white border border-[#E4E7EC] rounded-md text-[#111827] focus:outline-none focus:border-[#1D4ED8]"
                        >
                          {LICENSE_STATES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          htmlFor="license-expiry"
                          className="block text-xs font-medium text-[#4B5563] mb-1.5"
                        >
                          License Expiry Date
                        </label>
                        <input
                          id="license-expiry"
                          type="date"
                          value={licenseExpiry}
                          onChange={(e) => setLicenseExpiry(e.target.value)}
                          className="w-full sm:w-1/2 px-3 py-2.5 text-sm bg-white border border-[#E4E7EC] rounded-md text-[#111827] font-mono tabular-nums focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    <CameraCaptureField
                      label="Driving License — Front Side"
                      helperText="Ensure photo, name, license number, and validity date are clearly readable without glare."
                      guideType="card"
                      defaultFacingMode="environment"
                      value={licenseFrontDataUrl}
                      onChange={setLicenseFrontDataUrl}
                    />
                    <CameraCaptureField
                      label="Driving License — Back Side"
                      helperText="Capture the reverse side showing vehicle class endorsement and issuing office details."
                      guideType="card"
                      defaultFacingMode="environment"
                      value={licenseBackDataUrl}
                      onChange={setLicenseBackDataUrl}
                    />
                  </div>

                  <p className="text-xs text-[#667085] leading-relaxed">
                    Privacy notice: License photos are stored strictly on your device browser for pickup counter preview. Only encrypted verification flags and license metadata are saved to your booking record.
                  </p>
                </>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <div className="bg-white border border-[#E4E7EC] rounded-lg p-5">
                    <h3 className="text-base font-semibold text-[#111827]">
                      Live Selfie Identity Check
                    </h3>
                    <p className="text-sm text-[#4B5563] mt-1 leading-relaxed">
                      Take a well-lit selfie looking straight at the camera. Remove helmets, dark sunglasses, or masks so our pickup staff can match your face with your driving license.
                    </p>
                  </div>

                  <CameraCaptureField
                    label="Rider Verification Selfie"
                    helperText="Use your front camera with the optional 3-second timer, or upload a recent selfie."
                    guideType="selfie"
                    defaultFacingMode="user"
                    allowTimer
                    value={selfieDataUrl}
                    onChange={setSelfieDataUrl}
                  />

                  <label className="flex items-start gap-3 bg-white border border-[#E4E7EC] rounded-lg p-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selfieConfirmedMatch}
                      onChange={(e) => setSelfieConfirmedMatch(e.target.checked)}
                      className="mt-1 h-4 w-4 accent-[#1D4ED8]"
                    />
                    <span className="text-sm text-[#111827] leading-relaxed">
                      I confirm that this selfie is of me and matches the holder of driving license{' '}
                      <span className="font-mono font-medium">
                        {licenseNumber || 'entered in step 2'}
                      </span>
                      . I will present the original physical license at pickup.
                    </span>
                  </label>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-5">
                  <div className="bg-white border border-[#E4E7EC] rounded-lg p-5">
                    <h3 className="text-base font-semibold text-[#111827]">
                      Verification Summary
                    </h3>
                    <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-sm">
                      <div>
                        <dt className="text-xs text-[#667085]">Rider</dt>
                        <dd className="font-medium text-[#111827]">{customerName}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#667085]">License Number</dt>
                        <dd className="font-mono text-[#111827] tabular-nums">{licenseNumber}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#667085]">License Photos</dt>
                        <dd className="text-[#15803D] font-medium">Front & Back Captured</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#667085]">Live Selfie</dt>
                        <dd className="text-[#15803D] font-medium">Captured & Confirmed</dd>
                      </div>
                    </dl>
                  </div>

                  <div className="bg-white border border-[#E4E7EC] rounded-lg p-5">
                    <h3 className="text-base font-semibold text-[#111827]">
                      Choose Payment Option
                    </h3>
                    <p className="text-xs text-[#667085] mt-0.5">
                      Online payment simulates instant checkout confirmation. Pay at Pickup reserves the bike immediately with the full amount payable at the counter.
                    </p>

                    <div className="mt-4 space-y-2.5">
                      {[
                        {
                          id: 'upi' as PaymentMethod,
                          title: 'Pay Now via UPI',
                          subtitle: `Pay ${formatMoney(breakdown.totalPayable, currency)} now (GPay, PhonePe, Paytm)`,
                        },
                        {
                          id: 'card' as PaymentMethod,
                          title: 'Pay Now via Card',
                          subtitle: `Pay ${formatMoney(breakdown.totalPayable, currency)} now via credit or debit card`,
                        },
                        {
                          id: 'netbanking' as PaymentMethod,
                          title: 'Pay Now via Netbanking',
                          subtitle: `Pay ${formatMoney(breakdown.totalPayable, currency)} directly from your bank`,
                        },
                        {
                          id: 'pay_at_pickup' as PaymentMethod,
                          title: 'Reserve Now · Pay at Pickup',
                          subtitle: `₹0 online today. Full ${formatMoney(breakdown.totalPayable, currency)} payable at ${pickupHub}`,
                        },
                      ].map((opt) => {
                        const selected = paymentMethod === opt.id;
                        return (
                          <label
                            key={opt.id}
                            className={`flex items-start gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                              selected
                                ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                                : 'border-[#E4E7EC] bg-white hover:bg-[#F7F8FA]'
                            }`}
                          >
                            <input
                              type="radio"
                              name="payment-method"
                              value={opt.id}
                              checked={selected}
                              onChange={() => setPaymentMethod(opt.id)}
                              className="mt-1 accent-[#1D4ED8]"
                            />
                            <span className="flex-1">
                              <span className="block text-sm font-semibold text-[#111827]">
                                {opt.title}
                              </span>
                              <span className="block text-xs text-[#4B5563] mt-0.5 tabular-nums">
                                {opt.id === 'pay_at_pickup'
                                  ? `${formatMoney(0, currency)} online today · ${formatMoney(breakdown.totalPayable, currency)} payable at ${pickupHub}`
                                  : opt.subtitle}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>

                    {paymentMethod === 'upi' && (
                      <div className="mt-4">
                        <label
                          htmlFor="upi-handle"
                          className="block text-xs font-medium text-[#4B5563] mb-1.5"
                        >
                          UPI ID (optional for demo receipt)
                        </label>
                        <input
                          id="upi-handle"
                          type="text"
                          value={upiHandle}
                          onChange={(e) => setUpiHandle(e.target.value)}
                          placeholder="rider@okaxis"
                          className="w-full sm:w-80 px-3 py-2 text-sm bg-white border border-[#E4E7EC] rounded-md text-[#111827] font-mono focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                    )}

                    {paymentMethod === 'card' && (
                      <div className="mt-4">
                        <label
                          htmlFor="card-last4"
                          className="block text-xs font-medium text-[#4B5563] mb-1.5"
                        >
                          Card Last 4 Digits (optional for receipt reference)
                        </label>
                        <input
                          id="card-last4"
                          type="text"
                          maxLength={4}
                          value={cardLastFour}
                          onChange={(e) =>
                            setCardLastFour(e.target.value.replace(/\D/g, '').slice(0, 4))
                          }
                          placeholder="4242"
                          className="w-40 px-3 py-2 text-sm bg-white border border-[#E4E7EC] rounded-md text-[#111827] font-mono tabular-nums focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                    )}
                  </div>

                  {!user && (
                    <div className="bg-white border border-[#CBD5E1] rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[#111827]">
                          Sign in to save your booking
                        </p>
                        <p className="text-xs text-[#4B5563] mt-0.5">
                          Your rental receipt, verification status, and payable amount are stored privately in your account.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleInlineSignIn()}
                        disabled={isSigningIn}
                        className="px-4 py-2.5 text-sm font-medium text-white bg-[#111827] hover:bg-[#1F2937] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
                      >
                        {isSigningIn ? 'Signing in…' : 'Sign in with Google'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {stepError && (
                <p
                  className="text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-md px-4 py-3"
                  role="alert"
                >
                  {stepError}
                </p>
              )}
            </div>

            {/* Right Sticky Payable Breakdown Column */}
            <aside className="lg:col-span-4 bg-white border border-[#E4E7EC] rounded-lg p-5 lg:sticky lg:top-0">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E4E7EC]">
                <h3 className="text-sm font-semibold text-[#111827]">Payable Breakdown</h3>
                <span className="text-xs font-mono text-[#667085] tabular-nums">
                  {getPlanLabel(planType, multiDays)}
                </span>
              </div>

              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-[#4B5563]">Base rental</dt>
                  <dd className="font-mono text-[#111827] tabular-nums">
                    {formatMoney(breakdown.baseAmount, currency)}
                  </dd>
                </div>

                {breakdown.discountAmount > 0 && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#15803D]">
                      Multi-day discount ({Math.round(breakdown.discountRate * 100)}%)
                    </dt>
                    <dd className="font-mono text-[#15803D] tabular-nums">
                      −{formatMoney(breakdown.discountAmount, currency)}
                    </dd>
                  </div>
                )}

                {breakdown.addonsAmount > 0 && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#4B5563]">Add-ons ({selectedAddons.length})</dt>
                    <dd className="font-mono text-[#111827] tabular-nums">
                      {formatMoney(breakdown.addonsAmount, currency)}
                    </dd>
                  </div>
                )}

                <div className="flex justify-between gap-3">
                  <dt className="text-[#4B5563]">GST (18%)</dt>
                  <dd className="font-mono text-[#111827] tabular-nums">
                    {formatMoney(breakdown.taxAmount, currency)}
                  </dd>
                </div>

                <div className="flex justify-between gap-3 pt-2 border-t border-[#E4E7EC]">
                  <dt className="text-[#4B5563]">Refundable deposit</dt>
                  <dd className="font-mono text-[#111827] tabular-nums">
                    {formatMoney(breakdown.securityDeposit, currency)}
                  </dd>
                </div>

                <div className="flex justify-between items-baseline gap-3 pt-3 border-t border-[#E4E7EC]">
                  <dt className="text-sm font-semibold text-[#111827]">
                    {paymentMethod === 'pay_at_pickup' && step === 4
                      ? 'Payable at pickup'
                      : 'Total payable'}
                  </dt>
                  <dd className="text-xl font-semibold font-mono text-[#111827] tabular-nums">
                    {formatMoney(breakdown.totalPayable, currency)}
                  </dd>
                </div>
              </dl>

              <p className="mt-4 text-xs text-[#667085] leading-relaxed tabular-nums">
                Includes {breakdown.includedKm} km. Extra distance is billed at{' '}
                {currency === 'INR'
                  ? `${formatMoney(bike.rates.inrExtraKm, 'INR')}/km`
                  : `$${(bike.rates.inrExtraKm / 84).toFixed(2)}/km`}{' '}
                at return.
              </p>

              <div className="mt-4 pt-3 border-t border-[#E4E7EC] flex items-center gap-2 text-xs text-[#4B5563]">
                <ShieldCheck className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                <span>Deposit refunded after return check</span>
              </div>
            </aside>
          </div>
        </div>

        {/* Sticky Modal Footer Actions */}
        <div className="bg-white border-t border-[#E4E7EC] px-6 py-4 flex items-center justify-between gap-4 shrink-0">
          {step > 1 ? (
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#111827] bg-white border border-[#E4E7EC] hover:bg-[#F7F8FA] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Back
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium text-[#4B5563] hover:text-[#111827] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Continue
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleConfirmBooking()}
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <CreditCard className="w-4 h-4" aria-hidden="true" />
              {isSubmitting
                ? 'Saving Booking…'
                : paymentMethod === 'pay_at_pickup'
                  ? `Reserve (${formatMoney(breakdown.totalPayable, currency)} Due)`
                  : `Pay ${formatMoney(breakdown.totalPayable, currency)} & Confirm`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
