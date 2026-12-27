import { useEffect, useState } from 'react';
import { Printer, X, CheckCircle2 } from 'lucide-react';
import type { BookingRecord, PaymentMethod, VerificationMediaSet } from '../types/rental';
import { loadVerificationMedia } from '../lib/mediaStore';
import { formatDateTimeLabel, formatMoney, getPlanLabel } from '../lib/pricing';

interface ReceiptModalProps {
  booking: BookingRecord;
  onClose: () => void;
  onPayPendingBalance?: (
    booking: BookingRecord,
    method: Exclude<PaymentMethod, 'pay_at_pickup'>,
  ) => Promise<void>;
}

const STATUS_LABEL: Record<BookingRecord['status'], string> = {
  reserved: 'Reserved — Pay at Pickup',
  confirmed: 'Confirmed & Paid',
  active: 'Ride in Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export function ReceiptModal({
  booking,
  onClose,
  onPayPendingBalance,
}: ReceiptModalProps) {
  const [media, setMedia] = useState<VerificationMediaSet | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  const [payMethod, setPayMethod] = useState<Exclude<PaymentMethod, 'pay_at_pickup'>>('upi');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void loadVerificationMedia(booking.licenseMediaKey).then((result) => {
      if (mounted) setMedia(result);
    });
    return () => {
      mounted = false;
    };
  }, [booking.licenseMediaKey]);

  const handlePayNow = async () => {
    if (!onPayPendingBalance) return;
    setError(null);
    setIsPaying(true);
    try {
      await onPayPendingBalance(booking, payMethod);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to settle payment.');
    } finally {
      setIsPaying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="bg-white w-full max-w-2xl max-h-[90vh] rounded-xl border border-[#E4E7EC] flex flex-col overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0" aria-hidden="true" />
            <div>
              <h2 id="receipt-modal-title" className="text-base font-semibold text-[#111827]">
                Rental Receipt · <span className="font-mono">{booking.bookingCode}</span>
              </h2>
              <p className="text-xs text-[#667085]">{STATUS_LABEL[booking.status]}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111827] bg-white border border-[#E4E7EC] hover:bg-[#F7F8FA] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-[#4B5563] hover:text-[#111827] hover:bg-[#EFF2F6] rounded-md transition-colors shrink-0"
              aria-label="Close receipt"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div id="printable-receipt" className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E4E7EC]">
            <div>
              <p className="text-xl font-semibold text-[#111827]">Rideline Bike Rentals</p>
              <p className="text-xs text-[#667085] mt-0.5">
                {booking.bikeName} · {booking.bikeCategory} · {getPlanLabel(booking.planType, booking.durationDays)}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-[#667085]">Booking Reference</p>
              <p className="text-sm font-mono font-semibold text-[#111827]">{booking.bookingCode}</p>
            </div>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs text-[#667085]">Pickup</dt>
              <dd className="font-medium text-[#111827] tabular-nums">
                {formatDateTimeLabel(booking.pickupAt)}
              </dd>
              <dd className="text-xs text-[#4B5563] mt-0.5">{booking.pickupHub}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#667085]">Scheduled Return</dt>
              <dd className="font-medium text-[#111827] tabular-nums">
                {formatDateTimeLabel(booking.returnAt)}
              </dd>
              <dd className="text-xs text-[#4B5563] mt-0.5 tabular-nums">
                {booking.includedKm} km included
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#667085]">Rider</dt>
              <dd className="font-medium text-[#111827]">{booking.customerName}</dd>
              <dd className="text-xs text-[#4B5563] font-mono tabular-nums mt-0.5">
                {booking.customerPhone}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#667085]">Driving License</dt>
              <dd className="font-mono font-medium text-[#111827] tabular-nums">
                {booking.licenseNumber}
              </dd>
              <dd className="text-xs text-[#4B5563] mt-0.5 tabular-nums">
                {booking.licenseState} · Expires {booking.licenseExpiry}
              </dd>
            </div>
          </dl>

          {/* Local Verification Photos */}
          <div className="pt-4 border-t border-[#E4E7EC]">
            <h3 className="text-sm font-semibold text-[#111827]">
              Captured Verification Photos
            </h3>
            {media && (media.licenseFrontDataUrl || media.licenseBackDataUrl || media.selfieDataUrl) ? (
              <div className="mt-3 grid grid-cols-3 gap-3">
                {media.licenseFrontDataUrl && (
                  <figure>
                    <div className="aspect-[16/10] rounded-md overflow-hidden border border-[#E4E7EC] bg-[#EFF2F6]">
                      <img
                        src={media.licenseFrontDataUrl}
                        alt="Driving license front"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <figcaption className="text-[11px] text-[#667085] mt-1">License Front</figcaption>
                  </figure>
                )}
                {media.licenseBackDataUrl && (
                  <figure>
                    <div className="aspect-[16/10] rounded-md overflow-hidden border border-[#E4E7EC] bg-[#EFF2F6]">
                      <img
                        src={media.licenseBackDataUrl}
                        alt="Driving license back"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <figcaption className="text-[11px] text-[#667085] mt-1">License Back</figcaption>
                  </figure>
                )}
                {media.selfieDataUrl && (
                  <figure>
                    <div className="aspect-[16/10] rounded-md overflow-hidden border border-[#E4E7EC] bg-[#EFF2F6]">
                      <img
                        src={media.selfieDataUrl}
                        alt="Rider verification selfie"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <figcaption className="text-[11px] text-[#667085] mt-1">Rider Selfie</figcaption>
                  </figure>
                )}
              </div>
            ) : (
              <p className="mt-2 text-xs text-[#667085]">
                Verification photos were captured on the original booking device and confirmed (License Front, License Back, and Selfie). Local photo previews are only stored on that browser for privacy.
              </p>
            )}
          </div>

          {/* Itemized Payment Table */}
          <div className="pt-4 border-t border-[#E4E7EC]">
            <h3 className="text-sm font-semibold text-[#111827] mb-3">Payment Summary</h3>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-[#4B5563]">Base rental</dt>
                <dd className="font-mono text-[#111827] tabular-nums">
                  {formatMoney(booking.baseAmount, booking.currency)}
                </dd>
              </div>
              {booking.discountAmount > 0 && (
                <div className="flex justify-between">
                  <dt className="text-[#15803D]">Multi-day discount</dt>
                  <dd className="font-mono text-[#15803D] tabular-nums">
                    −{formatMoney(booking.discountAmount, booking.currency)}
                  </dd>
                </div>
              )}
              {booking.addonsAmount > 0 && (
                <div className="flex justify-between">
                  <dt className="text-[#4B5563]">
                    Add-ons ({booking.addons.join(', ')})
                  </dt>
                  <dd className="font-mono text-[#111827] tabular-nums">
                    {formatMoney(booking.addonsAmount, booking.currency)}
                  </dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-[#4B5563]">GST (18%)</dt>
                <dd className="font-mono text-[#111827] tabular-nums">
                  {formatMoney(booking.taxAmount, booking.currency)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#4B5563]">Refundable security deposit</dt>
                <dd className="font-mono text-[#111827] tabular-nums">
                  {formatMoney(booking.securityDeposit, booking.currency)}
                </dd>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#E4E7EC] font-semibold">
                <dt className="text-[#111827]">Total Amount</dt>
                <dd className="font-mono text-[#111827] tabular-nums">
                  {formatMoney(booking.totalPayable, booking.currency)}
                </dd>
              </div>
              <div className="flex justify-between text-xs">
                <dt className="text-[#4B5563]">Amount Paid ({booking.paymentReference})</dt>
                <dd className="font-mono text-[#15803D] tabular-nums">
                  {formatMoney(booking.amountPaid, booking.currency)}
                </dd>
              </div>
              <div className="flex justify-between text-xs">
                <dt className="text-[#4B5563]">Balance Payable</dt>
                <dd className="font-mono font-semibold text-[#111827] tabular-nums">
                  {formatMoney(booking.amountDue, booking.currency)}
                </dd>
              </div>
            </dl>
          </div>

          {booking.amountDue > 0 && booking.status === 'reserved' && onPayPendingBalance && (
            <div className="p-4 bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg space-y-3 print:hidden">
              <p className="text-sm font-semibold text-[#111827]">
                Settle Payable Balance Online
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {(['upi', 'card', 'netbanking'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPayMethod(m)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                      payMethod === m
                        ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'border-[#E4E7EC] bg-white text-[#4B5563]'
                    }`}
                  >
                    {m.toUpperCase()}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => void handlePayNow()}
                  disabled={isPaying}
                  className="ml-auto px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  {isPaying
                    ? 'Processing…'
                    : `Pay ${formatMoney(booking.amountDue, booking.currency)}`}
                </button>
              </div>
              {error && <p className="text-xs text-[#B91C1C]">{error}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
