const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const TEHRAN_ISO_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tehran',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const JALALI_DAY_FMT = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'UTC',
  day: 'numeric',
});

const JALALI_MONTH_FMT = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'UTC',
  month: 'long',
});

const JALALI_MONTH_YEAR_FMT = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'UTC',
  month: 'long',
  year: 'numeric',
});

export function isValidIsoDate(value?: string | null): value is string {
  if (!value || !ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function getTodayTehranIso(): string {
  return TEHRAN_ISO_FMT.format(new Date());
}

export function parseIsoDateUtc(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDaysIso(iso: string, days: number): string {
  const dt = parseIsoDateUtc(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function diffDaysIso(startIso: string, endIso: string): number {
  const ms = parseIsoDateUtc(endIso).getTime() - parseIsoDateUtc(startIso).getTime();
  return Math.round(ms / 86_400_000);
}

export function nextWeekdayOnOrAfter(todayIso: string, targetDow: number): string {
  const curDow = parseIsoDateUtc(todayIso).getUTCDay();
  const delta = (targetDow - curDow + 7) % 7;
  return addDaysIso(todayIso, delta);
}

/** Iran week order: Sat (6) -> Sun (0) -> Mon (1) -> Tue (2) -> Wed (3) -> Thu (4) -> Fri (5). */
export function iranWeekColumnIndex(iso: string): number {
  const dow = parseIsoDateUtc(iso).getUTCDay();
  return (dow + 1) % 7;
}

export function isIranWeekendIso(iso: string): boolean {
  const dow = parseIsoDateUtc(iso).getUTCDay();
  return dow === 4 || dow === 5;
}

export function formatJalaliDayNumber(iso: string): string {
  return JALALI_DAY_FMT.format(parseIsoDateUtc(iso));
}

export function formatJalaliMonthShort(iso: string): string {
  return JALALI_MONTH_FMT.format(parseIsoDateUtc(iso));
}

export function formatJalaliMonthYear(iso: string): string {
  return JALALI_MONTH_YEAR_FMT.format(parseIsoDateUtc(iso));
}

export function formatJalaliRangeFa(checkIn: string, checkOut: string): string {
  const inDate = parseIsoDateUtc(checkIn);
  const outDate = parseIsoDateUtc(checkOut);
  const inDay = JALALI_DAY_FMT.format(inDate);
  const inMonth = JALALI_MONTH_FMT.format(inDate);
  const outDay = JALALI_DAY_FMT.format(outDate);
  const outMonth = JALALI_MONTH_FMT.format(outDate);
  if (inMonth === outMonth) {
    return `${inDay} تا ${outDay} ${inMonth}`;
  }
  return `${inDay} ${inMonth} تا ${outDay} ${outMonth}`;
}

export interface DatePreset {
  id: string;
  label: string;
  sublabel: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  dayType: 'weekend' | 'weekday' | 'mixed' | 'peak';
}

export function getDefaultUpcomingWeekend(todayIso: string = getTodayTehranIso()): {
  checkIn: string;
  checkOut: string;
  nights: number;
} {
  const checkIn = nextWeekdayOnOrAfter(todayIso, 4); // Upcoming Thursday
  const checkOut = addDaysIso(checkIn, 2); // Saturday
  return { checkIn, checkOut, nights: 2 };
}

export function buildQuickDatePresets(todayIso: string = getTodayTehranIso()): DatePreset[] {
  const thisThu = nextWeekdayOnOrAfter(todayIso, 4);
  const nextThu = addDaysIso(thisThu, 7);
  const peakThu = addDaysIso(thisThu, 14);
  const nextMonRaw = nextWeekdayOnOrAfter(todayIso, 1);
  const nextMon = nextMonRaw === todayIso ? addDaysIso(nextMonRaw, 7) : nextMonRaw;
  const nextWed = nextWeekdayOnOrAfter(todayIso, 3);

  return [
    {
      id: 'this_weekend',
      label: 'این آخر هفته',
      sublabel: formatJalaliRangeFa(thisThu, addDaysIso(thisThu, 2)),
      checkIn: thisThu,
      checkOut: addDaysIso(thisThu, 2),
      nights: 2,
      dayType: 'weekend',
    },
    {
      id: 'next_weekend',
      label: 'آخر هفته بعد',
      sublabel: formatJalaliRangeFa(nextThu, addDaysIso(nextThu, 2)),
      checkIn: nextThu,
      checkOut: addDaysIso(nextThu, 2),
      nights: 2,
      dayType: 'weekend',
    },
    {
      id: 'midweek',
      label: 'وسط هفته',
      sublabel: formatJalaliRangeFa(nextMon, addDaysIso(nextMon, 2)),
      checkIn: nextMon,
      checkOut: addDaysIso(nextMon, 2),
      nights: 2,
      dayType: 'weekday',
    },
    {
      id: 'mixed_3n',
      label: '۳ شب ترکیبی',
      sublabel: formatJalaliRangeFa(nextWed, addDaysIso(nextWed, 3)),
      checkIn: nextWed,
      checkOut: addDaysIso(nextWed, 3),
      nights: 3,
      dayType: 'mixed',
    },
    {
      id: 'peak_weekend',
      label: 'پیک / تعطیلات',
      sublabel: formatJalaliRangeFa(peakThu, addDaysIso(peakThu, 2)),
      checkIn: peakThu,
      checkOut: addDaysIso(peakThu, 2),
      nights: 2,
      dayType: 'peak',
    },
  ];
}

export interface CalendarCell {
  iso: string;
  dayLabel: string;
  monthLabel: string;
  isFirstOfJalaliMonth: boolean;
  isPast: boolean;
  isToday: boolean;
  isWeekend: boolean;
  isPeakHint: boolean;
}

/**
 * Generates a clean 5-week Iranian calendar grid (Sat..Fri) starting from the Saturday
 * of the current week so users can pick real Check-in & Check-out Jalali dates.
 */
export function buildRollingJalaliGrid(todayIso: string = getTodayTehranIso()): CalendarCell[] {
  const col = iranWeekColumnIndex(todayIso);
  const gridStart = addDaysIso(todayIso, -col);
  const firstThu = nextWeekdayOnOrAfter(todayIso, 4);
  const peakSet = new Set([addDaysIso(firstThu, 14), addDaysIso(firstThu, 15)]);

  const cells: CalendarCell[] = [];
  for (let i = 0; i < 35; i++) {
    const iso = addDaysIso(gridStart, i);
    const dayLabel = formatJalaliDayNumber(iso);
    const monthLabel = formatJalaliMonthShort(iso);
    cells.push({
      iso,
      dayLabel,
      monthLabel,
      isFirstOfJalaliMonth: dayLabel === '۱' || i === 0,
      isPast: diffDaysIso(todayIso, iso) < 0,
      isToday: iso === todayIso,
      isWeekend: isIranWeekendIso(iso),
      isPeakHint: peakSet.has(iso),
    });
  }
  return cells;
}
