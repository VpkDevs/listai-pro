/**
 * @file lib/kpiEngine.js
 * @description Real-time business KPI and technical SLO/NFR evaluation engine
 * for ListAI Pro. Computes every figure strictly from live server metrics and
 * persisted billing/usage/history stores — never fabricates estimates of user
 * counts or revenue.
 */

'use strict';

const DEFAULT_AI_COST_USD_LOW = 0.01;
const DEFAULT_AI_COST_USD_MID = 0.015;
const DEFAULT_AI_COST_USD_HIGH = 0.017;

const SLO_TARGETS = Object.freeze({
  maxServerErrorRatePct: 1.0,
  maxApiP95Ms: 500,
  maxDlqPending: 10,
  maxHeapUsedPct: 85
});

function round2(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

/**
 * Computes the nearest-rank percentile (0..100) for a sorted numeric array.
 * @param {number[]} sorted
 * @param {number} percentile
 * @returns {number}
 */
function computePercentile(sorted, percentile) {
  if (!Array.isArray(sorted) || sorted.length === 0) return 0;
  const clamped = Math.max(0, Math.min(100, percentile));
  const index = Math.ceil((clamped / 100) * sorted.length) - 1;
  return Math.round(sorted[Math.max(0, Math.min(sorted.length - 1, index))]);
}

/**
 * Summarizes per-endpoint and aggregate latency distributions from the metrics Map.
 * @param {Map<string, number[]>} latencyMap
 * @returns {{ perEndpoint: object, overall: object }}
 */
function summarizeLatencies(latencyMap) {
  const perEndpoint = {};
  const allNonAi = [];

  if (latencyMap && typeof latencyMap.entries === 'function') {
    for (const [pathKey, list] of latencyMap.entries()) {
      if (!Array.isArray(list) || list.length === 0) continue;
      const sorted = [...list].sort((a, b) => a - b);
      const sum = sorted.reduce((acc, v) => acc + v, 0);
      perEndpoint[pathKey] = {
        count: sorted.length,
        avgMs: Math.round(sum / sorted.length),
        minMs: sorted[0],
        maxMs: sorted[sorted.length - 1],
        p50Ms: computePercentile(sorted, 50),
        p95Ms: computePercentile(sorted, 95),
        p99Ms: computePercentile(sorted, 99)
      };
      // Exclude slow upstream AI vision & SSE streaming endpoints from interactive API p95 SLO.
      if (!pathKey.includes('/api/analyze') && !pathKey.includes('/api/enhance') && !pathKey.includes('/api/logs/stream')) {
        for (const v of sorted) allNonAi.push(v);
      }
    }
  }

  allNonAi.sort((a, b) => a - b);
  const overallSum = allNonAi.reduce((acc, v) => acc + v, 0);
  const overall = allNonAi.length > 0
    ? {
        sampleCount: allNonAi.length,
        avgMs: Math.round(overallSum / allNonAi.length),
        p50Ms: computePercentile(allNonAi, 50),
        p95Ms: computePercentile(allNonAi, 95),
        p99Ms: computePercentile(allNonAi, 99)
      }
    : { sampleCount: 0, avgMs: 0, p50Ms: 0, p95Ms: 0, p99Ms: 0 };

  return { perEndpoint, overall };
}

/**
 * Evaluates live operational signals against ListAI Pro's NFR / SLO targets.
 * @param {object} input
 * @returns {object}
 */
function evaluateSloStatus(input = {}) {
  const totalRequests = Math.max(0, Number(input.totalRequests) || 0);
  const serverErrors5xx = Math.max(0, Number(input.serverErrors5xx) || 0);
  const errorRatePct = totalRequests > 0 ? round2((serverErrors5xx / totalRequests) * 100) : 0;
  const overallP95Ms = Math.max(0, Number(input.overallP95Ms) || 0);
  const dlqPending = Math.max(0, Number(input.dlqPending) || 0);
  const heapUsedBytes = Math.max(0, Number(input.heapUsedBytes) || 0);
  const heapTotalBytes = Math.max(0, Number(input.heapTotalBytes) || 0);
  const heapUsedPct = heapTotalBytes > 0 ? round2((heapUsedBytes / heapTotalBytes) * 100) : 0;
  const stateDirWritable = input.stateDirWritable !== false;
  const isProduction = !!input.isProduction;
  const persistentVolumeConfigured = !!input.persistentVolumeConfigured;

  const circuitDomains = input.circuitBreakers && typeof input.circuitBreakers === 'object'
    ? Object.entries(input.circuitBreakers)
    : [];
  const openCircuits = circuitDomains
    .filter(([, state]) => state && (state.active || state.state === 'OPEN'))
    .map(([name]) => name);

  const checks = {
    availability5xx: {
      target: `< ${SLO_TARGETS.maxServerErrorRatePct}%`,
      actual: `${errorRatePct}%`,
      status: errorRatePct <= SLO_TARGETS.maxServerErrorRatePct ? 'pass' : 'fail'
    },
    apiLatencyP95: {
      target: `<= ${SLO_TARGETS.maxApiP95Ms}ms (non-AI)`,
      actual: `${overallP95Ms}ms`,
      status: overallP95Ms <= SLO_TARGETS.maxApiP95Ms ? 'pass' : 'warn'
    },
    dlqBacklog: {
      target: `<= ${SLO_TARGETS.maxDlqPending} pending`,
      actual: dlqPending,
      status: dlqPending <= SLO_TARGETS.maxDlqPending ? 'pass' : 'warn'
    },
    circuitBreakers: {
      target: '0 open domains',
      actual: openCircuits.length === 0 ? 'all closed' : `open: ${openCircuits.join(', ')}`,
      status: openCircuits.length === 0 ? 'pass' : 'warn'
    },
    stateStorage: {
      target: 'writable',
      actual: stateDirWritable ? 'writable' : 'unwritable',
      status: stateDirWritable ? 'pass' : 'fail'
    },
    durableVolume: {
      target: isProduction ? 'mounted (LISTER_STATE_DIR)' : 'optional (local mode)',
      actual: persistentVolumeConfigured ? 'configured' : 'local app directory',
      status: (!isProduction || persistentVolumeConfigured) ? 'pass' : 'warn'
    },
    heapUtilization: {
      target: `<= ${SLO_TARGETS.maxHeapUsedPct}%`,
      actual: `${heapUsedPct}%`,
      status: heapUsedPct <= SLO_TARGETS.maxHeapUsedPct ? 'pass' : 'warn'
    }
  };

  const statuses = Object.values(checks).map(c => c.status);
  const overall = statuses.includes('fail')
    ? 'degraded'
    : (statuses.includes('warn') ? 'warning' : 'healthy');

  return {
    overall,
    errorRatePct,
    targets: SLO_TARGETS,
    checks
  };
}

/**
 * Computes real business, activation, unit-economics, and revenue-floor KPIs
 * from persisted billing, usage, and listing history records.
 * @param {object} params
 * @returns {object}
 */
function computeBusinessKpis({
  billingStore = {},
  usageStore = {},
  history = [],
  billingPlans = {},
  monthKey = '',
  monthlyRevenueFloorUsd = 500
} = {}) {
  const accountsByPlan = { starter: 0, pro: 0, power_seller: 0, agency: 0 };
  const billingIntervals = { month: 0, year: 0 };
  let totalAccounts = 0;
  let paidActiveAccounts = 0;
  let pastDueAccounts = 0;
  let cancelPendingAccounts = 0;
  let byokConfiguredAccounts = 0;
  let mrrCents = 0;
  let creditPackRevenueCents = 0;
  let bonusCreditsIssuedThisMonth = 0;

  const emails = new Set([
    ...Object.keys(billingStore || {}),
    ...Object.keys(usageStore || {})
  ]);

  for (const email of emails) {
    const rec = (billingStore && billingStore[email]) || {};
    totalAccounts++;

    if (typeof rec.geminiApiKey === 'string' && rec.geminiApiKey.trim().length > 0) {
      byokConfiguredAccounts++;
    }
    if (rec.pastDue) pastDueAccounts++;
    if (rec.cancelAtPeriodEnd) cancelPendingAccounts++;

    const rawPackRev = Number(rec.creditPackRevenueCents) || 0;
    if (rawPackRev > 0) creditPackRevenueCents += rawPackRev;

    if (monthKey && rec.bonusListings && typeof rec.bonusListings === 'object') {
      bonusCreditsIssuedThisMonth += Math.max(0, Number(rec.bonusListings[monthKey]) || 0);
    }

    const isPaidActive = !!rec.premium && !rec.pastDue;
    const planKey = isPaidActive && billingPlans[rec.plan] ? rec.plan : 'starter';
    accountsByPlan[planKey] = (accountsByPlan[planKey] || 0) + 1;

    if (isPaidActive && billingPlans[planKey]) {
      paidActiveAccounts++;
      const planDef = billingPlans[planKey];
      const interval = rec.billingInterval === 'year' ? 'year' : 'month';
      billingIntervals[interval]++;
      const monthlyEquivalentCents = interval === 'year' && planDef.annualAmountCents
        ? Math.round(planDef.annualAmountCents / 12)
        : (Number(planDef.amountCents) || 0);
      mrrCents += monthlyEquivalentCents;
    }
  }

  let listingsGeneratedThisMonth = 0;
  let activatedAccounts = 0;
  for (const email of emails) {
    const u = (usageStore && usageStore[email]) || {};
    const countThisMonth = monthKey ? Math.max(0, Number(u[monthKey]) || 0) : 0;
    listingsGeneratedThisMonth += countThisMonth;
    const totalEver = Object.values(u).reduce((sum, v) => sum + Math.max(0, Number(v) || 0), 0);
    if (totalEver > 0) activatedAccounts++;
  }

  const inventory = { total: 0, draft: 0, active: 0, sold: 0 };
  if (Array.isArray(history)) {
    inventory.total = history.length;
    for (const item of history) {
      const st = String((item && item.status) || 'ACTIVE').toUpperCase();
      if (st === 'DRAFT') inventory.draft++;
      else if (st === 'SOLD') inventory.sold++;
      else inventory.active++;
    }
  }

  const mrrUsd = round2(mrrCents / 100);
  const arrUsd = round2(mrrUsd * 12);
  const arpaUsd = paidActiveAccounts > 0 ? round2(mrrUsd / paidActiveAccounts) : 0;
  const creditPackRevenueUsd = round2(creditPackRevenueCents / 100);
  const totalRealizedMonthlyUsd = round2(mrrUsd + creditPackRevenueUsd);

  const activationRatePct = totalAccounts > 0 ? round2((activatedAccounts / totalAccounts) * 100) : 0;
  const paidConversionRatePct = totalAccounts > 0 ? round2((paidActiveAccounts / totalAccounts) * 100) : 0;
  const byokAdoptionRatePct = totalAccounts > 0 ? round2((byokConfiguredAccounts / totalAccounts) * 100) : 0;

  // Estimated house AI API cost (verified ~$0.01-$0.017 per Gemini Vision listing)
  const estimatedAiCostLowUsd = round2(listingsGeneratedThisMonth * DEFAULT_AI_COST_USD_LOW);
  const estimatedAiCostMidUsd = round2(listingsGeneratedThisMonth * DEFAULT_AI_COST_USD_MID);
  const estimatedAiCostHighUsd = round2(listingsGeneratedThisMonth * DEFAULT_AI_COST_USD_HIGH);
  const grossMarginPct = totalRealizedMonthlyUsd > 0
    ? round2(((totalRealizedMonthlyUsd - estimatedAiCostMidUsd) / totalRealizedMonthlyUsd) * 100)
    : null;

  const floorGapUsd = Math.max(0, round2(monthlyRevenueFloorUsd - mrrUsd));
  const floorProgressPct = monthlyRevenueFloorUsd > 0
    ? Math.min(100, round2((mrrUsd / monthlyRevenueFloorUsd) * 100))
    : 100;

  return {
    monthKey,
    dataSource: 'verified_local_state',
    revenue: {
      mrrUsd,
      arrUsd,
      arpaUsd,
      creditPackRevenueUsd,
      monthlyRevenueFloorUsd,
      floorProgressPct,
      floorGapUsd,
      subscribersNeededToHitFloor: {
        proOnlyAt19: Math.ceil(floorGapUsd / 19),
        powerSellerOnlyAt49: Math.ceil(floorGapUsd / 49),
        agencyOnlyAt149: Math.ceil(floorGapUsd / 149)
      }
    },
    accounts: {
      total: totalAccounts,
      paidActive: paidActiveAccounts,
      byPlan: accountsByPlan,
      billingIntervals,
      pastDue: pastDueAccounts,
      cancelPending: cancelPendingAccounts,
      byokConfigured: byokConfiguredAccounts
    },
    funnel: {
      activatedAccounts,
      activationRatePct,
      paidConversionRatePct,
      byokAdoptionRatePct
    },
    usage: {
      listingsGeneratedThisMonth,
      bonusCreditsIssuedThisMonth,
      inventory
    },
    unitEconomics: {
      perListingAiCostRangeUsd: [DEFAULT_AI_COST_USD_LOW, DEFAULT_AI_COST_USD_HIGH],
      estimatedMonthlyAiCostUsd: {
        low: estimatedAiCostLowUsd,
        midpoint: estimatedAiCostMidUsd,
        high: estimatedAiCostHighUsd
      },
      estimatedGrossMarginPct: grossMarginPct
    }
  };
}

/**
 * Builds the complete /api/kpis JSON response.
 * @param {object} options
 * @returns {object}
 */
function buildKpiSnapshot({
  billingStore,
  usageStore,
  history,
  billingPlans,
  monthKey,
  metrics,
  dlqPending,
  circuitBreakers,
  stateDirWritable,
  isProduction,
  persistentVolumeConfigured,
  uptimeSeconds,
  memoryUsage
}) {
  const latencySummary = summarizeLatencies(metrics && metrics.latencyData);
  const slo = evaluateSloStatus({
    totalRequests: metrics && metrics.totalRequests,
    serverErrors5xx: metrics && metrics.serverErrors5xx,
    overallP95Ms: latencySummary.overall.p95Ms,
    dlqPending,
    circuitBreakers,
    stateDirWritable,
    isProduction,
    persistentVolumeConfigured,
    heapUsedBytes: memoryUsage && memoryUsage.heapUsed,
    heapTotalBytes: memoryUsage && memoryUsage.heapTotal
  });

  const business = computeBusinessKpis({
    billingStore,
    usageStore,
    history,
    billingPlans,
    monthKey
  });

  return {
    product: 'ListAI Pro',
    generatedAt: new Date().toISOString(),
    uptimeSeconds: Math.round(Number(uptimeSeconds) || 0),
    business,
    slo,
    latency: latencySummary.overall
  };
}

module.exports = {
  SLO_TARGETS,
  computePercentile,
  summarizeLatencies,
  evaluateSloStatus,
  computeBusinessKpis,
  buildKpiSnapshot
};
