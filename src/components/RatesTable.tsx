import type { Bike, Currency, PlanType } from '../types/rental';
import {
  calculatePriceBreakdown,
  convertFromInr,
  formatMoney,
} from '../lib/pricing';

interface RatesTableProps {
  bikes: Bike[];
  currency: Currency;
  onCurrencyChange: (next: Currency) => void;
  onSelectPlanAndBike: (bike: Bike, plan: PlanType, multiDays?: number) => void;
}

export function RatesTable({
  bikes,
  currency,
  onCurrencyChange,
  onSelectPlanAndBike,
}: RatesTableProps) {
  return (
    <section id="rates" className="py-16 md:py-20 border-t border-[#E4E7EC]">
      <div className="max-w-[1200px] mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl md:text-3xl font-semibold text-[#111827] tracking-tight text-balance">
              Transparent Rates by Duration
            </h2>
            <p className="mt-2 text-sm md:text-base text-[#4B5563] max-w-2xl">
              Compare 6-hour, 12-hour, daily, and multi-day rates across the entire fleet. Taxes (18% GST) and refundable security deposits are itemized before payment.
            </p>
          </div>

          <div
            className="inline-flex items-center p-1 bg-[#EFF2F6] rounded-lg self-start md:self-auto"
            role="group"
            aria-label="Currency selector"
          >
            <button
              type="button"
              onClick={() => onCurrencyChange('INR')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                currency === 'INR'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              INR (₹)
            </button>
            <button
              type="button"
              onClick={() => onCurrencyChange('USD')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                currency === 'USD'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              USD ($)
            </button>
          </div>
        </div>

        <div className="mt-8 bg-white border border-[#E4E7EC] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-[#E4E7EC] bg-[#F7F8FA]">
                  <th className="py-3.5 px-5 text-xs font-semibold text-[#4B5563]">Bike Model</th>
                  <th className="py-3.5 px-4 text-xs font-semibold text-[#4B5563] text-right">6 Hours</th>
                  <th className="py-3.5 px-4 text-xs font-semibold text-[#4B5563] text-right">12 Hours</th>
                  <th className="py-3.5 px-4 text-xs font-semibold text-[#4B5563] text-right">1 Day (24h)</th>
                  <th className="py-3.5 px-4 text-xs font-semibold text-[#4B5563] text-right">3 Days (10% off)</th>
                  <th className="py-3.5 px-4 text-xs font-semibold text-[#4B5563] text-right">7 Days (18% off)</th>
                  <th className="py-3.5 px-4 text-xs font-semibold text-[#4B5563] text-right">Deposit</th>
                  <th className="py-3.5 px-5 text-xs font-semibold text-[#4B5563] text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {bikes.map((bike) => {
                  const r6 = calculatePriceBreakdown(bike, '6h', 0, [], currency);
                  const r12 = calculatePriceBreakdown(bike, '12h', 0, [], currency);
                  const r24 = calculatePriceBreakdown(bike, '24h', 0, [], currency);
                  const r3d = calculatePriceBreakdown(bike, 'multi_day', 3, [], currency);
                  const r7d = calculatePriceBreakdown(bike, 'multi_day', 7, [], currency);
                  const extraKm =
                    currency === 'INR'
                      ? `${formatMoney(bike.rates.inrExtraKm, 'INR')}/km`
                      : `$${(bike.rates.inrExtraKm / 84).toFixed(2)}/km`;

                  return (
                    <tr key={bike.id} className="hover:bg-[#F7F8FA]/70 transition-colors">
                      <td className="py-4 px-5">
                        <p className="text-sm font-semibold text-[#111827]">{bike.name}</p>
                        <p className="text-xs text-[#667085] mt-0.5 tabular-nums">
                          {bike.category} · {bike.transmission} · Extra {extraKm}
                        </p>
                      </td>
                      <td className="py-4 px-4 text-right">
                        <p className="text-sm font-mono font-medium text-[#111827] tabular-nums">
                          {formatMoney(r6.baseAmount, currency)}
                        </p>
                        <p className="text-xs text-[#667085] tabular-nums">{r6.includedKm} km</p>
                      </td>
                      <td className="py-4 px-4 text-right">
                        <p className="text-sm font-mono font-medium text-[#111827] tabular-nums">
                          {formatMoney(r12.baseAmount, currency)}
                        </p>
                        <p className="text-xs text-[#667085] tabular-nums">{r12.includedKm} km</p>
                      </td>
                      <td className="py-4 px-4 text-right">
                        <p className="text-sm font-mono font-medium text-[#111827] tabular-nums">
                          {formatMoney(r24.baseAmount, currency)}
                        </p>
                        <p className="text-xs text-[#667085] tabular-nums">{r24.includedKm} km</p>
                      </td>
                      <td className="py-4 px-4 text-right">
                        <p className="text-sm font-mono font-medium text-[#111827] tabular-nums">
                          {formatMoney(r3d.baseAmount - r3d.discountAmount, currency)}
                        </p>
                        <p className="text-xs text-[#667085] tabular-nums">{r3d.includedKm} km</p>
                      </td>
                      <td className="py-4 px-4 text-right">
                        <p className="text-sm font-mono font-medium text-[#111827] tabular-nums">
                          {formatMoney(r7d.baseAmount - r7d.discountAmount, currency)}
                        </p>
                        <p className="text-xs text-[#667085] tabular-nums">{r7d.includedKm} km</p>
                      </td>
                      <td className="py-4 px-4 text-right text-sm font-mono text-[#4B5563] tabular-nums">
                        {formatMoney(convertFromInr(bike.rates.inrDeposit, currency), currency)}
                      </td>
                      <td className="py-4 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectPlanAndBike(bike, '12h')}
                          className="text-sm font-medium text-[#1D4ED8] hover:text-[#1E40AF] hover:underline whitespace-nowrap shrink-0"
                        >
                          Select
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        <p className="mt-3 text-xs text-[#667085]">
          Security deposits are fully refundable after standard return inspection. Fuel is provided tank-to-tank; electric models ship at 95–100% charge.
        </p>
      </div>
    </section>
  );
}
