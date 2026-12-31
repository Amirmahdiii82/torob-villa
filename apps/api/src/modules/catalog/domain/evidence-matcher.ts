import type {
  CanonicalVillaRecord,
  EvidenceHighlight,
  PlatformId,
  VillaSearchCriteria,
} from '#modules/catalog/domain/catalog.types.js';

export interface EvidenceRule {
  id: string;
  label: string;
  /** Structural guard that already covers this concept (prevents duplicate chips). */
  coveredByStructuralGuard?:
    | 'requireVerifiedWarmPool'
    | 'requireAsphaltRoad'
    | 'requireSignal4g'
    | 'requireNoStairs';
  queryPattern: RegExp;
  negationPattern?: RegExp;
  claimAspect?: string;
  positiveTextPattern: RegExp;
  contradictionTextPattern?: RegExp;
  highlightKeywords: string[];
}

export const EVIDENCE_RULES: ReadonlyArray<EvidenceRule> = [
  {
    id: 'power_water',
    label: 'برق و فشار آب پایدار',
    queryPattern:
      /فشار\s*آب|آب\s*گرم\s*حمام|قطعی\s*برق|نوسان\s*برق|موتور\s*برق|برق\s*اضطراری|ups|منبع\s*(?:آب|ذخیره)/i,
    negationPattern: /(?:فشار\s*آب|برق)\s*(?:مهم\s*نیست|اشکال\s*نداره)/,
    claimAspect: 'power_water_stability',
    positiveTextPattern: /فشار\s*آب|آب\s*گرم|منبع\s*ذخیره|برق|نوسان\s*نداشت|ups|موتور\s*برق/i,
    contradictionTextPattern:
      /قطع\s*(?:شد|می[\s\u200c]?شد)|افت\s*فشار|فشار\s*آب\s*(?:کم|ضعیف)|نوسان\s*برق/i,
    highlightKeywords: ['فشار آب', 'منبع ذخیره', 'برق', 'UPS', 'نوسان'],
  },
  {
    id: 'pool_filtration',
    label: 'تصفیه زلال و دمای واقعی استخر',
    coveredByStructuralGuard: 'requireVerifiedWarmPool',
    queryPattern:
      /تصفیه|زلال|بوی\s*کلر|کلر|رطوبت[\s\u200c]?گیر|سرپوشیده|استخر\s*داغ|آب\s*استخر\s*داغ/,
    claimAspect: 'pool_temp',
    positiveTextPattern: /تصفیه|زلال|کلر|داغ|گرم|رطوبت[\s\u200c]?گیر|۳۰|۳۱|۳۲|30|31|32/,
    contradictionTextPattern:
      /سرد\s*بود|ولرم|کدر|بوی\s*کلر\s*(?:زیاد|آزار|تند)|تصفیه\s*(?:خراب|ضعیف)/,
    highlightKeywords: ['تصفیه', 'زلال', 'داغ', 'استخر', 'کلر', 'رطوبت‌گیر'],
  },
  {
    id: 'signal_workation',
    label: 'آنتن ۴G و اینترنت پایدار',
    coveredByStructuralGuard: 'requireSignal4g',
    queryPattern: /4g|۴g|فیبر|وای[\s\u200c]?فای|میتینگ|آنتن|انتن|ایرانسل|همراه\s*اول|دورکار/i,
    claimAspect: 'mobile_signal_4g',
    positiveTextPattern: /4g|۴g|فیبر|وای[\s\u200c]?فای|آنتن|همراه\s*اول|ایرانسل|میتینگ|مودم/i,
    contradictionTextPattern: /آنتن\s*(?:ندار|نداشت|ضعیف|قطع)|اینترنت\s*(?:ندار|ضعیف|قطع)/,
    highlightKeywords: ['4G', 'فیبر', 'وای‌فای', 'آنتن', 'میتینگ', 'همراه اول', 'ایرانسل'],
  },
  {
    id: 'no_stairs',
    label: 'همکف بدون پله',
    coveredByStructuralGuard: 'requireNoStairs',
    queryPattern: /بدون\s*پله|پله\s*نداش|همکف|سالمند|ویلچر|فلت/,
    claimAspect: 'no_stairs_elderly',
    positiveTextPattern: /همکف|بدون\s*(?:حتی\s*یک\s*)?پله|سالمند|راحت\s*بودند/,
    contradictionTextPattern:
      /دوبلکس|پله\s*دارد|پله\s*دارند|طبقه\s*بالا|برای\s*سالمند.*ایده‌آل\s*نیست/,
    highlightKeywords: ['همکف', 'بدون پله', 'پله', 'سالمند'],
  },
  {
    id: 'road_asphalt',
    label: 'آسفالت و دسترسی راحت',
    coveredByStructuralGuard: 'requireAsphaltRoad',
    queryPattern: /آسفالت|اسفالت|بدون\s*خاکی|سواری|دسترسی\s*راحت|کوچه\s*خاکی\s*نباش/,
    claimAspect: 'road_asphalt',
    positiveTextPattern: /آسفالت|هموار|سواری\s*راحت|بلوار\s*شهری|خروجی\s*کردان/,
    contradictionTextPattern: /خاکی\s*ناهموار|دست[\s\u200c]?انداز|گل[\s\u200c]?آلود|خاکی\s*بد/,
    highlightKeywords: ['آسفالت', 'هموار', 'سواری', 'پارکینگ', 'بلوار'],
  },
  {
    id: 'unrestricted_music',
    label: 'بدون محدودیت صدا/موزیک',
    queryPattern:
      /بدون\s*محدودیت\s*(?:صدا|موزیک|موسیقی)|محدودیت\s*(?:صدا|موزیک|موسیقی)\s*نداش|آزاد\s*برای\s*(?:موزیک|جشن|پارتی)/,
    positiveTextPattern: /سیستم\s*صوتی|جشن|دورهمی|موزیک/,
    contradictionTextPattern: /پخش\s*موسیقی.*مجاز\s*نیست|محدودیت\s*صدا|سکوت\s*پس\s*از\s*ساعت/,
    highlightKeywords: ['موسیقی', 'موزیک', 'صوتی', 'جشن'],
  },
  {
    id: 'quiet_security',
    label: 'شهرکی، امن و آرام',
    queryPattern:
      /نگهبانی|شهرکی\s*امن|کم[\s\u200c]?سروصدا|بی[\s\u200c]?سروصدا|محیط\s*آرام|آرامش|خلوت\s*و\s*امن/,
    positiveTextPattern: /نگهبانی|شهرک|آرام|خلوت|دنج|امن/,
    contradictionTextPattern: /سروصدای\s*(?:زیاد|آزار|همسایه)|شلوغ\s*و\s*پرسروصدا/,
    highlightKeywords: ['نگهبانی', 'شهرک', 'آرام', 'دنج', 'خلوت'],
  },
];

