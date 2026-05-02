import type { Sale, Expense, TaxYearSummary } from '$lib/types';

// ─── TAX YEAR ─────────────────────────────────────────────────────────────────

/**
 * Returns the UK tax year string for a given date.
 * UK tax year runs 6 April → 5 April.
 * e.g. 1 May 2026 → "2026-27", 1 March 2026 → "2025-26"
 */
export function getTaxYear(date: Date): string {
  const month = date.getMonth() + 1; // 1–12
  const day = date.getDate();
  const year = date.getFullYear();
  const afterTaxYearStart = month > 4 || (month === 4 && day >= 6);
  if (afterTaxYearStart) {
    return `${year}-${String(year + 1).slice(2)}`;
  }
  return `${year - 1}-${String(year).slice(2)}`;
}

export function getCurrentTaxYear(): string {
  return getTaxYear(new Date());
}

/**
 * Returns a human-readable label for a tax year string.
 * e.g. "2026-27" → "2026–27 (6 Apr 2026 – 5 Apr 2027)"
 */
export function taxYearLabel(taxYear: string): string {
  const [startStr] = taxYear.split('-');
  const start = parseInt(startStr, 10);
  return `${start}–${start + 1} (6 Apr ${start} – 5 Apr ${start + 1})`;
}

// ─── TAX RATES 2026–27 ────────────────────────────────────────────────────────
// Update these each April when HMRC publishes new rates.

const TAX_RATES = {
  personalAllowance: 12_570_00,        // pence
  basicRateThreshold: 50_270_00,       // pence
  higherRateThreshold: 125_140_00,     // pence
  basicRate: 0.20,
  higherRate: 0.40,
  additionalRate: 0.45,
  tradingAllowance: 1_000_00,          // pence — no tax if profit below this

  // Class 2 NI
  class2SmallProfitsThreshold: 12_570_00,   // pence — below this, Class 2 is voluntary
  class2WeeklyRate: 3_45,                    // pence (£3.45/week)
  class2AnnualRate: 179_40,                  // pence (£3.45 × 52)

  // Class 4 NI
  class4LowerThreshold: 12_570_00,     // pence
  class4UpperThreshold: 50_270_00,     // pence
  class4LowerRate: 0.09,
  class4UpperRate: 0.02
} as const;

// ─── INCOME TAX ───────────────────────────────────────────────────────────────

export function calcIncomeTax(taxableProfitPence: number): number {
  if (taxableProfitPence <= 0) return 0;

  let tax = 0;
  const profit = taxableProfitPence;

  if (profit <= TAX_RATES.personalAllowance) {
    return 0;
  }

  const taxableAbovePersonalAllowance = profit - TAX_RATES.personalAllowance;

  if (profit <= TAX_RATES.basicRateThreshold) {
    tax = Math.round(taxableAbovePersonalAllowance * TAX_RATES.basicRate);
  } else if (profit <= TAX_RATES.higherRateThreshold) {
    const basicBand = TAX_RATES.basicRateThreshold - TAX_RATES.personalAllowance;
    const higherBand = profit - TAX_RATES.basicRateThreshold;
    tax = Math.round(
      basicBand * TAX_RATES.basicRate +
      higherBand * TAX_RATES.higherRate
    );
  } else {
    const basicBand = TAX_RATES.basicRateThreshold - TAX_RATES.personalAllowance;
    const higherBand = TAX_RATES.higherRateThreshold - TAX_RATES.basicRateThreshold;
    const additionalBand = profit - TAX_RATES.higherRateThreshold;
    tax = Math.round(
      basicBand * TAX_RATES.basicRate +
      higherBand * TAX_RATES.higherRate +
      additionalBand * TAX_RATES.additionalRate
    );
  }

  return tax;
}

// ─── NATIONAL INSURANCE ───────────────────────────────────────────────────────

export function calcClass2NI(taxableProfitPence: number): number {
  if (taxableProfitPence < TAX_RATES.class2SmallProfitsThreshold) return 0;
  return TAX_RATES.class2AnnualRate;
}

