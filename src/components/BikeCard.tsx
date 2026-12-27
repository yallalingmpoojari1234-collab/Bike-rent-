import { useState } from 'react';
import { Bike as BikeIcon } from 'lucide-react';
import type { Bike, Currency, PlanType } from '../types/rental';
import {
  calculatePriceBreakdown,
  formatMoney,
  getPlanLabel,
} from '../lib/pricing';

interface BikeCardProps {
  bike: Bike;
  selectedPlan: PlanType;
  multiDays: number;
  currency: Currency;
  onBook: (bike: Bike) => void;
}

export function BikeCard({
  bike,
  selectedPlan,
  multiDays,
  currency,
  onBook,
}: BikeCardProps) {
  const [imageFailed, setImageFailed] = useState(false);

  const preview = calculatePriceBreakdown(bike, selectedPlan, multiDays, [], currency);
  const planTitle = getPlanLabel(selectedPlan, multiDays);
  const rentSubtotal = preview.baseAmount - preview.discountAmount;

  return (
    <article className="group flex flex-col bg-white border border-[#E4E7EC] rounded-lg overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#CBD5E1]">
      <div className="aspect-[4/3] w-full bg-[#EFF2F6] overflow-hidden relative">
        {imageFailed ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#EFF2F6] to-[#E2E8F0]">
            <BikeIcon className="w-10 h-10 text-[#667085]" aria-hidden="true" />
            <span className="mt-2 text-sm font-semibold text-[#111827]">{bike.name}</span>
          </div>
        ) : (
          <img
            src={bike.imageUrl}
            alt={bike.imageAlt}
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        )}
      </div>

      <div className="flex flex-col flex-1 p-5">
        <div className="flex items-center gap-1.5 text-xs text-[#667085]">
          <span>{bike.category}</span>
          <span aria-hidden="true">·</span>
          <span>{bike.transmission}</span>
          <span aria-hidden="true">·</span>
          <span>{bike.engineLabel}</span>
        </div>

        <h3 className="mt-1.5 text-lg font-semibold text-[#111827] tracking-tight">
          {bike.name}
        </h3>

        <p className="mt-1.5 text-sm text-[#4B5563] leading-relaxed flex-1">
          {bike.tagline}
        </p>

        <div className="mt-4 pt-4 border-t border-[#E4E7EC] flex items-end justify-between gap-4">
          <div>
            <p className="text-xs text-[#667085]">
              {planTitle}
              {preview.discountRate > 0 ? ` · ${Math.round(preview.discountRate * 100)}% off` : ''}
            </p>
            <p className="mt-0.5 text-xl font-semibold font-mono text-[#111827] tabular-nums">
              {formatMoney(rentSubtotal, currency)}
            </p>
            <p className="mt-0.5 text-xs text-[#667085] tabular-nums">
              {preview.includedKm} km included · {formatMoney(preview.securityDeposit, currency)} deposit
            </p>
          </div>

          <button
            type="button"
            onClick={() => onBook(bike)}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
          >
            Book Bike
          </button>
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-[#667085]">
          <span>{bike.fuelOrBattery}</span>
          <span>{bike.availableUnits} ready</span>
        </div>
      </div>
    </article>
  );
}