const RULE_BY_ID = new Map(EVIDENCE_RULES.map((r) => [r.id, r]));
const RULE_BY_LABEL = new Map(EVIDENCE_RULES.map((r) => [r.label, r]));

function normalizeFa(input: string): string {
  return input.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim();
}

/**
 * Extracts nuanced evidence term labels from colloquial Persian, strictly deduplicating
 * against active structural guards so the UI never shows duplicate chips.
 */
export function extractNonDuplicateEvidenceTerms(
  normalizedQuery: string,
  guards: {
    requireVerifiedWarmPool: boolean;
    requireAsphaltRoad: boolean;
    requireSignal4g: boolean;
    requireNoStairs: boolean;
  },
): string[] {
  const terms: string[] = [];
  for (const rule of EVIDENCE_RULES) {
    if (rule.negationPattern?.test(normalizedQuery)) continue;
    if (!rule.queryPattern.test(normalizedQuery)) continue;
    // Skip emitting an extra evidence chip if the concept is already represented by a structural guard chip.
    if (rule.coveredByStructuralGuard && guards[rule.coveredByStructuralGuard]) {
      continue;
    }
    terms.push(rule.label);
    if (terms.length >= 4) break;
  }
  return terms;
}

export interface EvidenceEvaluation {
  /** Hard-reject ONLY on explicit contradiction (stance < 0 or explicit negative homeTruth). */
  hardRejected: boolean;
  scoreBoost: number;
  highlight: EvidenceHighlight | null;
}

