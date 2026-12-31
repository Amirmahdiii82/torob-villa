import {
  formatJalaliWeekdayDayMonth,
  getIranDayKindForIso,
  resolveStayDateWindow,
} from '#modules/catalog/domain/calendar-date.util.js';
import type {
  CalendarDayKind,
  NightBreakdown,
  NightlyPriceItem,
  PlatformOfferRecord,
  PriceBreakdown,
  StayQuery,
} from '#modules/catalog/domain/catalog.types.js';

export function resolveGuestBreakdown(query: StayQuery): {
  adults: number;
  childrenUnder5: number;
  totalGuests: number;
} {
  const childrenUnder5 = Math.max(0, Math.min(10, query.childrenUnder5 ?? 0));
  if (query.adults !== undefined) {
    const adults = Math.max(1, query.adults);
    return { adults, childrenUnder5, totalGuests: adults + childrenUnder5 };
  }
  const totalGuests = Math.max(1, query.guests);
  const adults = Math.max(1, totalGuests - childrenUnder5);
  return { adults, childrenUnder5, totalGuests: adults + childrenUnder5 };
}

export function resolveNightBreakdown(query: StayQuery): NightBreakdown {
  const nights = Math.max(1, query.nights);

  if (
    query.weekdayNights !== undefined ||
    query.weekendNights !== undefined ||
    query.peakNights !== undefined
  ) {
    const weekdayNights = Math.max(0, query.weekdayNights ?? 0);
    const weekendNights = Math.max(0, query.weekendNights ?? 0);
    const peakNights = Math.max(0, query.peakNights ?? 0);
    if (weekdayNights + weekendNights + peakNights > 0) {
      return { weekdayNights, weekendNights, peakNights };
    }
  }

  const dayType = query.dayType ?? (query.isWeekend ? 'weekend' : 'weekday');

  if (dayType === 'peak') {
    return { weekdayNights: 0, weekendNights: 0, peakNights: nights };
  }
  if (dayType === 'weekday') {
    return { weekdayNights: nights, weekendNights: 0, peakNights: 0 };
  }
  if (dayType === 'mixed') {
    if (nights === 1) {
      return { weekdayNights: 0, weekendNights: 1, peakNights: 0 };
    }
    const weekendNights = Math.min(2, Math.max(1, nights - 1));
    return { weekdayNights: nights - weekendNights, weekendNights, peakNights: 0 };
  }

  // Standard Iranian weekend (Thu + Fri = max 2 weekend nights; extra nights roll into weekdays).
  const weekendNights = Math.min(2, nights);
  return {
    weekdayNights: Math.max(0, nights - weekendNights),
    weekendNights,
    peakNights: 0,
  };
}

