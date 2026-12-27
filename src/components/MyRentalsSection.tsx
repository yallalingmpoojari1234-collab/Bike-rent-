import { useState } from 'react';
import { Receipt, CalendarClock } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { BookingRecord, BookingStatus } from '../types/rental';
import { formatDateTimeLabel, formatMoney, getPlanLabel } from '../lib/pricing';

interface MyRentalsSectionProps {
  user: User | null;
  authReady: boolean;
  bookings: BookingRecord[];
  isLoading: boolean;
  error: string | null;
  onSignIn: () => void;
  onOpenReceipt: (booking: BookingRecord) => void;
  onStartRide: (booking: BookingRecord) => Promise<void>;
  onCompleteRide: (booking: BookingRecord) => Promise<void>;
  onCancelBooking: (booking: BookingRecord) => Promise<void>;
}

const STATUS_META: Record<BookingStatus, { label: string; colorClass: string }> = {
  reserved: { label: 'Reserved · Due at Pickup', colorClass: 'text-[#B45309]' },
  confirmed: { label: 'Confirmed · Paid', colorClass: 'text-[#15803D]' },
  active: { label: 'Active Ride', colorClass: 'text-[#1D4ED8]' },
  completed: { label: 'Completed', colorClass: 'text-[#4B5563]' },
  cancelled: { label: 'Cancelled', colorClass: 'text-[#B91C1C]' },
};

export function MyRentalsSection({
  user,
  authReady,
  bookings,
  isLoading,
  error,
  onSignIn,
  onOpenReceipt,
  onStartRide,
  onCompleteRide,
  onCancelBooking,
}: MyRentalsSectionProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered =
    statusFilter === 'all'
      ? bookings
      : bookings.filter((b) => b.status === statusFilter);

  const runAction = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section id="my-rentals" className="py-16 md:py-20 border-t border-[#E4E7EC]">
      <div className="max-w-[1200px] mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl md:text-3xl font-semibold text-[#111827] tracking-tight">
              My Rentals & Receipts
            </h2>
            <p className="mt-2 text-sm md:text-base text-[#4B5563]">
              Track upcoming reservations, settle pay-at-pickup balances, view verification receipts, and manage active rides.
            </p>
          </div>

          {user && bookings.length > 0 && (
            <div className="flex items-center gap-1 p-1 bg-[#EFF2F6] rounded-lg overflow-x-auto max-w-full">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'reserved', label: 'Due' },
                  { id: 'confirmed', label: 'Confirmed' },
                  { id: 'active', label: 'Active' },
                  { id: 'completed', label: 'Completed' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === tab.id
                      ? 'bg-white text-[#111827] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {!authReady ? (
          <div className="mt-8 bg-white border border-[#E4E7EC] rounded-lg p-8 text-sm text-[#667085]">
            Checking account session…
          </div>
        ) : !user ? (
          <div className="mt-8 bg-white border border-[#E4E7EC] rounded-lg p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CalendarClock className="w-5 h-5 text-[#4B5563] mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <h3 className="text-base font-semibold text-[#111827]">
                  Sign in to view your saved bookings
                </h3>
                <p className="text-sm text-[#4B5563] mt-1">
                  Your booking history, driving license verification status, and payable receipts are kept private to your Google account.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              className="px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Sign in with Google
            </button>
          </div>
        ) : error ? (
          <div className="mt-8 bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-6 text-sm text-[#B91C1C]">
            {error}
          </div>
        ) : isLoading ? (
          <div className="mt-8 bg-white border border-[#E4E7EC] rounded-lg p-8 text-sm text-[#667085]">
            Loading your bookings…
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-8 bg-white border border-[#E4E7EC] rounded-lg p-8">
            <p className="text-base font-semibold text-[#111827]">No bookings here yet</p>
            <p className="text-sm text-[#4B5563] mt-1">
              {statusFilter === 'all'
                ? 'Choose a bike above and complete license & selfie verification to create your first reservation.'
                : 'No bookings match the selected status filter.'}
            </p>
          </div>
        ) : (
          <div className="mt-8 bg-white border border-[#E4E7EC] rounded-lg divide-y divide-[#E4E7EC]">
            {filtered.map((booking) => {
              const meta = STATUS_META[booking.status];
              const isBusy = busyId === booking.id;
              return (
                <div
                  key={booking.id}
                  className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className="font-mono font-medium text-[#111827]">
                        {booking.bookingCode}
                      </span>
                      <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                      <span className={`font-medium ${meta.colorClass}`}>{meta.label}</span>
                      <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                      <span className="text-[#667085]">
                        License & Selfie Verified
                      </span>
                    </div>

                    <h3 className="text-base font-semibold text-[#111827]">
                      {booking.bikeName}{' '}
                      <span className="font-normal text-[#667085]">
                        — {getPlanLabel(booking.planType, booking.durationDays)}
                      </span>
                    </h3>

                    <p className="text-sm text-[#4B5563] tabular-nums">
                      {formatDateTimeLabel(booking.pickupAt)} → {formatDateTimeLabel(booking.returnAt)} · {booking.pickupHub}
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 lg:shrink-0">
                    <div className="sm:text-right">
                      <p className="text-xs text-[#667085]">
                        {booking.amountDue > 0 ? 'Balance Payable' : 'Total Paid'}
                      </p>
                      <p className="text-lg font-mono font-semibold text-[#111827] tabular-nums">
                        {formatMoney(
                          booking.amountDue > 0 ? booking.amountDue : booking.amountPaid,
                          booking.currency,
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(booking)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#111827] bg-white border border-[#E4E7EC] hover:bg-[#F7F8FA] rounded-md transition-colors whitespace-nowrap shrink-0"
                      >
                        <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                        {booking.amountDue > 0 && booking.status === 'reserved'
                          ? 'Pay / Receipt'
                          : 'Receipt'}
                      </button>

                      {booking.status === 'confirmed' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void runAction(booking.id, () => onStartRide(booking))}
                          className="px-3 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
                        >
                          Start Ride
                        </button>
                      )}

                      {booking.status === 'active' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void runAction(booking.id, () => onCompleteRide(booking))}
                          className="px-3 py-2 text-xs font-medium text-white bg-[#111827] hover:bg-[#1F2937] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
                        >
                          Complete Return
                        </button>
                      )}

                      {(booking.status === 'reserved' || booking.status === 'confirmed') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void runAction(booking.id, () => onCancelBooking(booking))}
                          className="px-3 py-2 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