function resolveRequestedRules(criteria: VillaSearchCriteria): EvidenceRule[] {
  const active: EvidenceRule[] = [];
  const seen = new Set<string>();
  const addRule = (rule?: EvidenceRule) => {
    if (rule && !seen.has(rule.id)) {
      seen.add(rule.id);
      active.push(rule);
    }
  };

  for (const rawTerm of criteria.evidenceTerms ?? []) {
    const norm = normalizeFa(rawTerm);
    const exact = RULE_BY_LABEL.get(norm) ?? RULE_BY_ID.get(norm);
    if (exact) {
      addRule(exact);
    } else {
      for (const rule of EVIDENCE_RULES) {
        if (rule.queryPattern.test(norm)) addRule(rule);
      }
    }
  }

  // Also leverage active structural guards to surface a verbatim evidence quote on VillaCard!
  if (criteria.requireSignal4g) addRule(RULE_BY_ID.get('signal_workation'));
  if (criteria.requireNoStairs) addRule(RULE_BY_ID.get('no_stairs'));
  if (criteria.requireAsphaltRoad) addRule(RULE_BY_ID.get('road_asphalt'));
  if (criteria.requireVerifiedWarmPool) addRule(RULE_BY_ID.get('pool_filtration'));

  return active;
}

/**
 * 100% deterministic, zero-LLM hot-path evidence matcher (<2ms across catalog).
 * - Hard-rejects ONLY when an explicit contradiction exists (`stance < 0` or contradictory `homeTruth`).
 * - Absence of a quote NEVER removes a villa; positive matches receive a strong ranking boost + verbatim quote strip.
 */
