'use client';

import { useEffect, useRef } from 'react';

import {
  formatComplaintWindow,
  formatShortMillion,
  formatToman,
  PLATFORM_LABEL,
  toFaDigits,
} from '@/lib/format-fa';
import type { RankedVilla } from '@/lib/types';

interface VillaDossierDrawerProps {
  villa: RankedVilla | null;
  nights: number;
  guests: number;
  onClose: () => void;
}

const PILLARS: ReadonlyArray<{ key: string; title: string }> = [
  { key: 'pool_temp', title: 'استخر آبگرم و تصفیه' },
  { key: 'road_asphalt', title: 'مسیر و آسفالت (OSM + نظرات)' },
  { key: 'power_water_stability', title: 'ثبات برق و آب' },
  { key: 'mobile_signal_4g', title: 'آنتن‌دهی ۴G و اینترنت' },
];

export function VillaDossierDrawer({ villa, nights, guests, onClose }: VillaDossierDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (villa && !dlg.open) {
      dlg.showModal();
    } else if (!villa && dlg.open) {
      dlg.close();
    }
  }, [villa]);

  return (
    <dialog
      ref={dialogRef}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      aria-label="پرونده مقایسه چندپلتفرمی ویلا"
      className="m-0 ms-auto h-full max-h-none w-full max-w-2xl bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border-0 border-s border-[var(--t-border-default)] p-0 backdrop:bg-black/45 overflow-y-auto"
    >
      {villa && (
        <div className="p-5 sm:p-7 space-y-6">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--t-border-divider)]">
            <div>
              <div className="text-xs text-[var(--t-text-sec)] tabular-fa">
                {villa.microLocation} (فاصله تا آزادراه: {toFaDigits(villa.distanceToFreewayM)} متر)
              </div>
              <h2 className="text-xl font-bold m-0 mt-1">{villa.canonicalTitle}</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer px-3 py-1.5 rounded-lg border border-[var(--t-border-default)] text-xs font-medium"
            >
              بستن
            </button>
          </div>

          <section className="space-y-2.5">
            <h3 className="text-base font-bold m-0 tabular-fa">
              نردبان مقایسه {toFaDigits(villa.evaluatedOffers.length)} پلتفرم ({toFaDigits(nights)}{' '}
              شب، {toFaDigits(guests)} مهمان)
            </h3>

            <div className="overflow-x-auto border border-[var(--t-border-default)] rounded-lg">
              <table className="w-full text-xs text-start border-collapse tabular-fa">
                <thead className="bg-[var(--t-bg-bright)] border-b border-[var(--t-border-default)] text-[var(--t-text-sec)]">
                  <tr>
                    <th className="py-2.5 px-3 text-start font-medium">پلتفرم</th>
                    <th className="py-2.5 px-3 text-start font-medium">اقامت و نفر اضافه</th>
                    <th className="py-2.5 px-3 text-start font-medium">کارمزد مهمان</th>
                    <th className="py-2.5 px-3 text-start font-medium">مهلت شکایت</th>
                    <th className="py-2.5 px-3 text-end font-medium">جمع کل نهایی</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--t-border-divider)]">
                  {villa.evaluatedOffers.map((o, idx) => {
                    const isBest = idx === 0 && o.isAvailableForQuery;
                    return (
                      <tr
                        key={o.platformOfferId}
                        className={isBest ? 'bg-[var(--t-status-positive-bg)]/45' : ''}
                      >
                        <td className="py-3 px-3">
                          <a
                            href={o.url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-bold text-[var(--t-text-link)] hover:underline"
                          >
                            {PLATFORM_LABEL[o.platform]}
                          </a>
                          <div className="text-[11px] text-[var(--t-text-sec)]">
                            {o.isAvailableForQuery ? 'تقویم باز' : 'تکمیل ظرفیت'}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div>{formatShortMillion(o.pricing.staySubtotalToman)} اقامت</div>
                          <div className="text-[11px] text-[var(--t-text-sec)]">
                            + {formatShortMillion(o.pricing.extraGuestCostToman)} (
                            {toFaDigits(o.pricing.extraGuestsCount)} نفر اضافه)
                          </div>
                        </td>
                        <td className="py-3 px-3 font-medium">
                          {toFaDigits(o.guestFeePct)}٪ (
                          {formatShortMillion(o.pricing.guestCommissionToman)})
                        </td>
                        <td className="py-3 px-3">
                          {formatComplaintWindow(o.complaintWindowHours)}
                        </td>
                        <td className="py-3 px-3 text-end font-bold">
                          {formatToman(o.pricing.realTotalToman)} تومان
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-3 pt-2 border-t border-[var(--t-border-divider)]">
            <h3 className="text-base font-bold m-0">حقیقت‌سنج ۴ ستونه زیرساخت کردان</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PILLARS.map((p) => {
                const verdict = villa.claims[p.key];
                const tone =
                  verdict?.status === 'verified'
                    ? 'text-[var(--t-status-positive-text)]'
                    : verdict?.status === 'contradicted'
                      ? 'text-[var(--t-status-critical-text)]'
                      : 'text-[var(--t-status-caution-text)]';

                return (
                  <div
                    key={p.key}
                    className="p-3.5 rounded-lg bg-[var(--t-bg-sunken)] border border-[var(--t-border-divider)] space-y-1.5"
                  >
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-bold">{p.title}</span>
                      <span className={`font-semibold ${tone}`}>
                        {verdict?.status === 'verified'
                          ? 'تاییدشده'
                          : verdict?.status === 'contradicted'
                            ? 'تناقض اخیر'
                            : verdict?.status === 'conflict'
                              ? 'تعارض متادیتا'
                              : 'کم‌شاهد'}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--t-text-sec)] m-0">
                      {verdict?.summary ?? 'شاهد کافی در نظرات ثبت نشده است.'}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-2.5 pt-2 border-t border-[var(--t-border-divider)]">
            <h3 className="text-base font-bold m-0">نکات صادقانه پیش از رزرو</h3>
            {villa.homeTruths.map((truth) => (
              <div key={truth} className="flex items-start gap-2.5 text-xs sm:text-sm">
                <span className="w-5 h-5 rounded-full bg-[var(--t-status-info-bg)] text-[var(--t-status-info-text)] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  i
                </span>
                <p className="m-0">{truth}</p>
              </div>
            ))}
          </section>
        </div>
      )}
    </dialog>
  );
}
