import type { CalendarDayKind, StayQuery } from '#modules/catalog/domain/catalog.types.js';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const TEHRAN_ISO_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tehran',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const JALALI_WEEKDAY_DAY_MONTH_FMT = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

const JALALI_DAY_FMT = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'UTC',
  day: 'numeric',
});

const JALALI_MONTH_FMT = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'UTC',
  month: 'long',
});

export function isValidIsoDate(value?: string): value is string {
  if (!value || !ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function getTehranTodayIso(now: Date = new Date()): string {
  return TEHRAN_ISO_FMT.format(now);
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

/** JS UTC day-of-week: 0=Sun .. 4=Thu, 5=Fri, 6=Sat. In Iran, Thu & Fri are the weekend. */
export function getIranDayKindForIso(iso: string): Exclude<CalendarDayKind, 'peak'> {
  const dow = parseIsoDateUtc(iso).getUTCDay();
  return dow === 4 || dow === 5 ? 'weekend' : 'weekday';
}

export function formatJalaliWeekdayDayMonth(iso: string): string {
  return JALALI_WEEKDAY_DAY_MONTH_FMT.format(parseIsoDateUtc(iso));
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

export function nextWeekdayOnOrAfter(todayIso: string, targetDow: number): string {
  const curDow = parseIsoDateUtc(todayIso).getUTCDay();
  const delta = (targetDow - curDow + 7) % 7;
  return addDaysIso(todayIso, delta);
}

export interface ResolvedStayDates {
  checkIn: string;
  checkOut: string;
  stayDates: string[];
  jalaliRangeLabel: string;
  explicitDatesProvided: boolean;
}

export function resolveStayDateWindow(
  query: StayQuery,
  referenceTodayIso?: string,
): ResolvedStayDates {
  const todayIso = referenceTodayIso ?? getTehranTodayIso();
  const requestedNights = Math.min(14, Math.max(1, query.nights));

  if (isValidIsoDate(query.checkIn)) {
    let nights = requestedNights;
    if (isValidIsoDate(query.checkOut)) {
      const diff = diffDaysIso(query.checkIn, query.checkOut);
      if (diff >= 1 && diff <= 14) {
        nights = diff;
      }
    }
    const checkIn = query.checkIn;
    const checkOut = addDaysIso(checkIn, nights);
    const stayDates = Array.from({ length: nights }, (_, i) => addDaysIso(checkIn, i));
    return {
      checkIn,
      checkOut,
      stayDates,
      jalaliRangeLabel: formatJalaliRangeFa(checkIn, checkOut),
      explicitDatesProvided: true,
    };
  }

  const dayType = query.dayType ?? (query.isWeekend ? 'weekend' : 'weekday');
  let checkIn: string;
  if (dayType === 'peak') {
    const firstThu = nextWeekdayOnOrAfter(todayIso, 4);
    checkIn = addDaysIso(firstThu, 14);
  } else if (dayType === 'weekday') {
    // Next Monday (dow=1), guaranteed midweek
    const nextMon = nextWeekdayOnOrAfter(todayIso, 1);
    checkIn = nextMon === todayIso ? addDaysIso(nextMon, 7) : nextMon;
  } else if (dayType === 'mixed') {
    // Upcoming Wednesday (dow=3) so a 2-3 night stay blends weekday + weekend
    checkIn = nextWeekdayOnOrAfter(todayIso, 3);
  } else {
    // Upcoming Thursday (dow=4) — standard Iranian weekend
    checkIn = nextWeekdayOnOrAfter(todayIso, 4);
  }

  const checkOut = addDaysIso(checkIn, requestedNights);
  const stayDates = Array.from({ length: requestedNights }, (_, i) => addDaysIso(checkIn, i));
  return {
    checkIn,
    checkOut,
    stayDates,
    jalaliRangeLabel: formatJalaliRangeFa(checkIn, checkOut),
    explicitDatesProvided: false,
  };
}