export function evaluateVillaEvidence(
  villa: CanonicalVillaRecord,
  criteria: VillaSearchCriteria,
): EvidenceEvaluation {
  const rules = resolveRequestedRules(criteria);
  const customTerms = (criteria.evidenceTerms ?? [])
    .map(normalizeFa)
    .filter((t) => t.length >= 2 && !RULE_BY_LABEL.has(t) && !RULE_BY_ID.has(t));

  if (rules.length === 0 && customTerms.length === 0) {
    return { hardRejected: false, scoreBoost: 0, highlight: null };
  }

  let hardRejected = false;
  let scoreBoost = 0;
  let bestCandidate: {
    priority: number;
    highlight: EvidenceHighlight;
  } | null = null;

  const normalizedHomeTruths = (villa.homeTruths ?? []).map((t) => ({
    raw: t,
    norm: normalizeFa(t),
  }));

  for (const rule of rules) {
    const claim = rule.claimAspect ? villa.claims[rule.claimAspect] : undefined;

    // 1. Check explicit contradiction in claim status, negative quotes, or homeTruths.
    const claimContradicted = claim?.status === 'contradicted';
    const negativeQuote = claim?.quotes?.find(
      (q) =>
        q.stance < 0 &&
        (!rule.contradictionTextPattern ||
          rule.contradictionTextPattern.test(normalizeFa(q.quote))),
    );
    const positiveQuoteInClaim = claim?.quotes
      ?.filter((q) => q.stance > 0)
      .sort((a, b) => a.ageDays - b.ageDays)[0];

    const contradictoryHomeTruth = rule.contradictionTextPattern
      ? normalizedHomeTruths.find((ht) => rule.contradictionTextPattern?.test(ht.norm))
      : undefined;

    // Only hard-reject if explicitly contradicted (and not overridden by a verified claim).
    if (
      claimContradicted ||
      (contradictoryHomeTruth && claim?.status !== 'verified') ||
      (negativeQuote && !positiveQuoteInClaim)
    ) {
      hardRejected = true;
      scoreBoost -= 24;
      continue;
    }

    // 2. Look for strongest positive verbatim review quote first.
    let matchedQuote: {
      quote: string;
      platform: PlatformId;
      ageDays: number;
      matchedTerms: string[];
    } | null = null;

    if (claim?.quotes?.length) {
      const positives = claim.quotes
        .filter((q) => q.stance >= 0 && rule.positiveTextPattern.test(normalizeFa(q.quote)))
        .sort((a, b) => a.ageDays - b.ageDays);
      const top = positives[0] ?? positiveQuoteInClaim;
      if (top) {
        const normQ = normalizeFa(top.quote);
        const terms = rule.highlightKeywords.filter((kw) =>
          normQ.toLowerCase().includes(kw.toLowerCase()),
        );
        matchedQuote = {
          quote: top.quote,
          platform: top.platform,
          ageDays: top.ageDays,
          matchedTerms: terms.length > 0 ? terms : [rule.label],
        };
      }
    }

    if (matchedQuote) {
      // Explicit evidenceTerms get higher boost & highlight priority than ambient structural guards.
      const isExplicitTerm =
        !rule.coveredByStructuralGuard ||
        (criteria.evidenceTerms ?? []).some((t) => normalizeFa(t) === rule.label);
      scoreBoost += isExplicitTerm ? 14 : 6;
      const priority =
        (isExplicitTerm ? 100 : 50) - Math.min(40, Math.floor(matchedQuote.ageDays / 10));
      if (!bestCandidate || priority > bestCandidate.priority) {
        bestCandidate = {
          priority,
          highlight: {
            quote: matchedQuote.quote,
            source: 'review',
            platform: matchedQuote.platform,
            ageDays: matchedQuote.ageDays,
            matchedTerms: matchedQuote.matchedTerms,
          },
        };
      }
      continue;
    }

    // 3. Fallback: positive confirmation in homeTruths.
    const positiveTruth = normalizedHomeTruths.find(
      (ht) =>
        rule.positiveTextPattern.test(ht.norm) &&
        (!rule.contradictionTextPattern || !rule.contradictionTextPattern.test(ht.norm)),
    );
    if (positiveTruth) {
      scoreBoost += 9;
      const terms = rule.highlightKeywords.filter((kw) =>
        positiveTruth.norm.toLowerCase().includes(kw.toLowerCase()),
      );
      const priority = 60;
      if (!bestCandidate || priority > bestCandidate.priority) {
        bestCandidate = {
          priority,
          highlight: {
            quote: positiveTruth.raw,
            source: 'home_truth',
            matchedTerms: terms.length > 0 ? terms : [rule.label],
          },
        };
      }
    }
  }

  // 4. Support arbitrary short Persian custom terms (soft boost only — never hard-reject if absent).
  if (customTerms.length > 0 && !hardRejected) {
    const allPositiveQuotes = Object.values(villa.claims).flatMap((c) =>
      (c.quotes ?? []).filter((q) => q.stance >= 0),
    );
    for (const term of customTerms) {
      const hit = allPositiveQuotes.find((q) => normalizeFa(q.quote).includes(term));
      if (hit) {
        scoreBoost += 10;
        if (!bestCandidate || 85 > bestCandidate.priority) {
          bestCandidate = {
            priority: 85,
            highlight: {
              quote: hit.quote,
              source: 'review',
              platform: hit.platform,
              ageDays: hit.ageDays,
              matchedTerms: [term],
            },
          };
        }
      }
    }
  }

  return {
    hardRejected,
    scoreBoost,
    highlight: bestCandidate?.highlight ?? null,
  };
}