export function calculateRealOfferPrice(
  offer: PlatformOfferRecord,
  query: StayQuery,
): PriceBreakdown {
  const resolvedWindow = resolveStayDateWindow(query);
  const { adults, childrenUnder5, totalGuests } = resolveGuestBreakdown(query);

  const peakNightToman =
    offer.peakNightToman && offer.peakNightToman > 0
      ? offer.peakNightToman
      : Math.round(offer.weekendNightToman * 1.35);

  const calendar = offer.dailyCalendar;
  const allDatesInCalendar =
    Boolean(calendar) &&
    resolvedWindow.stayDates.length > 0 &&
    resolvedWindow.stayDates.every((iso) => Boolean(calendar?.[iso]));

  let nightlyBreakdown: NightlyPriceItem[];
  let nightBreakdown: NightBreakdown;
  let minStayRequired = 1;
  let pricingSource: 'daily_calendar' | 'rate_rule_fallback';

  if (allDatesInCalendar && calendar) {
    pricingSource = 'daily_calendar';
    let weekdayNights = 0;
    let weekendNights = 0;
    let peakNights = 0;

    nightlyBreakdown = resolvedWindow.stayDates.map((iso) => {
      const entry = calendar[iso];
      if (entry.dayKind === 'peak') peakNights += 1;
      else if (entry.dayKind === 'weekend') weekendNights += 1;
      else weekdayNights += 1;

      if (entry.minStay > minStayRequired) {
        minStayRequired = entry.minStay;
      }

      return {
        date: iso,
        jalaliLabel: formatJalaliWeekdayDayMonth(iso),
        priceToman: entry.priceToman,
        dayKind: entry.dayKind,
        available: entry.available,
        lastMinuteDiscountPct: entry.lastMinuteDiscountPct ?? 0,
      };
    });

    nightBreakdown = { weekdayNights, weekendNights, peakNights };
  } else {
    pricingSource = 'rate_rule_fallback';
    const fallbackBreakdown = resolveNightBreakdown(query);

    if (resolvedWindow.explicitDatesProvided) {
      let weekdayNights = 0;
      let weekendNights = 0;
      nightlyBreakdown = resolvedWindow.stayDates.map((iso) => {
        const dayKind: CalendarDayKind = getIranDayKindForIso(iso);
        const isWknd = dayKind === 'weekend';
        if (isWknd) weekendNights += 1;
        else weekdayNights += 1;
        const rate = isWknd ? offer.weekendNightToman : offer.weekdayNightToman;
        const reqMin = isWknd ? (offer.minStayWeekend ?? 1) : (offer.minStayWeekday ?? 1);
        if (reqMin > minStayRequired) minStayRequired = reqMin;
        return {
          date: iso,
          jalaliLabel: formatJalaliWeekdayDayMonth(iso),
          priceToman: rate,
          dayKind,
          available: !isWknd || offer.weekendAvailable,
          lastMinuteDiscountPct: 0,
        };
      });
      nightBreakdown = { weekdayNights, weekendNights, peakNights: 0 };
    } else {
      nightBreakdown = fallbackBreakdown;
      const kinds: CalendarDayKind[] = [
        ...Array<CalendarDayKind>(fallbackBreakdown.weekdayNights).fill('weekday'),
        ...Array<CalendarDayKind>(fallbackBreakdown.weekendNights).fill('weekend'),
        ...Array<CalendarDayKind>(fallbackBreakdown.peakNights).fill('peak'),
      ];
      nightlyBreakdown = resolvedWindow.stayDates.map((iso, idx) => {
        const dayKind = kinds[idx] ?? 'weekday';
        const priceToman =
          dayKind === 'peak'
            ? peakNightToman
            : dayKind === 'weekend'
              ? offer.weekendNightToman
              : offer.weekdayNightToman;
        const isWkndOrPeak = dayKind === 'weekend' || dayKind === 'peak';
        const reqMin = isWkndOrPeak ? (offer.minStayWeekend ?? 1) : (offer.minStayWeekday ?? 1);
        if (reqMin > minStayRequired) minStayRequired = reqMin;
        return {
          date: iso,
          jalaliLabel: formatJalaliWeekdayDayMonth(iso),
          priceToman,
          dayKind,
          available: !isWkndOrPeak || offer.weekendAvailable,
          lastMinuteDiscountPct: 0,
        };
      });
    }
  }

  const totalNights = Math.max(1, nightlyBreakdown.length);
  const rawStaySubtotal = nightlyBreakdown.reduce((sum, n) => sum + n.priceToman, 0);
  const lastMinuteDiscountToman = nightlyBreakdown.reduce(
    (sum, n) => sum + Math.round(n.priceToman * ((n.lastMinuteDiscountPct ?? 0) / 100)),
    0,
  );
  const afterLastMinute = rawStaySubtotal - lastMinuteDiscountToman;
  const nightRateToman = Math.round(rawStaySubtotal / totalNights);

  // Iranian STR rule: multi-night host discounts apply on 3+ nights OR weekday multi-night stays
  // (not on peak or 2-night Thu/Fri high-demand weekends).
  const multiNightEligible =
    nightBreakdown.peakNights === 0 &&
    (totalNights >= 3 || (totalNights >= 2 && nightBreakdown.weekendNights === 0));
  const multiNightPct = multiNightEligible
    ? Math.min(100, Math.max(0, offer.multiNightDiscountPct))
    : 0;
  const multiNightDiscountToman = Math.round(afterLastMinute * (multiNightPct / 100));
  const afterMultiNight = afterLastMinute - multiNightDiscountToman;

  const promoPct = Math.min(100, Math.max(0, offer.platformPromoDiscountPct ?? 0));
  const promoDiscountToman = Math.round(afterMultiNight * (promoPct / 100));
  const staySubtotalToman = afterMultiNight - promoDiscountToman;

  // Platform child-age policy: Jajiga/Shab free under 5 vs Otaghak/Jabama free under 3.
  const childFreeAgeLimit = offer.childFreeAgeLimit ?? 3;
  const freeChildrenCount = childFreeAgeLimit >= 5 ? childrenUnder5 : 0;
  const billableGuestsCount = adults + (childrenUnder5 - freeChildrenCount);

  const extraGuestsCount = Math.max(0, billableGuestsCount - offer.baseCapacity);
  const extraGuestCostToman = extraGuestsCount * offer.extraGuestFeeToman * totalNights;
  const preCommission = staySubtotalToman + extraGuestCostToman;
  const guestCommissionToman = Math.round(preCommission * (offer.guestFeePct / 100));
  const realTotalToman = preCommission + guestCommissionToman;
  const perPersonToman = Math.round(realTotalToman / Math.max(1, totalGuests));

  const advertisedTotalToman = Math.max(1, offer.advertisedBaseNightToman * totalNights);
  const priceShockPct = Math.round(
    ((realTotalToman - advertisedTotalToman) / advertisedTotalToman) * 100,
  );

  const minStaySatisfied = totalNights >= minStayRequired;
  const allNightsAvailable = nightlyBreakdown.every((n) => n.available);

  return {
    checkIn: resolvedWindow.checkIn,
    checkOut: resolvedWindow.checkOut,
    jalaliRangeLabel: resolvedWindow.jalaliRangeLabel,
    pricingSource,
    nightRateToman,
    nightBreakdown,
    nightlyBreakdown,
    staySubtotalToman,
    lastMinuteDiscountToman,
    multiNightDiscountToman,
    promoDiscountToman,
    billableGuestsCount,
    freeChildrenCount,
    extraGuestsCount,
    extraGuestCostToman,
    guestCommissionToman,
    realTotalToman,
    perPersonToman,
    advertisedTotalToman,
    priceShockPct,
    minStayRequired,
    minStaySatisfied,
    allNightsAvailable,
  };
}