export function calcClass4NI(taxableProfitPence: number): number {
  if (taxableProfitPence <= TAX_RATES.class4LowerThreshold) return 0;

  let ni = 0;

  if (taxableProfitPence <= TAX_RATES.class4UpperThreshold) {
    ni = Math.round(
      (taxableProfitPence - TAX_RATES.class4LowerThreshold) * TAX_RATES.class4LowerRate
    );
  } else {
    const lowerBand = TAX_RATES.class4UpperThreshold - TAX_RATES.class4LowerThreshold;
    const upperBand = taxableProfitPence - TAX_RATES.class4UpperThreshold;
    ni = Math.round(
      lowerBand * TAX_RATES.class4LowerRate +
      upperBand * TAX_RATES.class4UpperRate
    );
  }

  return ni;
}

// ─── TAX YEAR SUMMARY ─────────────────────────────────────────────────────────

export function buildTaxYearSummary(
  taxYear: string,
  sales: Sale[],
  expenses: Expense[]
): TaxYearSummary {
  const yearSales = sales.filter((s) => s.taxYear === taxYear);
  const yearExpenses = expenses.filter((e) => e.taxYear === taxYear);

  // Income
  const grossIncome = yearSales.reduce((sum, s) => sum + s.saleAmount, 0);

  // Expenses from sales
  const platformFees = yearSales.reduce((sum, s) => sum + s.platformFee, 0);
  const postageCosts = yearSales.reduce((sum, s) => sum + s.postage, 0);
  const materialsCosts = yearSales.reduce((sum, s) => sum + s.materialsCost, 0);

  // Standalone expenses
  const packagingCosts = yearExpenses
    .filter((e) => e.category === 'packaging')
    .reduce((sum, e) => sum + e.amount, 0);

  const otherExpenses = yearExpenses
    .filter((e) => e.category !== 'packaging')
    .reduce((sum, e) => sum + e.amount, 0);

  const totalAllowableExpenses =
    platformFees + postageCosts + materialsCosts + packagingCosts + otherExpenses;

  const taxableProfit = Math.max(0, grossIncome - totalAllowableExpenses);

  const estimatedIncomeTax = calcIncomeTax(taxableProfit);
  const estimatedClass2NI = calcClass2NI(taxableProfit);
  const estimatedClass4NI = calcClass4NI(taxableProfit);
  const estimatedTotalLiability = estimatedIncomeTax + estimatedClass2NI + estimatedClass4NI;

  // Per-platform breakdown
  const platforms = ['etsy', 'ebay', 'vinted', 'facebook'] as const;
  const byPlatform = Object.fromEntries(
    platforms.map((p) => {
      const platformSales = yearSales.filter((s) => s.platform === p);
      return [
        p,
        {
          gross: platformSales.reduce((sum, s) => sum + s.saleAmount, 0),
          fees: platformSales.reduce((sum, s) => sum + s.platformFee, 0),
          count: platformSales.length
        }
      ];
    })
  ) as TaxYearSummary['byPlatform'];

  return {
    taxYear,
    grossIncome,
    platformFees,
    postageCosts,
    materialsCosts,
    packagingCosts,
    otherExpenses,
    totalAllowableExpenses,
    taxableProfit,
    estimatedIncomeTax,
    estimatedClass2NI,
    estimatedClass4NI,
    estimatedTotalLiability,
    byPlatform
  };
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────

export const TRADING_ALLOWANCE = TAX_RATES.tradingAllowance;

/** Format pence as £ string e.g. 10050 → "£100.50" */
export function formatGBP(pence: number): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP'
  }).format(pence / 100);
}

/** Parse a £ string input to pence e.g. "100.50" → 10050 */
export function parseToPence(value: string): number {
  const parsed = parseFloat(value.replace(/[^0-9.]/g, ''));
  if (isNaN(parsed)) return 0;
  return Math.round(parsed * 100);
}
