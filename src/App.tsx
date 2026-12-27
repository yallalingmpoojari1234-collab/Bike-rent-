import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Bike as BikeIcon, LogOut, Menu, X } from 'lucide-react';
import { BIKES, HERO_IMAGE_URL } from './data/fleet';
import type {
  Bike,
  BikeCategory,
  BookingRecord,
  Currency,
  PaymentMethod,
  PlanType,
} from './types/rental';
import {
  auth,
  cancelBooking,
  fetchUserBookings,
  payBookingBalance,
  signInWithGoogle,
  signOutUser,
  updateBookingLifecycleStatus,
  updatePreferredCurrency,
} from './lib/firebase';
import { convertFromInr, formatMoney, getMultiDayDiscountRate } from './lib/pricing';
import { BikeCard } from './components/BikeCard';
import { RatesTable } from './components/RatesTable';
import { BookingModal } from './components/BookingModal';
import { MyRentalsSection } from './components/MyRentalsSection';
import { ReceiptModal } from './components/ReceiptModal';

const CATEGORY_FILTERS: ('All' | BikeCategory)[] = [
  'All',
  'Scooter',
  'Electric',
  'Cruiser',
  'Touring',
  'Sport',
];

const PLAN_TABS: { id: PlanType; label: string }[] = [
  { id: '6h', label: '6 Hours' },
  { id: '12h', label: '12 Hours' },
  { id: '24h', label: '1 Day (24h)' },
  { id: 'multi_day', label: 'Multi-Day' },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroImageFailed, setHeroImageFailed] = useState(false);

  const [currency, setCurrency] = useState<Currency>('INR');
  const [categoryFilter, setCategoryFilter] = useState<'All' | BikeCategory>('All');
  const [selectedPlan, setSelectedPlan] = useState<PlanType>('12h');
  const [multiDays, setMultiDays] = useState<number>(3);

  const [bookingBike, setBookingBike] = useState<Bike | null>(null);
  const [bookingInitialPlan, setBookingInitialPlan] = useState<PlanType>('12h');
  const [bookingInitialMultiDays, setBookingInitialMultiDays] = useState<number>(3);

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsError, setBookingsError] = useState<string | null>(null);
  const [receiptBooking, setReceiptBooking] = useState<BookingRecord | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setBookings([]);
      setBookingsError(null);
      return;
    }

    let cancelled = false;
    setBookingsLoading(true);
    setBookingsError(null);

    void fetchUserBookings(user.uid)
      .then((list) => {
        if (!cancelled) {
          setBookings(list);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setBookingsError(
            err instanceof Error ? err.message : 'Unable to load your bookings.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setBookingsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const filteredBikes = useMemo(() => {
    if (categoryFilter === 'All') return BIKES;
    return BIKES.filter((bike) => bike.category === categoryFilter);
  }, [categoryFilter]);

  const handleSignIn = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const signedIn = await signInWithGoogle();
      setUser(signedIn);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not sign in.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOutUser();
      setUser(null);
      setBookings([]);
      setReceiptBooking(null);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCurrencyChange = (next: Currency) => {
    setCurrency(next);
    if (user) {
      void updatePreferredCurrency(
        user.uid,
        user.displayName || user.email?.split('@')[0] || 'Rider',
        next,
      ).catch(() => {
        // Non-blocking UI preference sync
      });
    }
  };

  const openBooking = (bike: Bike, plan: PlanType = selectedPlan, days: number = multiDays) => {
    setBookingBike(bike);
    setBookingInitialPlan(plan);
    setBookingInitialMultiDays(days);
  };

  const handleBookingCreated = (created: BookingRecord) => {
    setBookings((prev) => [created, ...prev]);
    setBookingBike(null);
    setReceiptBooking(created);
  };

  const handlePayPendingBalance = async (
    booking: BookingRecord,
    method: Exclude<PaymentMethod, 'pay_at_pickup'>,
  ) => {
    if (!user) return;
    const reference = `${method.toUpperCase()}-${booking.bookingCode}`;
    await payBookingBalance(user.uid, booking, method, reference);
    const updated: BookingRecord = {
      ...booking,
      status: 'confirmed',
      paymentStatus: 'paid',
      paymentMethod: method,
      paymentReference: reference,
      amountPaid: booking.totalPayable,
      amountDue: 0,
    };
    setBookings((prev) => prev.map((b) => (b.id === booking.id ? updated : b)));
    setReceiptBooking(updated);
  };

  const handleStartRide = async (booking: BookingRecord) => {
    if (!user) return;
    await updateBookingLifecycleStatus(user.uid, booking.id, 'active');
    setBookings((prev) =>
      prev.map((b) => (b.id === booking.id ? { ...b, status: 'active' } : b)),
    );
  };

  const handleCompleteRide = async (booking: BookingRecord) => {
    if (!user) return;
    await updateBookingLifecycleStatus(user.uid, booking.id, 'completed');
    setBookings((prev) =>
      prev.map((b) => (b.id === booking.id ? { ...b, status: 'completed' } : b)),
    );
  };

  const handleCancelBooking = async (booking: BookingRecord) => {
    if (!user) return;
    await cancelBooking(user.uid, booking);
    const nextPaymentStatus = booking.paymentStatus === 'paid' ? 'refunded' : 'pending_pickup';
    setBookings((prev) =>
      prev.map((b) =>
        b.id === booking.id
          ? { ...b, status: 'cancelled', paymentStatus: nextPaymentStatus }
          : b,
      ),
    );
  };

  const min6h = convertFromInr(249, currency);
  const min12h = convertFromInr(399, currency);
  const min24h = convertFromInr(599, currency);
  const multiDiscountPct = Math.round(getMultiDayDiscountRate(multiDays) * 100);

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#111827] flex flex-col">
      {/* Top Bar Contract: exactly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E4E7EC]">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0 font-[family-name:var(--font-display)]"
          >
            Rideline
          </a>

          {/* Zone 2: 4 concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4B5563]">
            <a href="#fleet" className="hover:text-[#111827] transition-colors whitespace-nowrap shrink-0">
              Fleet
            </a>
            <a href="#rates" className="hover:text-[#111827] transition-colors whitespace-nowrap shrink-0">
              Rates
            </a>
            <a href="#my-rentals" className="hover:text-[#111827] transition-colors whitespace-nowrap shrink-0">
              My Rentals
            </a>
            <a href="#how-it-works" className="hover:text-[#111827] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={authBusy}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#111827] bg-white border border-[#E4E7EC] hover:bg-[#F7F8FA] rounded-lg transition-colors whitespace-nowrap shrink-0 max-w-[180px]"
                title={`Signed in as ${user.email || user.displayName}`}
              >
                <span className="truncate">{user.displayName?.split(' ')[0] || 'Account'}</span>
                <LogOut className="w-3.5 h-3.5 shrink-0 text-[#667085]" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                disabled={authBusy}
                className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {authBusy ? 'Signing in…' : 'Sign In'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="md:hidden p-2 text-[#4B5563] hover:text-[#111827] rounded-md"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav className="md:hidden border-t border-[#E4E7EC] bg-white px-6 py-3 flex flex-col gap-2 text-sm font-medium text-[#4B5563]">
            <a href="#fleet" onClick={() => setMobileMenuOpen(false)} className="py-2 hover:text-[#111827]">
              Fleet
            </a>
            <a href="#rates" onClick={() => setMobileMenuOpen(false)} className="py-2 hover:text-[#111827]">
              Rates
            </a>
            <a href="#my-rentals" onClick={() => setMobileMenuOpen(false)} className="py-2 hover:text-[#111827]">
              My Rentals
            </a>
            <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)} className="py-2 hover:text-[#111827]">
              How It Works
            </a>
          </nav>
        )}
      </header>

      {authError && (
        <div className="max-w-[1200px] mx-auto w-full px-6 pt-4">
          <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-sm px-4 py-2.5 rounded-lg flex items-center justify-between gap-4">
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="text-xs font-medium underline whitespace-nowrap shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="py-10 md:py-16">
          <div className="max-w-[1200px] mx-auto px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
              <div className="lg:col-span-5 flex flex-col justify-between py-2">
                <div>
                  <p className="text-xs font-medium text-[#667085]">
                    Self-Drive Two-Wheelers · Instant Pickup
                  </p>
                  <h1 className="mt-3 text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.08] font-semibold tracking-tight text-[#111827] text-balance">
                    Rent by the hour, half-day, or full day.
                  </h1>
                  <p className="mt-4 text-base text-[#4B5563] leading-relaxed max-w-[52ch]">
                    Pick a scooter, electric commuter, cruiser, or touring motorcycle. Capture your driving license and selfie right here, review the exact payable amount, and pay online or at the pickup counter.
                  </p>

                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <a
                      href="#fleet"
                      className="px-5 py-3 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      Browse Fleet
                    </a>
                    <a
                      href="#rates"
                      className="px-5 py-3 text-sm font-medium text-[#111827] bg-white border border-[#E4E7EC] hover:bg-[#EFF2F6] rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      Compare Rates
                    </a>
                  </div>
                </div>

                <p className="mt-8 pt-6 border-t border-[#E4E7EC] text-xs text-[#667085] leading-relaxed">
                  Five city pickup hubs · One ISI helmet included · Refundable deposit returned after standard check.
                </p>
              </div>

              <div className="lg:col-span-7">
                <div className="h-full min-h-[280px] sm:min-h-[380px] lg:min-h-[420px] rounded-xl overflow-hidden border border-[#E4E7EC] bg-[#EFF2F6] relative">
                  {heroImageFailed ? (
                    <div className="w-full h-full flex flex-col items-center justify-center p-10 text-center bg-gradient-to-br from-[#EFF2F6] to-[#CBD5E1]">
                      <BikeIcon className="w-12 h-12 text-[#4B5563]" aria-hidden="true" />
                      <p className="mt-3 text-lg font-semibold text-[#111827]">Rideline Garage</p>
                    </div>
                  ) : (
                    <img
                      src={HERO_IMAGE_URL}
                      alt="Rideline boutique motorcycle rental garage with three motorcycles parked at golden hour"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImageFailed(true)}
                      className="w-full h-full lg:h-full object-cover"
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Full-width 4-column duration summary strip */}
            <div className="mt-8 bg-white border border-[#E4E7EC] rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC]">
              {[
                {
                  id: '6h' as PlanType,
                  title: '6 Hours',
                  value: `From ${formatMoney(min6h, currency)}`,
                  sub: '50–90 km included',
                },
                {
                  id: '12h' as PlanType,
                  title: '12 Hours',
                  value: `From ${formatMoney(min12h, currency)}`,
                  sub: '85–170 km included',
                },
                {
                  id: '24h' as PlanType,
                  title: '1 Day (24h)',
                  value: `From ${formatMoney(min24h, currency)}`,
                  sub: '110–280 km included',
                },
                {
                  id: 'multi_day' as PlanType,
                  title: 'Multi-Day (2–14d)',
                  value: 'Up to 18% off',
                  sub: '10% at 3+ days · 18% at 7+',
                },
              ].map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => {
                    setSelectedPlan(tier.id);
                    document.getElementById('fleet')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="text-left p-5 hover:bg-[#F7F8FA] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1D4ED8]"
                >
                  <p className="text-xs font-medium text-[#667085]">{tier.title}</p>
                  <p className="mt-1 text-lg font-semibold font-mono text-[#111827] tabular-nums">
                    {tier.value}
                  </p>
                  <p className="mt-0.5 text-xs text-[#4B5563]">{tier.sub}</p>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Fleet & Duration Selector */}
        <section id="fleet" className="py-16 md:py-20 border-t border-[#E4E7EC]">
          <div className="max-w-[1200px] mx-auto px-6">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div>
                <h2 className="text-2xl md:text-3xl font-semibold text-[#111827] tracking-tight">
                  Available Bikes
                </h2>
                <p className="mt-2 text-sm md:text-base text-[#4B5563]">
                  Switch rental duration to preview live pricing, included kilometers, and security deposit for every model.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div
                  className="inline-flex items-center p-1 bg-[#EFF2F6] rounded-lg overflow-x-auto max-w-full"
                  role="tablist"
                  aria-label="Rental duration plan"
                >
                  {PLAN_TABS.map((tab) => {
                    const active = selectedPlan === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSelectedPlan(tab.id)}
                        className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-white text-[#111827] shadow-xs'
                            : 'text-[#4B5563] hover:text-[#111827]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {selectedPlan === 'multi_day' && (
                  <div className="inline-flex items-center border border-[#E4E7EC] rounded-lg bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setMultiDays((d) => Math.max(2, d - 1))}
                      className="px-3 py-1.5 text-sm font-medium text-[#111827] hover:bg-[#F7F8FA]"
                      aria-label="Decrease rental days"
                    >
                      −
                    </button>
                    <span className="px-3 py-1.5 text-xs font-mono font-semibold text-[#111827] tabular-nums border-x border-[#E4E7EC] whitespace-nowrap">
                      {multiDays} days{multiDiscountPct > 0 ? ` · -${multiDiscountPct}%` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMultiDays((d) => Math.min(14, d + 1))}
                      className="px-3 py-1.5 text-sm font-medium text-[#111827] hover:bg-[#F7F8FA]"
                      aria-label="Increase rental days"
                    >
                      +
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Category filter bar */}
            <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-1">
              {CATEGORY_FILTERS.map((cat) => {
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#111827] text-white border-[#111827]'
                        : 'bg-white text-[#4B5563] border-[#E4E7EC] hover:text-[#111827] hover:border-[#CBD5E1]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* 3-Column Uniform Grid */}
            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
              {filteredBikes.map((bike) => (
                <BikeCard
                  key={bike.id}
                  bike={bike}
                  selectedPlan={selectedPlan}
                  multiDays={multiDays}
                  currency={currency}
                  onBook={(b) => openBooking(b)}
                />
              ))}

              {/* Balanced Typographic & Inline SVG Editorial Guide Card */}
              {categoryFilter === 'All' && (
                <article className="flex flex-col bg-[#111827] text-white border border-[#111827] rounded-lg p-6 justify-between">
                  <div>
                    <svg
                      viewBox="0 0 240 120"
                      className="w-full h-28 rounded-md bg-[#1F2937]/70 border border-white/10 p-3"
                      aria-hidden="true"
                    >
                      <line x1="20" y1="92" x2="220" y2="92" stroke="#475569" strokeWidth="1" />
                      <rect x="28" y="64" width="32" height="28" rx="3" fill="#3B82F6" />
                      <rect x="78" y="48" width="32" height="44" rx="3" fill="#60A5FA" />
                      <rect x="128" y="34" width="32" height="58" rx="3" fill="#93C5FD" />
                      <rect x="178" y="20" width="32" height="72" rx="3" fill="#F8FAFC" />
                      <text x="44" y="108" textAnchor="middle" fill="#CBD5E1" fontSize="10" fontFamily="JetBrains Mono, monospace">6H</text>
                      <text x="94" y="108" textAnchor="middle" fill="#CBD5E1" fontSize="10" fontFamily="JetBrains Mono, monospace">12H</text>
                      <text x="144" y="108" textAnchor="middle" fill="#CBD5E1" fontSize="10" fontFamily="JetBrains Mono, monospace">24H</text>
                      <text x="194" y="108" textAnchor="middle" fill="#CBD5E1" fontSize="10" fontFamily="JetBrains Mono, monospace">7D+</text>
                    </svg>

                    <p className="mt-5 text-xs text-[#93C5FD]">Flexible Multi-Day Pricing</p>
                    <h3 className="mt-1.5 text-xl font-semibold tracking-tight">
                      Planning a 3-day weekend or week-long coastal ride?
                    </h3>
                    <p className="mt-2 text-sm text-[#CBD5E1] leading-relaxed">
                      Every 3–6 day booking automatically saves 10%. Book 7 to 14 days for 18% off base rental with cumulative kilometer allowance.
                    </p>
                  </div>

                  <div className="mt-6 pt-5 border-t border-white/15 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs text-[#94A3B8]">Weekend Example</p>
                      <p className="text-sm font-mono font-semibold text-white tabular-nums">
                        3 Days · {formatMoney(convertFromInr(2022, currency), currency)}+
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlan('multi_day');
                        setMultiDays(3);
                        document.getElementById('rates')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="px-4 py-2 text-xs font-medium text-[#111827] bg-white hover:bg-[#EFF2F6] rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      View Rate Card
                    </button>
                  </div>
                </article>
              )}
            </div>
          </div>
        </section>

        {/* Full Rates Comparison Matrix */}
        <RatesTable
          bikes={BIKES}
          currency={currency}
          onCurrencyChange={handleCurrencyChange}
          onSelectPlanAndBike={(bike, plan, days) => openBooking(bike, plan, days || multiDays)}
        />

        {/* Persisted Bookings Dashboard */}
        <MyRentalsSection
          user={user}
          authReady={authReady}
          bookings={bookings}
          isLoading={bookingsLoading}
          error={bookingsError}
          onSignIn={() => void handleSignIn()}
          onOpenReceipt={(booking) => setReceiptBooking(booking)}
          onStartRide={handleStartRide}
          onCompleteRide={handleCompleteRide}
          onCancelBooking={handleCancelBooking}
        />

        {/* How It Works */}
        <section id="how-it-works" className="py-16 md:py-20 border-t border-[#E4E7EC]">
          <div className="max-w-[1200px] mx-auto px-6">
            <h2 className="text-2xl md:text-3xl font-semibold text-[#111827] tracking-tight">
              How Pickup Verification Works
            </h2>
            <p className="mt-2 text-sm md:text-base text-[#4B5563] max-w-2xl">
              Complete license and selfie capture before reaching the garage so handover takes under two minutes.
            </p>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
              {[
                {
                  step: '01. Select Bike & Duration',
                  body: 'Pick any scooter, EV, cruiser, or tourer for 6 hours, 12 hours, 1 day, or up to 14 days with exact return time calculated upfront.',
                },
                {
                  step: '02. Capture Driving License',
                  body: 'Enter license details and photograph the front and back with your camera or upload clear copies. Bring the original card at pickup.',
                },
                {
                  step: '03. Take Live Selfie',
                  body: 'Use the guided front-camera oval frame to confirm you match the driving license holder. Photos stay locally on your device.',
                },
                {
                  step: '04. Pay Online or at Pickup',
                  body: 'Review base rate, multi-day discount, GST, and refundable security deposit. Settle online or reserve now and pay at the counter.',
                },
              ].map((item) => (
                <div key={item.step} className="pt-4 border-t border-[#CBD5E1]">
                  <h3 className="text-base font-semibold text-[#111827]">{item.step}</h3>
                  <p className="mt-2 text-sm text-[#4B5563] leading-relaxed">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-white border-t border-[#E4E7EC] py-10">
        <div className="max-w-[1200px] mx-auto px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm text-[#667085]">
          <p>
            <span className="font-semibold text-[#111827]">Rideline</span> · Bike rentals across 6h, 12h, daily, and multi-day plans.
          </p>
          <div className="flex items-center gap-6">
            <a href="#fleet" className="hover:text-[#111827] transition-colors">Fleet</a>
            <a href="#rates" className="hover:text-[#111827] transition-colors">Rates</a>
            <a href="#my-rentals" className="hover:text-[#111827] transition-colors">My Rentals</a>
          </div>
        </div>
      </footer>

      {bookingBike && (
        <BookingModal
          bike={bookingBike}
          initialPlan={bookingInitialPlan}
          initialMultiDays={bookingInitialMultiDays}
          currency={currency}
          user={user}
          onClose={() => setBookingBike(null)}
          onBookingCreated={handleBookingCreated}
          onUserSignedIn={(signedIn) => setUser(signedIn)}
        />
      )}

      {receiptBooking && (
        <ReceiptModal
          booking={receiptBooking}
          onClose={() => setReceiptBooking(null)}
          onPayPendingBalance={handlePayPendingBalance}
        />
      )}
    </div>
  );
}
