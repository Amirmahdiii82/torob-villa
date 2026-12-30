'use client';

import { useEffect, useRef } from 'react';

import { toFaDigits } from '@/lib/format-fa';
import type { PipelineSummary } from '@/lib/types';

interface TechInspectorDialogProps {
  open: boolean;
  summary: PipelineSummary | null;
  onClose: () => void;
}

export function TechInspectorDialog({ open, summary, onClose }: TechInspectorDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    if (!open && dlg.open) dlg.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      aria-label="پرونده مهندسی و GIS ترب‌ویلا"
      className="m-auto bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border border-[var(--t-border-default)] rounded-xl max-w-3xl w-[calc(100%-2rem)] max-h-[86vh] overflow-y-auto p-6 backdrop:bg-black/50"
    >
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--t-border-divider)]">
          <div>
            <h2 className="text-lg font-bold m-0">
              کالبدشکافی معماری داده و GIS (ویژه داوران ترب)
            </h2>
            <p className="text-xs text-[var(--t-text-sec)] m-0 mt-1">
              موتور مکانی اپن‌سورس PostGIS 3.7 + Shapely UTM 39N + MapLibre GL در کنار بک‌اند NestJS
              12
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer px-3 py-1.5 rounded-lg border border-[var(--t-border-default)] text-xs font-medium"
          >
            بستن
          </button>
        </div>

        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-fa">
            <div className="p-3 rounded-lg bg-[var(--t-bg-sunken)] border border-[var(--t-border-divider)]">
              <div className="text-[var(--t-text-sec)]">دقت ادغام (Precision)</div>
              <div className="text-base font-bold text-[var(--t-status-positive-text)] mt-0.5">
                {toFaDigits((summary.metrics.entityResolutionPrecision * 100).toFixed(1))}٪
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[var(--t-bg-sunken)] border border-[var(--t-border-divider)]">
              <div className="text-[var(--t-text-sec)]">معابر واقعی OSM</div>
              <div className="text-base font-bold mt-0.5">
                {toFaDigits(summary.osmWaysCount)} مسیر
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[var(--t-bg-sunken)] border border-[var(--t-border-divider)]">
              <div className="text-[var(--t-text-sec)]">سیستم متریک</div>
              <div className="text-base font-bold mt-0.5">
                <bdi dir="ltr">{summary.crs.metricProjection}</bdi>
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[var(--t-bg-sunken)] border border-[var(--t-border-divider)]">
              <div className="text-[var(--t-text-sec)]">حذف جفت نامرتبط</div>
              <div className="text-base font-bold mt-0.5">
                {toFaDigits(summary.metrics.spatialBlockingReductionPct)}٪
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="space-y-1.5">
            <div className="font-bold text-[var(--t-text-brand)]">۱. نرمال‌سازی داده کثیف</div>
            <p className="m-0 text-[var(--t-text-sec)]">
              تبدیل خودکار ریال جاباما به تومان، اعمال کارمزدهای نامتقارن مهمان (۰٪ تا ۷.۵٪)،
              یکسان‌سازی حروف ی/ک و حذف شماره‌های تماس میزبان.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="font-bold text-[var(--t-text-link)]">۲. شکستن ابهام مکانی با GIS</div>
            <p className="m-0 text-[var(--t-text-sec)]">
              تبدیل دایره‌های ابهام به متریک UTM Zone 39N، اجرای تقاطع چندپلتفرمی (
              <bdi dir="ltr">ST_Intersection</bdi>) و راستی‌آزمایی هندسی مسیر در برابر معابر خاکی
              OpenStreetMap.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="font-bold text-[var(--t-status-positive-text)]">
              ۳. هسته رتبه‌بندی قطعی
            </div>
            <p className="m-0 text-[var(--t-text-sec)]">
              هیچ قیمتی توسط LLM محاسبه نمی‌شود؛ LLM فقط جمله فارسی را به قید قابل ویرایش کامپایل
              می‌کند و در صورت قطعی شبکه زیر ۲ ثانیه به پارسر قطعی فارسی سوئیچ می‌شود.
            </p>
          </div>
        </div>
      </div>
    </dialog>
  );
}
